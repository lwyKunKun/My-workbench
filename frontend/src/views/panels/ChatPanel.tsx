import { useEffect, useRef, useState } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { api, streamChat } from '../../services/api';
import type { ChatMessage, ChatSession } from '../../types/api';

/**
 * AI 会话面板（替代旧 harness iframe）。
 * 会话按场景隔离；流式渲染 + 工具调用由后端透明完成（阶段 3 加权限门）。
 */
export default function ChatPanel({ sceneId }: { sceneId: string }) {
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeId, setActiveId] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const active = sessions.find((x) => x.id === activeId);
  const [draft, setDraft] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [streamText, setStreamText] = useState('');
  // 工具过程条：本轮 agent 调用的工具（⚙ 运行中 / ✓ 完成）
  const [toolActs, setToolActs] = useState<Array<{ name: string; state: 'run' | 'done' }>>([]);
  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  // 场景切换 → 拉会话列表，自动选最近一个；没有就新建
  useEffect(() => {
    let alive = true;
    setSessions([]);
    setActiveId('');
    setMessages([]);
    api.chatSessions(sceneId)
      .then(async (list) => {
        if (!alive) return;
        setSessions(list);
        // 常驻语义：优先钉住的会话，其次最近的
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
      .catch(() => { /* 后端未就绪等场景静默 */ });
    return () => { alive = false; };
  }, [sceneId]);

  // 会话切换 → 拉历史
  useEffect(() => {
    if (!activeId) return;
    let alive = true;
    api.chatMessages(activeId)
      .then((list) => { if (alive) setMessages(list); })
      .catch(() => { if (alive) setMessages([]); });
    return () => { alive = false; };
  }, [activeId]);

  // 流式期间滚到底
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, streamText]);

  async function send() {
    const content = draft.trim();
    if (!content || !activeId || streaming) return;
    setDraft('');
    setMessages((m) => [...m, {
      id: Date.now(), sessionId: activeId, role: 'user', content, createdAt: '',
    }]);
    setStreaming(true);
    setStreamText('');
    setToolActs([]);
    const abort = new AbortController();
    abortRef.current = abort;
    try {
      await streamChat(activeId, content, (event, text) => {
        if (event === 'token') setStreamText((s) => s + text);
        else if (event === 'error') setStreamText((s) => s + `\n\n⚠ ${text}`);
        else if (event === 'tool_start' || event === 'tool_result') {
          let name = '';
          try { name = JSON.parse(text).name ?? ''; } catch { name = ''; }
          setToolActs((list) => {
            if (event === 'tool_start') return [...list, { name, state: 'run' }];
            const next = [...list];
            for (let i = next.length - 1; i >= 0; i--) {
              if (next[i].name === name && next[i].state === 'run') {
                next[i] = { ...next[i], state: 'done' };
                break;
              }
            }
            return next;
          });
        }
      }, abort.signal);
    } catch (e) {
      if (!abort.signal.aborted) setStreamText((s) => s + `\n\n⚠ ${String(e)}`);
    } finally {
      // 流结束：把累计文本固化为一条 assistant 消息
      setStreamText((final) => {
        if (final.trim()) {
          setMessages((m) => [...m, {
            id: Date.now() + 1, sessionId: activeId, role: 'assistant',
            content: final.trim(), createdAt: '',
          }]);
        }
        return '';
      });
      setStreaming(false);
      abortRef.current = null;
    }
  }

  function stop() {
    abortRef.current?.abort();
  }

  async function togglePin() {
    if (!activeId) return;
    const target = !active?.pinned;
    await api.pinSession(activeId, target);
    setSessions((list) => list.map((x) =>
      x.sceneId === sceneId
        ? { ...x, pinned: target ? x.id === activeId : false }
        : x));
  }

  async function newSession() {
    const created = await api.createChatSession(sceneId);
    setSessions((s) => [created, ...s]);
    setActiveId(created.id);
    setMessages([]);
  }

  return (
    <div className="chat-wrap">
      <div className="chat-sessions">
        <select
          value={activeId}
          onChange={(e) => setActiveId(e.target.value)}
          className="chat-session-select"
        >
          {sessions.map((s) => (
            <option key={s.id} value={s.id}>{(s.pinned ? '📌 ' : '') + s.title}</option>
          ))}
        </select>
        <button
          className={'chat-pin' + (active?.pinned ? ' pinned' : '')}
          title={active?.pinned ? '取消常驻（取消后回到最近优先）' : '钉住为场景常驻会话'}
          onClick={togglePin}
        >{active?.pinned ? '📌' : '📍'}</button>
        <button className="chat-new" onClick={newSession} title="新建会话">＋</button>
      </div>

      <div className="chat-flow">
        {messages.length === 0 && !streaming && (
          <div className="chat-empty">开场已读身份卡与 §〇 交接——直接说事</div>
        )}
        {messages.map((m) => (
          <div key={m.id} className={'chat-msg ' + m.role}>
            {m.role === 'assistant'
              ? <div className="md-body"><Markdown remarkPlugins={[remarkGfm]}>{m.content}</Markdown></div>
              : m.content}
          </div>
        ))}
        {streaming && toolActs.length > 0 && (
          <div className="chat-tools">
            {toolActs.map((t, i) => (
              <span key={i} className={'chat-tool ' + (t.state === 'run' ? 'run' : 'done')}>
                {t.state === 'run' ? '⚙' : '✓'} {t.name}{t.state === 'run' ? '…' : ''}
              </span>
            ))}
          </div>
        )}
        {streaming && (
          <div className="chat-msg assistant streaming">
            {streamText
              ? <div className="md-body"><Markdown remarkPlugins={[remarkGfm]}>{streamText}</Markdown></div>
              : <span className="chat-typing">{toolActs.length ? '干活中…' : '思考中…'}</span>}
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      <div className="chat-input-row">
        <textarea
          className="chat-input"
          value={draft}
          placeholder="说事…（Enter 发送，Shift+Enter 换行）"
          rows={2}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
        />
        {streaming
          ? <button className="chat-send stop" onClick={stop}>停止</button>
          : <button className="chat-send" onClick={send} disabled={!draft.trim()}>发送</button>}
      </div>
    </div>
  );
}
