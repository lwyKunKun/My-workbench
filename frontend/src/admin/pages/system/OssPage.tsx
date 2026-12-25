import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import {
  Cloud, Copy, Download, ExternalLink, Eye, File, FileArchive, FileAudio, FileImage,
  FileText, FileVideo, HardDrive, Link2, Loader2, RefreshCw, RotateCcw, Search,
  Trash2, Upload, UploadCloud, X,
} from 'lucide-react';
import { useConfirm } from '@/admin/hooks/use-confirm';
import { Button } from '@/admin/components/ui/button';
import { Input } from '@/admin/components/ui/input';
import { Checkbox } from '@/admin/components/ui/checkbox';
import { Badge } from '@/admin/components/ui/badge';
import { ListPagination } from '@/admin/components/list-pagination';
import { PageShell } from '@/admin/components/layout/page-shell';
import {
  deleteOss, downloadOssUrl, fetchOssRaw, getActiveStorage, listOss, listStorage, uploadOss,
  type OssVo, type StorageActiveInfo, type StorageConfig,
} from '../../api/system';

type FileKind = 'image' | 'video' | 'audio' | 'pdf' | 'text' | 'other';

type PreviewState = {
  row: OssVo;
  kind: Exclude<FileKind, 'other'>;
  url?: string;
  text?: string;
  truncated?: boolean;
};

const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

function fmtSize(n?: number) {
  if (!n || n <= 0) return '0 B';
  if (n < 1024) return n + ' B';
  if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
  if (n < 1024 * 1024 * 1024) return (n / 1024 / 1024).toFixed(2) + ' MB';
  return (n / 1024 / 1024 / 1024).toFixed(2) + ' GB';
}

function fmtTime(s?: string) {
  if (!s) return '—';
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? s : d.toLocaleString('zh-CN', { hour12: false });
}

function errText(e: unknown) {
  return e instanceof Error ? e.message : String(e);
}

function extKind(o: OssVo): FileKind {
  const ext = (o.fileSuffix || '').toLowerCase();
  const ct = (o.contentType || '').toLowerCase();
  if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'svg', 'ico', 'avif'].includes(ext) || ct.startsWith('image/')) return 'image';
  if (['mp4', 'webm', 'mov', 'm4v'].includes(ext) || ct.startsWith('video/')) return 'video';
  if (['mp3', 'wav', 'ogg', 'm4a', 'flac'].includes(ext) || ct.startsWith('audio/')) return 'audio';
  if (ext === 'pdf' || ct.includes('pdf')) return 'pdf';
  if (['txt', 'md', 'log', 'json', 'csv', 'xml', 'yaml', 'yml', 'sql', 'ts', 'js', 'css', 'html'].includes(ext)
      || ct.startsWith('text/') || ct.includes('json')) return 'text';
  return 'other';
}

function guessMime(o: OssVo) {
  const k = extKind(o);
  if (k === 'image') return 'image/' + ((o.fileSuffix || 'png').toLowerCase().replace('jpg', 'jpeg'));
  if (k === 'video') return 'video/' + ((o.fileSuffix || 'mp4').toLowerCase());
  if (k === 'audio') return 'audio/' + ((o.fileSuffix || 'mpeg').toLowerCase());
  if (k === 'pdf') return 'application/pdf';
  return o.contentType || 'application/octet-stream';
}

function FileKindIcon({ kind, className = 'size-5' }: { kind: FileKind; className?: string }) {
  switch (kind) {
    case 'image': return <FileImage className={className + ' text-sky-500'} />;
    case 'video': return <FileVideo className={className + ' text-violet-500'} />;
    case 'audio': return <FileAudio className={className + ' text-emerald-500'} />;
    case 'pdf': return <FileText className={className + ' text-rose-500'} />;
    case 'text': return <FileText className={className + ' text-muted-foreground'} />;
    default: return <FileArchive className={className + ' text-amber-600'} />;
  }
}

function Thumb({ o, onClick }: { o: OssVo; onClick: () => void }) {
  const [failed, setFailed] = useState(false);
  const kind = extKind(o);
  const canDirectImg = kind === 'image' && o.url && o.urlType !== 'local' && !failed;
  return (
    <button
      type="button"
      onClick={onClick}
      title="点击预览"
      className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-muted/60 hover:ring-2 hover:ring-primary/40 transition"
    >
      {canDirectImg ? (
        <img src={o.url} alt={o.originalName || ''} loading="lazy" onError={() => setFailed(true)}
             className="size-full object-cover" />
      ) : kind === 'other' ? (
        <File className="size-5 text-muted-foreground" />
      ) : (
        <FileKindIcon kind={kind} />
      )}
    </button>
  );
}

async function copyText(text: string) {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  document.execCommand('copy');
  ta.remove();
}

export default function OssPage() {
  const { confirm, dialog: confirmDialog } = useConfirm();
  const [rows, setRows] = useState<OssVo[]>([]);
  const [total, setTotal] = useState(0);
  const [pageNum, setPageNum] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [loading, setLoading] = useState(false);

  const [nameInput, setNameInput] = useState('');
  const [suffixInput, setSuffixInput] = useState('');
  const [storageInput, setStorageInput] = useState('');
  const [query, setQuery] = useState({ name: '', suffix: '', storage: '' });

  const [storages, setStorages] = useState<StorageConfig[]>([]);
  const [active, setActive] = useState<StorageActiveInfo | null>(null);
  const [selected, setSelected] = useState<number[]>([]);
  const [dir, setDir] = useState('');
  const [uploading, setUploading] = useState<{ done: number; total: number; current: string } | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [uploadErrors, setUploadErrors] = useState<string[]>([]);

  const [preview, setPreview] = useState<PreviewState | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState('');

  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (preview?.url) URL.revokeObjectURL(preview.url);
    };
  }, [preview?.url]);

  const refreshMeta = useCallback(async () => {
    try {
      const [ss, ac] = await Promise.all([listStorage(), getActiveStorage()]);
      setStorages(ss);
      setActive(ac);
    } catch {
      // 元信息加载失败不阻塞文件列表
    }
  }, []);

  useEffect(() => { refreshMeta(); }, [refreshMeta]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const d = await listOss({
        pageNum,
        pageSize,
        originalName: query.name || undefined,
        fileSuffix: query.suffix || undefined,
        storageName: query.storage || undefined,
      });
      setRows(d.rows);
      setTotal(d.total);
      setSelected([]);
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setLoading(false);
    }
  }, [pageNum, pageSize, query]);

  useEffect(() => { load(); }, [load]);

  function applySearch() {
    setPageNum(1);
    setQuery({
      name: nameInput.trim(),
      suffix: suffixInput.trim().replace(/^\./, ''),
      storage: storageInput.trim(),
    });
  }

  function resetSearch() {
    setNameInput('');
    setSuffixInput('');
    setStorageInput('');
    setPageNum(1);
    setQuery({ name: '', suffix: '', storage: '' });
  }

  async function handleFiles(files: FileList | File[] | null) {
    if (!files || uploading) return;
    const list = Array.from(files);
    if (list.length === 0) return;

    const skipped: string[] = [];
    const accepted = list.filter((f) => {
      if (f.size > MAX_UPLOAD_BYTES) {
        skipped.push(`${f.name}（${fmtSize(f.size)} 超过 50MB）`);
        return false;
      }
      return true;
    });
    if (skipped.length > 0) {
      toast.error(`已跳过 ${skipped.length} 个超限文件`, { description: skipped.slice(0, 3).join('；') });
    }
    if (accepted.length === 0) {
      if (fileRef.current) fileRef.current.value = '';
      return;
    }

    setUploadErrors([]);
    const errors: string[] = [];
    let done = 0;
    for (const f of accepted) {
      setUploading({ done, total: accepted.length, current: f.name });
      try {
        await uploadOss(f, dir);
      } catch (e) {
        errors.push(`${f.name}：${errText(e)}`);
      }
      done += 1;
    }
    setUploading(null);
    if (errors.length === 0) {
      toast.success(`成功上传 ${accepted.length} 个文件`, {
        description: `目标存储：${active?.storageName || '当前启用存储'}`,
      });
    } else {
      setUploadErrors(errors);
      toast.error(`上传完成：成功 ${accepted.length - errors.length} 个，失败 ${errors.length} 个`);
    }
    setPageNum(1);
    await load();
    await refreshMeta();
    if (fileRef.current) fileRef.current.value = '';
  }

  async function handleDownload(o: OssVo) {
    try {
      const url = await downloadOssUrl(o.ossId);
      if (/^https?:\/\//i.test(url)) {
        window.open(url, '_blank', 'noopener');
        toast.success('已打开云存储下载链接');
        return;
      }
      const blob = await fetchOssRaw(o.ossId);
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = o.originalName || 'file';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(objUrl), 10000);
      toast.success(`已开始下载：${o.originalName}`);
    } catch (e) {
      toast.error('下载失败：' + errText(e));
    }
  }

  async function openPreview(o: OssVo) {
    const kind = extKind(o);
    if (kind === 'other') {
      toast.info('该格式暂不支持在线预览，已为你下载');
      await handleDownload(o);
      return;
    }
    setPreview({ row: o, kind });
    setPreviewLoading(true);
    setPreviewError('');
    try {
      const blob = await fetchOssRaw(o.ossId);
      if (kind === 'text') {
        const raw = await blob.text();
        const truncated = raw.length > 200000;
        setPreview({ row: o, kind, text: truncated ? raw.slice(0, 200000) : raw, truncated });
      } else {
        const typed = blob.type && blob.type !== 'application/octet-stream'
          ? blob
          : new Blob([blob], { type: guessMime(o) });
        setPreview({ row: o, kind, url: URL.createObjectURL(typed) });
      }
    } catch (e) {
      setPreviewError(errText(e));
    } finally {
      setPreviewLoading(false);
    }
  }

  async function handleCopy(o: OssVo) {
    try {
      const link = o.url || '';
      if (!link) throw new Error('链接为空');
      await copyText(link);
      if (o.urlType === 'presign') {
        toast.success('临时访问链接已复制', {
          description: `私有桶预签名链接，约 ${o.presignExpireMinutes || 120} 分钟内有效，过期后重新复制即可`,
        });
      } else if (o.urlType === 'public') {
        toast.success('公共访问链接已复制', { description: '可直接发给他人或在浏览器打开' });
      } else {
        toast.success('本地存储接口路径已复制', {
          description: '本地文件需登录后通过后台访问，外部浏览器直接打开会提示未登录；分享请下载后发送',
          duration: 7000,
        });
      }
    } catch (e) {
      toast.error('复制失败：' + errText(e));
    }
  }

  async function removeOne(o: OssVo) {
    const ok = await confirm({
      title: '删除文件',
      description: (
        <div className="space-y-1">
          <div>确定删除文件 <span className="font-medium text-foreground">{o.originalName}</span>？</div>
          {o.provider === 's3' && (
            <div className="text-xs text-muted-foreground">将同时删除对象存储「{o.storageName}」Bucket 中的远端文件，删除后不可恢复。</div>
          )}
        </div>
      ),
      confirmText: '删除',
      destructive: true,
    });
    if (!ok) return;
    try {
      await deleteOss([o.ossId]);
      toast.success('已删除 ' + (o.originalName || ''));
      await load();
    } catch (e) {
      toast.error('删除失败：' + errText(e));
    }
  }

  async function removeBatch() {
    if (selected.length === 0) return;
    const ok = await confirm({
      title: '批量删除文件',
      description: `确定删除选中的 ${selected.length} 个文件？对应的本地文件或云存储远端对象会一并删除，不可恢复。`,
      confirmText: `删除 ${selected.length} 项`,
      destructive: true,
    });
    if (!ok) return;
    try {
      await deleteOss(selected);
      toast.success(`已删除 ${selected.length} 个文件`);
      await load();
    } catch (e) {
      toast.error('批量删除失败：' + errText(e));
    }
  }

  const allChecked = rows.length > 0 && selected.length === rows.length;
  const isS3Active = active?.provider === 's3';

  return (
    <PageShell
      title="文件管理"
      description="支持本机存储与阿里云 OSS 等 S3 兼容云存储，上传、在线预览、下载与链接分享"
      actions={
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" disabled={loading} onClick={() => { load(); refreshMeta(); }}>
            <RefreshCw className={'size-3.5 mr-1' + (loading ? ' animate-spin' : '')} />
            刷新
          </Button>
          <input ref={fileRef} type="file" multiple className="hidden"
                 onChange={(e) => handleFiles(e.target.files)} />
          <Button size="sm" disabled={!!uploading} onClick={() => fileRef.current?.click()}>
            <Upload className="size-3.5 mr-1" />
            上传文件
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        {/* 当前启用存储提示 */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3 text-xs">
          <div className="flex flex-wrap items-center gap-2.5">
            {isS3Active ? <Cloud className="size-4 text-sky-500" /> : <HardDrive className="size-4 text-emerald-600" />}
            <span className="text-muted-foreground">当前上传目标：</span>
            {active ? (
              <span className="font-medium text-foreground">
                {active.storageName}
                <Badge variant="secondary" className="ml-2 font-normal">
                  {isS3Active ? '云存储 (S3)' : '本地存储'}
                </Badge>
              </span>
            ) : (
              <span className="text-muted-foreground">加载中…</span>
            )}
            {active && isS3Active && (
              <span className="text-muted-foreground">
                Bucket：<span className="font-mono text-foreground">{active.bucketName}</span>
                <span className="mx-2">·</span>
                {active.publicRead ? '公共读（返回永久直链）' : '私有读（自动生成限时签名链接）'}
              </span>
            )}
            {active && !isS3Active && active.localPath && (
              <span className="font-mono text-muted-foreground truncate max-w-[360px]" title={active.localPath}>
                {active.localPath}
              </span>
            )}
          </div>
          <Link to="/admin/system/storage" className="text-primary hover:underline">
            切换或配置对象存储 →
          </Link>
        </div>

        {/* 拖拽上传区 */}
        <div
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => { e.preventDefault(); setDragOver(false); handleFiles(e.dataTransfer.files); }}
          className={
            'rounded-xl border-2 border-dashed p-4 transition ' +
            (dragOver ? 'border-primary bg-primary/5' : 'border-border bg-muted/20')
          }
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <UploadCloud className={'size-8 ' + (dragOver ? 'text-primary' : 'text-muted-foreground')} />
              <div>
                <div className="text-sm font-medium">拖拽文件到此处上传，或点击「上传文件」选择多个文件</div>
                <div className="text-xs text-muted-foreground">单文件最大 50MB · 支持图片 / 视频 / 音频 / PDF / 文本在线预览</div>
              </div>
            </div>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span>上传到子目录</span>
              <Input
                className="h-8 w-52 text-xs"
                placeholder="可选，如 docs/2026（默认按日期归档）"
                value={dir}
                onChange={(e) => setDir(e.target.value)}
              />
            </div>
          </div>
          {uploading && (
            <div className="mt-3 space-y-1.5">
              <div className="flex items-center gap-2 text-xs text-primary">
                <Loader2 className="size-3.5 animate-spin" />
                <span>正在上传 {uploading.done + 1}/{uploading.total}：{uploading.current}</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <div className="h-full bg-primary transition-all"
                     style={{ width: `${Math.round((uploading.done / uploading.total) * 100)}%` }} />
              </div>
            </div>
          )}
        </div>

        {uploadErrors.length > 0 && (
          <div className="rounded-xl border border-destructive/40 bg-destructive/5 p-3 text-xs">
            <div className="flex items-center justify-between font-medium text-destructive mb-1.5">
              <span>{uploadErrors.length} 个文件上传失败（可点击「对象存储 → 测试」检查连通与权限）</span>
              <Button size="xs" variant="ghost" onClick={() => setUploadErrors([])}><X className="size-3.5" /></Button>
            </div>
            <ul className="space-y-1 text-destructive/90">
              {uploadErrors.slice(0, 10).map((msg, i) => <li key={i} className="break-all">· {msg}</li>)}
            </ul>
          </div>
        )}

        {/* 搜索与批量操作 */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <form
            className="flex flex-wrap items-center gap-2"
            onSubmit={(e) => { e.preventDefault(); applySearch(); }}
          >
            <Input className="h-8 w-44 text-xs" placeholder="原始文件名" value={nameInput}
                   onChange={(e) => setNameInput(e.target.value)} />
            <Input className="h-8 w-28 text-xs" placeholder="后缀，如 png" value={suffixInput}
                   onChange={(e) => setSuffixInput(e.target.value)} />
            <select
              className="h-8 rounded-lg border border-input bg-background px-2 text-xs"
              value={storageInput}
              onChange={(e) => setStorageInput(e.target.value)}
            >
              <option value="">全部存储</option>
              {storages.map((s) => (
                <option key={s.storageId} value={s.storageName}>{s.storageName}</option>
              ))}
            </select>
            <Button type="submit" size="sm" variant="outline">
              <Search className="size-3.5 mr-1" />搜索
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={resetSearch}>
              <RotateCcw className="size-3.5 mr-1" />重置
            </Button>
          </form>

          {selected.length > 0 ? (
            <div className="flex items-center gap-2 text-xs">
              <span className="text-muted-foreground">已选 {selected.length} 项</span>
              <Button size="sm" variant="outline" onClick={() => setSelected([])}>取消选择</Button>
              <Button size="sm" variant="destructive" onClick={removeBatch}>
                <Trash2 className="size-3.5 mr-1" />批量删除
              </Button>
            </div>
          ) : null}
        </div>

        {/* 文件表格 */}
        <div className="overflow-auto rounded-xl border bg-card">
          <table className="w-full min-w-[960px] text-sm">
            <thead className="bg-muted text-xs text-muted-foreground">
              <tr>
                <th className="w-10 p-2.5 text-center">
                  <Checkbox
                    checked={allChecked}
                    onCheckedChange={(v) => setSelected(v ? rows.map((r) => r.ossId) : [])}
                    aria-label="全选"
                  />
                </th>
                <th className="p-2.5 text-left">文件</th>
                <th className="p-2.5 text-left">大小</th>
                <th className="p-2.5 text-left">格式</th>
                <th className="p-2.5 text-left">存储位置</th>
                <th className="p-2.5 text-left">上传人</th>
                <th className="p-2.5 text-left">上传时间</th>
                <th className="p-2.5 text-right">操作</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((o) => {
                const kind = extKind(o);
                return (
                  <tr key={o.ossId} className="border-t border-border hover:bg-muted/30">
                    <td className="p-2.5 text-center">
                      <Checkbox
                        checked={selected.includes(o.ossId)}
                        onCheckedChange={(v) =>
                          setSelected((cur) => v ? [...cur, o.ossId] : cur.filter((id) => id !== o.ossId))
                        }
                        aria-label={'选择 ' + o.originalName}
                      />
                    </td>
                    <td className="p-2.5">
                      <div className="flex items-center gap-3">
                        <Thumb o={o} onClick={() => openPreview(o)} />
                        <div className="min-w-0 max-w-[260px]">
                          <button type="button" onClick={() => openPreview(o)}
                                  className="block max-w-full truncate text-left font-medium hover:text-primary hover:underline"
                                  title={o.originalName}>
                            {o.originalName}
                          </button>
                          <div className="truncate font-mono text-[11px] text-muted-foreground" title={o.fileName}>
                            {o.fileName}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="whitespace-nowrap p-2.5 text-xs">{fmtSize(o.size)}</td>
                    <td className="p-2.5">
                      <div className="flex items-center gap-1.5">
                        <FileKindIcon kind={kind} className="size-4" />
                        <span className="text-xs uppercase">{o.fileSuffix || '—'}</span>
                      </div>
                    </td>
                    <td className="p-2.5 text-xs">
                      <div>{o.storageName}</div>
                      <div className="mt-0.5 text-[11px] text-muted-foreground">
                        {o.urlType === 'presign' ? '限时签名链接' : o.urlType === 'public' ? '公共直链' : '本地/代理存储'}
                      </div>
                    </td>
                    <td className="p-2.5 text-xs">{o.createBy || '—'}</td>
                    <td className="whitespace-nowrap p-2.5 text-xs text-muted-foreground">{fmtTime(o.createTime)}</td>
                    <td className="whitespace-nowrap p-2.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        {kind !== 'other' && (
                          <Button size="xs" variant="ghost" onClick={() => openPreview(o)} title="在线预览">
                            <Eye className="size-3.5 mr-0.5" />预览
                          </Button>
                        )}
                        <Button size="xs" variant="ghost" onClick={() => handleDownload(o)} title="下载文件">
                          <Download className="size-3.5 mr-0.5" />下载
                        </Button>
                        <Button size="xs" variant="ghost" onClick={() => handleCopy(o)} title="复制访问链接">
                          {o.urlType === 'local' ? <Link2 className="size-3.5" /> : <Copy className="size-3.5" />}
                        </Button>
                        <Button size="xs" variant="ghost" className="text-destructive hover:text-destructive"
                                onClick={() => removeOne(o)} title="删除文件">
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={8} className="p-10 text-center text-sm text-muted-foreground">
                    {loading ? '加载中…' : '暂无文件，点击右上角「上传文件」或拖拽文件到上方上传区开始使用'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <ListPagination
          total={total}
          pageNum={pageNum}
          pageSize={pageSize}
          onPageNum={setPageNum}
          onPageSize={setPageSize}
        />
      </div>

      {/* 在线预览弹窗 */}
      {preview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
             onClick={() => setPreview(null)}>
          <div className="flex max-h-[92dvh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border bg-card shadow-xl"
               onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between gap-3 border-b px-4 py-3">
              <div className="min-w-0">
                <div className="truncate font-medium">{preview.row.originalName}</div>
                <div className="text-xs text-muted-foreground">
                  {fmtSize(preview.row.size)} · {preview.row.storageName} · {preview.row.bucket}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {preview.row.url && preview.row.urlType !== 'local' && (
                  <a href={preview.row.url} target="_blank" rel="noreferrer"
                     className="inline-flex items-center gap-1 text-xs text-primary hover:underline">
                    原地址打开 <ExternalLink className="size-3" />
                  </a>
                )}
                <Button size="xs" variant="outline" onClick={() => handleDownload(preview.row)}>
                  <Download className="size-3.5 mr-1" />下载
                </Button>
                <Button size="xs" variant="ghost" onClick={() => setPreview(null)}>
                  <X className="size-4" />
                </Button>
              </div>
            </div>
            <div className="flex min-h-[240px] items-center justify-center overflow-auto bg-muted/30 p-4">
              {previewLoading ? (
                <div className="flex items-center gap-2 py-16 text-sm text-muted-foreground">
                  <Loader2 className="size-4 animate-spin" />正在加载文件…
                </div>
              ) : previewError ? (
                <div className="space-y-3 py-12 text-center">
                  <p className="text-sm text-destructive">{previewError}</p>
                  <Button size="sm" variant="outline" onClick={() => openPreview(preview.row)}>重试</Button>
                </div>
              ) : preview.kind === 'image' && preview.url ? (
                <img src={preview.url} alt={preview.row.originalName || ''}
                     className="max-h-[75dvh] max-w-full rounded object-contain" />
              ) : preview.kind === 'video' && preview.url ? (
                <video src={preview.url} controls autoPlay
                       className="max-h-[75dvh] w-full rounded bg-black" />
              ) : preview.kind === 'audio' && preview.url ? (
                <div className="w-full max-w-xl space-y-4 rounded-xl border bg-card p-8 text-center">
                  <FileAudio className="mx-auto size-12 text-emerald-500" />
                  <audio src={preview.url} controls className="w-full" />
                </div>
              ) : preview.kind === 'pdf' && preview.url ? (
                <iframe src={preview.url} title="PDF 预览" className="h-[76dvh] w-full rounded border bg-white" />
              ) : (
                <div className="w-full self-start">
                  {preview.truncated && (
                    <p className="mb-2 text-xs text-muted-foreground">内容较长，仅预览前 20 万字符，完整内容请下载查看</p>
                  )}
                  <pre className="max-h-[74dvh] overflow-auto whitespace-pre-wrap break-all rounded-lg bg-background p-3 font-mono text-xs leading-relaxed">
                    {preview.text}
                  </pre>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {confirmDialog}
    </PageShell>
  );
}
