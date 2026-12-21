import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Button } from '@/components/ui/button';
import { emitMemoryChanged } from '../../lib/wbEvents';
import { api, streamChat } from '../../services/api';
import type { ChatMessage, ChatSession, ToolInvocation } from '../../types/api';
import ProjectInfoPanel from './ProjectInfoPanel';
import ProjectPanel from './ProjectPanel';

/** 流式工具过程（本轮）。 */
type LiveTool = {
  key: string;
  name: string;
  summary: string;
  state: 'run' | 'done' | 'error';
};

/**
 * AI 会话面板 —— Orca 风：左轨会话 + 主区对话 + 工具时间线。
 * immersive=true（网格 ▲ 展开）时右侧加 §〇 / 项目目录。
 * 右栏只保留上下拖：向下拖 = 项目目录变高。
 */
export default function ChatPanel({ sceneId, immersive = false }: { sceneId: string; immersive?: boolean }) {
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeId, setActiveId] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [histTools, setHistTools] = useState<ToolInvocation[]>([]);
  const active = sessions.find((x) => x.id === activeId);
  const [draft, setDraft] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [streamText, setStreamText] = useState('');
  const [liveTools, setLiveTools] = useState<LiveTool[]>([]);
  /** 本轮结束后挂到 assistant 气泡上的工具（本地，刷新后靠 histTools）。 */
  const [frozenTools, setFrozenTools] = useState<LiveTool[]>([]);
  const [railOpen, setRailOpen] = useState(true);
  const [projMin, setProjMin] = useState(false);
  /** 项目目录高度 px；0 = 默认约 42% */
  const [projH, setProjH] = useState(0);
  const [dragging, setDragging] = useState(false);
  const showRail = immersive || railOpen;
  const [expandedTool, setExpandedTool] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const sideRef = useRef<HTMLElement>(null);
  const dragRef = useRef<{ y0: number; h0: number } | null>(null);
  const rafRef = useRef(0);

  /** 向下拖 → 目录变高（手柄在 §〇 与目录之间）。 */
  const onProjDragDown = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    if (projMin) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const sideH = sideRef.current?.clientHeight || 400;
    const h0 = projH > 0 ? projH : Math.round(sideH * 0.42);
    dragRef.current = { y0: e.clientY, h0 };
    setDragging(true);
    if (projH <= 0) setProjH(h0);
  }, [projMin, projH]);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const d = dragRef.current;
      const side = sideRef.current;
      if (!d || !side) return;
      const maxH = Math.max(140, Math.floor(side.clientHeight * 0.72));
      // 向下拖 clientY↑ → 目录变矮；向上拖 → 变高（跟分隔条手感一致）
      const next = Math.min(maxH, Math.max(96, d.h0 - (e.clientY - d.y0)));
      cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(() => setProjH(next));
    };
    const onUp = () => {
      if (!dragRef.current) return;
      dragRef.current = null;
      cancelAnimationFrame(rafRef.current);
      setDragging(false);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      cancelAnimationFrame(rafRef.current);
    };
  }, []);

  useEffect(() => {
    let alive = true;
    setSessions([]);
    setActiveId('');
    setMessages([]);
    setHistTools([]);
    setLiveTools([]);
    setFrozenTools([]);
    api.chatSessions(sceneId)
      .then(async (list) => {
        if (!alive) return;
        setSessions(list);
        const preferred = list.find((x) => x.pinned) ?? list[0];
        if (preferred) {
          setActiveId(preferred.id);
        } else {
          const created = await api.createChatSession(sceneId);
          if (!alive) return;
          setSessions([created]);
          setActiveId(created.id);
        }
      })
      .catch(() => { /* 静默 */ });
    return () => { alive = false; };
  }, [sceneId]);

  useEffect(() => {
    if (!activeId) return;
    let alive = true;
    setFrozenTools([]);
    setLiveTools([]);
    api.chatMessages(activeId)
      .then((list) => { if (alive) setMessages(list); })
      .catch(() => { if (alive) setMessages([]); });
    api.chatTools(activeId)
      .then((list) => { if (alive) setHistTools(list); })
      .catch(() => { if (alive) setHistTools([]); });
    return () => { alive = false; };
  }, [activeId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, streamText, liveTools.length]);

  const orderedSessions = useMemo(() => {
    const pinned = sessions.filter((s) => s.pinned);
    const headless = sessions.filter((s) => !s.pinned && isHeadless(s.title));
    const rest = sessions.filter((s) => !s.pinned && !isHeadless(s.title));
    return [...pinned, ...rest, ...headless];
  }, [sessions]);

  /** 历史工具按时间正序，挂在时间线顶部（本会话轨迹）。 */
  const histAsc = useMemo(
    () => [...histTools].sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt))),
    [histTools],
  );

  /** 发送；content 可来自输入框或快捷 chip。 */
  async function send(raw?: string) {
    const content = (raw ?? draft).trim();
    if (!content || !activeId || streaming) return;
    if (raw === undefined) setDraft('');
    else setDraft('');
    setMessages((m) => [...m, {
      id: Date.now(), sessionId: activeId, role: 'user', content, createdAt: '',
    }]);
    setStreaming(true);
    setStreamText('');
    setLiveTools([]);
    setFrozenTools([]);
    const abort = new AbortController();
    abortRef.current = abort;
    const collected: LiveTool[] = [];
    let memoryTouched = false;
    try {
      await streamChat(activeId, content, (event, text) => {
        if (event === 'token') setStreamText((s) => s + text);
        else if (event === 'error') setStreamText((s) => s + `\n\n⚠ ${text}`);
        else if (event === 'tool_start' || event === 'tool_result') {
          let name = '';
          let summary = '';
          try {
            const j = JSON.parse(text);
            name = j.name ?? '';
            summary = j.summary ?? '';
          } catch { /* ignore */ }
          if (event === 'tool_start') {
            const item: LiveTool = {
              key: `${name}-${Date.now()}-${collected.length}`,
              name, summary, state: 'run',
            };
            collected.push(item);
            setLiveTools([...collected]);
          } else {
            for (let i = collected.length - 1; i >= 0; i--) {
              if (collected[i].name === name && collected[i].state === 'run') {
                collected[i] = {
                  ...collected[i],
                  state: 'done',
                  summary: summary || collected[i].summary,
                };
                break;
              }
            }
            setLiveTools([...collected]);
            // refreshHandoff / 写项目信息 → 通知项目信息面板刷新
            if (name === 'refresh_handoff'
                || name === 'write_memory_file'
                || (summary && summary.includes('项目信息'))) {
              memoryTouched = true;
              emitMemoryChanged({
                sceneId,
                path: `${sceneId}/项目信息.md`,
                source: name,
              });
            }
          }
        }
      }, abort.signal);
    } catch (e) {
      if (!abort.signal.aborted) setStreamText((s) => s + `\n\n⚠ ${String(e)}`);
    } finally {
      setStreamText((final) => {
        if (final.trim()) {
          setMessages((m) => [...m, {
            id: Date.now() + 1, sessionId: activeId, role: 'assistant',
            content: final.trim(), createdAt: '',
          }]);
        }
        return '';
      });
      setFrozenTools([...collected]);
      setLiveTools([]);
      setStreaming(false);
      abortRef.current = null;
      api.chatTools(activeId).then(setHistTools).catch(() => {});
      // 收尾再推一次，避免流中途漏事件
      if (memoryTouched || collected.some((t) => t.name === 'refresh_handoff')) {
        emitMemoryChanged({
          sceneId,
          path: `${sceneId}/项目信息.md`,
          source: 'chat-turn-end',
        });
      }
    }
  }

  const chips: Array<{ label: string; prompt: string; title?: string }> = [
    {
      label: '读 §〇',
      title: '读项目信息当前交接',
      prompt: '用 readProjectInfo 读本场景项目信息，重点总结 §〇 当前交接：干到哪、卡点、下一步。不要改文件。',
    },
    {
      label: '身份卡',
      title: '读身份卡',
      prompt: '用 readIdentity 读本场景身份卡，用三句话说明你是谁、职责边界。不要改文件。',
    },
    {
      label: '列目录',
      title: '列出项目目录根',
      prompt: '用 listProjectFiles 列出项目目录根下有什么，按文件夹/文件分类简报。不要改文件。',
    },
    {
      label: '刷交接',
      title: '根据现状刷新 §〇',
      prompt: '先 readProjectInfo，再按最新事实用 refreshHandoff 刷新 §〇 当前交接（≤10 行，只写事实：干到哪/下一步/卡点）。',
    },
  ];

  function stop() {
    abortRef.current?.abort();
  }

  async function togglePin(id?: string) {
    const sid = id || activeId;
    if (!sid) return;
    const cur = sessions.find((x) => x.id === sid);
    const target = !cur?.pinned;
    await api.pinSession(sid, target);
    setSessions((list) => list.map((x) =>
      x.sceneId === sceneId
        ? { ...x, pinned: target ? x.id === sid : false }
        : x));
  }

  async function newSession() {
    const created = await api.createChatSession(sceneId);
    setSessions((s) => [created, ...s]);
    setActiveId(created.id);
    setMessages([]);
    setHistTools([]);
    setFrozenTools([]);
  }

  return (
    <div
      className={'chat-wrap chat-workbench'
      + (showRail ? '' : ' rail-collapsed')
      + (immersive ? ' immersive' : '')
      + (dragging ? ' dragging-v' : '')}
    >
      {/* ── 左轨：会话列表 ───────────────────────── */}
      <aside className="chat-rail">
        <div className="chat-rail-head">
          <span className="chat-rail-title">会话</span>
          <button className="chat-rail-btn" onClick={newSession} title="新建会话" aria-label="新建会话">＋</button>
          {!immersive && (
            <button className="chat-rail-btn" onClick={() => setRailOpen(false)} title="收起会话轨" aria-label="收起会话轨">‹</button>
          )}
        </div>
        <div className="chat-rail-list">
          {orderedSessions.map((s) => {
            const headless = isHeadless(s.title);
            return (
              <button
                key={s.id}
                type="button"
                className={'chat-rail-item'
                  + (s.id === activeId ? ' active' : '')
                  + (s.pinned ? ' pinned' : '')
                  + (headless ? ' headless' : '')}
                onClick={() => setActiveId(s.id)}
              >
                <span className="chat-rail-mark" aria-hidden>
                  {headless ? '🤖' : '💬'}
                </span>
                <span className="chat-rail-name" title={s.title}>
                  {s.title}
                  {s.pinned && <span className="chat-rail-badge">钉</span>}
                </span>
                <button
                  type="button"
                  className={'chat-rail-pin' + (s.pinned ? ' on' : '')}
                  title={s.pinned ? '取消常驻钉' : '钉为场景常驻'}
                  aria-label={s.pinned ? '取消常驻钉' : '钉为场景常驻'}
                  onClick={(e) => { e.stopPropagation(); togglePin(s.id); }}
                >{s.pinned ? '📌' : '📍'}</button>
              </button>
            );
          })}
          {orderedSessions.length === 0 && (
            <div className="chat-rail-empty">暂无会话</div>
          )}
        </div>
      </aside>

      {!showRail && !immersive && (
        <button className="chat-rail-expand" onClick={() => setRailOpen(true)} title="展开会话轨" aria-label="展开会话轨">
          ›
        </button>
      )}

      {/* ── 主区 ─────────────────────────────────── */}
      <div className="chat-main">
        <div className="chat-ctx">
          <span className="chat-ctx-scene">{sceneId}</span>
          {active?.pinned && <span className="chat-ctx-tag">常驻</span>}
          {active && isHeadless(active.title) && <span className="chat-ctx-tag headless">无头</span>}
          <span className="chat-ctx-title">{active?.title || '…'}</span>
        </div>

        <div className="chat-flow">
          {messages.length === 0 && !streaming && histAsc.length === 0 && (
            <div className="chat-empty">开场已读身份卡与 §〇 交接——直接说事</div>
          )}

          {/* 历史工具轨迹（本会话曾调用过的工具，可展开） */}
          {histAsc.length > 0 && !streaming && frozenTools.length === 0 && (
            <div className="tt-block hist">
              <div className="tt-block-h">本会话工具轨迹 · {histAsc.length}</div>
              {histAsc.slice(-12).map((t) => (
                <ToolCard
                  key={t.id}
                  name={t.toolName}
                  summary={t.resultText || ''}
                  state={t.status === 'error' ? 'error' : 'done'}
                  meta={`${t.elapsedMs}ms`}
                  expanded={expandedTool === `h-${t.id}`}
                  onToggle={() => setExpandedTool(expandedTool === `h-${t.id}` ? null : `h-${t.id}`)}
                />
              ))}
            </div>
          )}

          {messages.map((m, idx) => {
            const isLastAssistant = m.role === 'assistant'
              && idx === messages.length - 1
              && !streaming
              && frozenTools.length > 0;
            return (
              <div key={m.id} className="chat-turn">
                {isLastAssistant && (
                  <div className="tt-block">
                    <div className="tt-block-h">本轮工具 · {frozenTools.length}</div>
                    {frozenTools.map((t) => (
                      <ToolCard
                        key={t.key}
                        name={t.name}
                        summary={t.summary}
                        state={t.state}
                        expanded={expandedTool === t.key}
                        onToggle={() => setExpandedTool(expandedTool === t.key ? null : t.key)}
                      />
                    ))}
                  </div>
                )}
                <div className={'chat-msg ' + m.role}>
                  {m.role === 'assistant'
                    ? <div className="md-body"><Markdown remarkPlugins={[remarkGfm]}>{m.content}</Markdown></div>
                    : m.content}
                </div>
              </div>
            );
          })}

          {/* 流式：工具时间线 + 助手气泡 */}
          {streaming && liveTools.length > 0 && (
            <div className="tt-block live">
              <div className="tt-block-h">正在调用 · {liveTools.filter((t) => t.state === 'run').length} 运行中</div>
              {liveTools.map((t) => (
                <ToolCard
                  key={t.key}
                  name={t.name}
                  summary={t.summary}
                  state={t.state}
                  expanded={expandedTool === t.key}
                  onToggle={() => setExpandedTool(expandedTool === t.key ? null : t.key)}
                />
              ))}
            </div>
          )}
          {streaming && (
            <div className="chat-msg assistant streaming">
              {streamText
                ? <div className="md-body"><Markdown remarkPlugins={[remarkGfm]}>{streamText}</Markdown></div>
                : <span className="chat-typing">{liveTools.length ? '干活中…' : '思考中…'}</span>}
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        <div className="chat-composer">
          <div className="chat-chips">
            {chips.map((c) => (
              <button
                key={c.label}
                type="button"
                className="chat-chip"
                title={c.title || c.label}
                disabled={streaming || !activeId}
                onClick={() => send(c.prompt)}
              >{c.label}</button>
            ))}
          </div>
          <div className="chat-input-row">
            <textarea
              className="chat-input"
              value={draft}
              placeholder="说事…（Enter 发送，Shift+Enter 换行）"
              rows={3}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  send();
                }
              }}
            />
            {streaming
              ? (
                <Button
                  type="button"
                  variant="outline"
                  className="shrink-0 self-end border-[var(--danger)] bg-[var(--danger-bg)] text-[var(--danger)] hover:bg-[var(--danger-bg)] hover:text-[var(--danger)] hover:translate-y-0"
                  onClick={stop}
                >
                  停止
                </Button>
              )
              : (
                <Button
                  type="button"
                  className="shrink-0 self-end min-w-[4.5rem]"
                  onClick={() => send()}
                  disabled={!draft.trim()}
                >
                  发送
                </Button>
              )}
          </div>
        </div>
      </div>

      {/* ── 右栏（仅 ▲ 沉浸）：§〇 + 可上下拖的项目目录 ── */}
      {immersive && (
        <aside ref={sideRef} className="chat-side">
          {/* 上：§〇 吃剩余 */}
          <div className="chat-side-sec chat-side-info">
            <div className="chat-side-h">📋 项目信息 · §〇</div>
            <div className="chat-side-body">
              <ProjectInfoPanel sceneId={sceneId} />
            </div>
          </div>

          {!projMin && (
            <div
              className={'chat-split-h' + (dragging ? ' active' : '')}
              role="separator"
              aria-orientation="horizontal"
              aria-label="上下拖：调整项目目录高度"
              title="上下拖：向下 = 目录变矮，向上 = 目录变高"
              onPointerDown={onProjDragDown}
            >
              <span className="chat-split-grip" aria-hidden />
            </div>
          )}

          {/* 下：项目目录，高度由 projH 控制；向下拖增大 */}
          <div
            className={'chat-side-sec chat-side-proj' + (projMin ? ' collapsed' : '')}
            style={projMin ? undefined : { height: projH > 0 ? projH : '42%' }}
          >
            <div className="chat-side-h">
              <span>📁 项目目录</span>
              <button
                type="button"
                className="chat-side-min"
                title={projMin ? '展开项目目录' : '最小化项目目录'}
                aria-label={projMin ? '展开项目目录' : '最小化项目目录'}
                onClick={() => setProjMin((v) => !v)}
              >{projMin ? '▲' : '▼'}</button>
            </div>
            {!projMin && (
              <div className="chat-side-body">
                <ProjectPanel sceneId={sceneId} />
              </div>
            )}
          </div>
        </aside>
      )}
    </div>
  );
}

function ToolCard({
  name, summary, state, meta, expanded, onToggle,
}: {
  name: string;
  summary: string;
  state: 'run' | 'done' | 'error';
  meta?: string;
  expanded: boolean;
  onToggle: () => void;
}) {
  const kind = toolKind(name);
  return (
    <button type="button" className={'tt-card kind-' + kind + ' st-' + state} onClick={onToggle}>
      <span className="tt-ico">{state === 'run' ? '⚙' : state === 'error' ? '⚠' : '✓'}</span>
      <span className="tt-name">{name}</span>
      {meta && <span className="tt-meta">{meta}</span>}
      <span className="tt-sum">{summary || labelOf(name)}</span>
      {expanded && summary && (
        <div className="tt-detail" onClick={(e) => e.stopPropagation()}>{summary}</div>
      )}
    </button>
  );
}

function isHeadless(title: string): boolean {
  return title.startsWith('无头') || title.includes('无头 ·');
}

function toolKind(name: string): string {
  if (/write|create|refresh|dispatch|upload|delete|rename/i.test(name)) return 'write';
  if (/list|read|identity|project_info|memory|file/i.test(name)) return 'read';
  if (/dispatch|idea/i.test(name)) return 'act';
  return 'other';
}

function labelOf(name: string): string {
  const map: Record<string, string> = {
    read_identity: '读取身份卡',
    read_project_info: '读取项目信息',
    read_memory_file: '读记忆文件',
    write_memory_file: '写记忆文件',
    refresh_handoff: '刷新 §〇 交接',
    list_project_files: '列项目目录',
    read_project_file: '读项目文件',
    write_project_file: '写项目文件',
    create_project_dir: '建项目文件夹',
    create_dispatch: '派单',
    add_idea: '记想法',
  };
  return map[name] || name;
}
