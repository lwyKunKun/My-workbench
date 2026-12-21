import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { api } from '../../services/api';
import type { ProjectEntry } from '../../types/api';

/**
 * 项目目录面板：场景绑定的真实磁盘目录（浏览 / 新建 / 上传 / 预览）。
 * 白名单：后端只放行场景绑定的 project_root 之内。
 */
export default function ProjectPanel({ sceneId }: { sceneId: string }) {
  const [root, setRoot] = useState('');
  const [curRel, setCurRel] = useState('');
  const [entries, setEntries] = useState<ProjectEntry[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<{ name: string; url?: string; text?: string; kind: string } | null>(null);
  const [dragOver, setDragOver] = useState(false);

  const reload = useCallback(async (rel: string) => {
    setBusy(true);
    try {
      setEntries(await api.projectList(sceneId, rel));
      setError('');
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    setBusy(false);
  }, [sceneId]);

  useEffect(() => {
    setCurRel('');
    setPreview(null);
    api.scene(sceneId)
      .then((s) => { setRoot(s.projectRoot || ''); })
      .catch(() => { setRoot(''); });
    reload('');
  }, [sceneId, reload]);

  function openFile(e: ProjectEntry) {
    const n = e.name.toLowerCase();
    const kind = /\.(png|jpe?g|gif|webp)$/.test(n) ? 'img'
      : n.endsWith('.pdf') ? 'pdf'
      : /\.(txt|md|csv|json)$/.test(n) ? 'text' : 'other';
    api.projectRawBlob(sceneId, e.relPath)
      .then(async (res) => {
        if (!res.ok) throw new Error(`读取失败 ${res.status}`);
        const blob = await res.blob();
        if (kind === 'text') {
          setPreview({ name: e.name, kind, text: await blob.text() });
        } else {
          setPreview({ name: e.name, kind, url: URL.createObjectURL(blob) });
        }
      })
      .catch((err) => setError(String(err)));
  }

  async function mk(kind: 'dir' | 'file') {
    const name = window.prompt(kind === 'dir' ? '新文件夹名：' : '新文件名：');
    if (!name) return;
    setBusy(true);
    try {
      await api.projectCreate(sceneId, curRel, name, kind);
      reload(curRel);
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    setBusy(false);
  }

  async function upload(files: FileList | null) {
    if (!files || !files.length) return;
    setBusy(true);
    setError('');
    for (const f of Array.from(files)) {
      try { await api.projectUpload(sceneId, curRel, f); }
      catch (e) { setError(`${f.name} 上传失败：${e instanceof Error ? e.message : e}`); }
    }
    setBusy(false);
    reload(curRel);
  }

  async function del(e: ProjectEntry) {
    if (!window.confirm(`删除「${e.name}」？会移到该目录的 .trash 里，可找回。`)) return;
    setBusy(true);
    try {
      await api.projectDelete(sceneId, e.relPath);
      if (preview?.name === e.name) setPreview(null);
      reload(curRel);
    } catch (err) { setError(err instanceof Error ? err.message : String(err)); }
    setBusy(false);
  }

  async function ren(e: ProjectEntry) {
    const name = window.prompt('重命名为：', e.name);
    if (!name || name === e.name) return;
    setBusy(true);
    try {
      await api.projectRename(sceneId, e.relPath, name);
      if (preview?.name === e.name) setPreview(null);
      reload(curRel);
    } catch (err) { setError(err instanceof Error ? err.message : String(err)); }
    setBusy(false);
  }

  function goUp() {
    if (!curRel) return;
    const up = curRel.includes('/') ? curRel.slice(0, curRel.lastIndexOf('/')) : '';
    setCurRel(up);
    setPreview(null);
    reload(up);
  }

  if (error && !entries.length) {
    return <div className="panel-empty">{error}</div>;
  }

  return (
    <div className="pj-wrap">
      <div className="pj-root" title={root || '该场景未绑定项目目录'}>
        📁 {root || '未绑定项目目录'}
        {curRel && <span className="pj-cur"> / {curRel}</span>}
      </div>

      <div className="pj-tools">
        {curRel && (
          <Button type="button" size="xs" variant="outline" onClick={goUp}>⬆ 上一级</Button>
        )}
        <Button type="button" size="xs" variant="outline" disabled={busy} onClick={() => mk('dir')}>＋ 文件夹</Button>
        <Button type="button" size="xs" variant="outline" disabled={busy} onClick={() => mk('file')}>＋ 文件</Button>
        <Button asChild size="xs" variant="outline" disabled={busy}>
          <label className="pj-upload cursor-pointer">
            ⬆ 上传
            <input
              type="file" multiple hidden
              disabled={busy}
              onChange={(e) => { upload(e.target.files); e.target.value = ''; }}
            />
          </label>
        </Button>
        {busy && <span className="pj-busy">处理中…</span>}
      </div>

      {error && <div className="login-error">{error}</div>}

      {preview ? (
        <div className="pj-preview">
          <div className="pj-preview-head">
            <Button type="button" size="xs" variant="outline" onClick={() => setPreview(null)}>← 返回</Button>
            <span className="pj-preview-name">{preview.name}</span>
            {preview.url && (
              <Button asChild size="xs" variant="outline">
                <a href={preview.url} download={preview.name}>下载</a>
              </Button>
            )}
          </div>
          {preview.kind === 'img' && preview.url && (
            <img className="pj-preview-img" src={preview.url} alt={preview.name} />
          )}
          {preview.kind === 'pdf' && preview.url && (
            <iframe className="pj-preview-frame" src={preview.url} title={preview.name} />
          )}
          {preview.kind === 'text' && (
            <pre className="pj-preview-text">{preview.text}</pre>
          )}
          {preview.kind === 'other' && (
            <div className="panel-empty">这个类型暂不支持预览，可点「下载」查看</div>
          )}
        </div>
      ) : (
        <div
          className={'pj-list' + (dragOver ? ' dragover' : '')}
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={(e) => {
            // 子元素间移动也会触发 leave，只在真正离开容器时清除
            if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragOver(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            upload(e.dataTransfer.files);
          }}
        >
          {entries.map((e) => (
            <div key={e.relPath} className="pj-row" onClick={() => (e.dir ? (setCurRel(e.relPath), setPreview(null), reload(e.relPath)) : openFile(e))}>
              <span className="pj-icon">{e.dir ? '📁' : extIcon(e.name)}</span>
              <span className="pj-name">{e.name}</span>
              {!e.dir && <span className="pj-size">{fmtSize(e.size)}</span>}
              <span className="pj-ops" onClick={(ev) => ev.stopPropagation()}>
                <button type="button" className="pj-op" title="重命名" aria-label={`重命名 ${e.name}`} disabled={busy}
                        onClick={() => ren(e)}>✎</button>
                <button type="button" className="pj-op" title="删除（移入 .trash 可找回）" aria-label={`删除 ${e.name}`} disabled={busy}
                        onClick={() => del(e)}>🗑</button>
              </span>
            </div>
          ))}
          {entries.length === 0 && !busy && !dragOver && (
            <div className="panel-empty">空目录</div>
          )}
          <div className="pj-drop-hint">
            {dragOver ? '⬇ 松手就上传到当前目录' : '⬆ 也可以把文件拖到这里上传'}
          </div>
        </div>
      )}
    </div>
  );
}

function extIcon(name: string): string {
  if (/\.(png|jpe?g|gif|webp)$/i.test(name)) return '🖼️';
  if (name.endsWith('.pdf')) return '📕';
  if (/\.(md|txt|csv)$/.test(name)) return '📝';
  return '📄';
}

function fmtSize(bytes: number): string {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + 'K';
  return (bytes / 1024 / 1024).toFixed(1) + 'M';
}
