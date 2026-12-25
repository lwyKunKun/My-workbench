import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  CheckCircle2, Cloud, Eye, EyeOff, HardDrive, Loader2, Pencil, PlugZap,
  Plus, Power, RefreshCw, Trash2, X, XCircle,
} from 'lucide-react';
import { useConfirm } from '@/admin/hooks/use-confirm';
import { Button } from '@/admin/components/ui/button';
import { Input } from '@/admin/components/ui/input';
import { Label } from '@/admin/components/ui/label';
import { Badge } from '@/admin/components/ui/badge';
import { PageShell } from '@/admin/components/layout/page-shell';
import {
  activateStorage, addStorage, deleteStorage, listStorage, testStorage, testStorageConfig, updateStorage,
  type StorageConfig, type StorageTestResult,
} from '../../api/system';

const ALIYUN_REGIONS: Array<[string, string]> = [
  ['杭州', 'cn-hangzhou'],
  ['上海', 'cn-shanghai'],
  ['北京', 'cn-beijing'],
  ['深圳', 'cn-shenzhen'],
  ['广州', 'cn-guangzhou'],
  ['成都', 'cn-chengdu'],
  ['香港', 'cn-hongkong'],
  ['新加坡', 'ap-southeast-1'],
];

function errText(e: unknown) {
  return e instanceof Error ? e.message : String(e);
}

export default function StoragePage() {
  const { confirm, dialog: confirmDialog } = useConfirm();
  const [rows, setRows] = useState<StorageConfig[]>([]);
  const [busy, setBusy] = useState(false);
  const [edit, setEdit] = useState<StorageConfig | null>(null);
  const [showSecret, setShowSecret] = useState(false);

  const [testingId, setTestingId] = useState<number | null>(null);
  const [testingForm, setTestingForm] = useState(false);
  const [bannerResult, setBannerResult] = useState<StorageTestResult | null>(null);
  const [formResult, setFormResult] = useState<StorageTestResult | null>(null);

  const load = useCallback(async () => {
    setBusy(true);
    try {
      setRows(await listStorage());
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  function openNew() {
    setFormResult(null);
    setShowSecret(false);
    setEdit({
      storageName: 'aliyun-oss',
      provider: 's3',
      bucketName: '',
      endpoint: 'https://oss-cn-hangzhou.aliyuncs.com',
      region: 'cn-hangzhou',
      publicRead: false,
      pathStyle: false,
      presignExpireMinutes: 120,
      publicBaseUrl: '',
      objectPrefix: 'workbench',
      accessKey: '',
      secretKey: '',
      isActive: false,
      remark: '',
    });
  }

  function openEdit(r: StorageConfig) {
    setFormResult(null);
    setShowSecret(false);
    setEdit({ ...r, secretKey: '' });
  }

  function applyPreset(kind: 'aliyun' | 'cos' | 'minio' | 'local') {
    if (!edit) return;
    const base: StorageConfig = { ...edit, storageId: edit.storageId, isActive: false };
    if (kind === 'local') {
      setEdit({
        ...base,
        storageName: edit.storageId ? edit.storageName : 'local-custom',
        provider: 'local',
        bucketName: 'files',
        objectPrefix: '',
        publicRead: true,
      });
    } else if (kind === 'aliyun') {
      setEdit({
        ...base,
        storageName: edit.storageId ? edit.storageName : 'aliyun-oss',
        provider: 's3',
        bucketName: '',
        endpoint: 'https://oss-cn-hangzhou.aliyuncs.com',
        region: 'cn-hangzhou',
        pathStyle: false,
        publicRead: false,
        presignExpireMinutes: 120,
        objectPrefix: 'workbench',
      });
    } else if (kind === 'cos') {
      setEdit({
        ...base,
        storageName: edit.storageId ? edit.storageName : 'tencent-cos',
        provider: 's3',
        bucketName: '',
        endpoint: 'https://cos.ap-guangzhou.myqcloud.com',
        region: 'ap-guangzhou',
        pathStyle: false,
        publicRead: false,
        presignExpireMinutes: 120,
        objectPrefix: 'workbench',
      });
    } else {
      setEdit({
        ...base,
        storageName: edit.storageId ? edit.storageName : 'minio-local',
        provider: 's3',
        bucketName: 'files',
        endpoint: 'http://127.0.0.1:9000',
        region: 'us-east-1',
        pathStyle: true,
        publicRead: false,
        presignExpireMinutes: 120,
        objectPrefix: '',
      });
    }
    setFormResult(null);
  }

  async function save() {
    if (!edit) return;
    if (!edit.storageName || !edit.storageName.trim()) {
      toast.error('请填写存储名称');
      return;
    }
    setBusy(true);
    try {
      if (edit.storageId) await updateStorage(edit);
      else await addStorage(edit);
      toast.success('存储配置已保存');
      setEdit(null);
      await load();
    } catch (e) {
      toast.error('保存失败：' + errText(e), { duration: 8000 });
    } finally {
      setBusy(false);
    }
  }

  async function runTestSaved(r: StorageConfig) {
    if (!r.storageId || testingId !== null) return;
    setTestingId(r.storageId);
    try {
      const t = await testStorage(r.storageId);
      setBannerResult(t);
      if (t.ok) toast.success('连通测试通过');
      else toast.error('连通测试未通过，请查看页面下方提示详情');
    } catch (e) {
      toast.error('测试请求失败：' + errText(e));
    } finally {
      setTestingId(null);
    }
  }

  async function runTestForm() {
    if (!edit || testingForm) return;
    setTestingForm(true);
    setFormResult(null);
    try {
      const t = await testStorageConfig(edit);
      setFormResult(t);
    } catch (e) {
      setFormResult({ ok: false, message: errText(e) });
    } finally {
      setTestingForm(false);
    }
  }

  async function handleActivate(r: StorageConfig) {
    if (!r.storageId) return;
    try {
      await activateStorage(r.storageId);
      toast.success(`已启用「${r.storageName}」，新上传文件将写入该存储`);
      await load();
    } catch (e) {
      toast.error('启用失败：' + errText(e), { duration: 8000 });
    }
  }

  async function handleDelete(r: StorageConfig) {
    if (!r.storageId) return;
    const ok = await confirm({
      title: '删除存储配置',
      description: `确定删除存储配置「${r.storageName}」？已上传到该 Bucket 的远端文件不会被自动删除，但后台将无法再通过原配置读取它们。`,
      confirmText: '删除',
      destructive: true,
    });
    if (!ok) return;
    try {
      await deleteStorage(r.storageId);
      toast.success('已删除存储配置');
      await load();
    } catch (e) {
      toast.error('删除失败：' + errText(e), { duration: 8000 });
    }
  }

  const isS3 = (edit?.provider || 's3') === 's3';

  return (
    <PageShell
      title="对象存储"
      description="管理本机存储与云端对象存储（阿里云 OSS、腾讯云 COS、MinIO 等 S3 兼容服务）"
      actions={
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" disabled={busy} onClick={load}>
            <RefreshCw className={'size-3.5 mr-1' + (busy ? ' animate-spin' : '')} />刷新
          </Button>
          <Button size="sm" onClick={openNew}>
            <Plus className="size-3.5 mr-1" />新增存储
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="rounded-xl border bg-card p-3.5 text-xs leading-relaxed text-muted-foreground">
          <span className="font-medium text-foreground">使用步骤：</span>
          新增存储（推荐用阿里云 OSS 预设）→ 填入 Bucket、Endpoint 与 AccessKey → 点击「测试当前配置」确认连通 → 保存并启用。
          文件管理页上传的所有文件都会写入当前启用的存储；私有 Bucket 无需开启公共读，系统会自动生成限时访问链接。
        </div>

        {bannerResult && (
          <div className={
            'flex items-start justify-between gap-3 rounded-xl border p-3.5 text-xs ' +
            (bannerResult.ok
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
              : 'border-destructive/40 bg-destructive/10 text-destructive')
          }>
            <div className="flex items-start gap-2.5">
              {bannerResult.ok
                ? <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
                : <XCircle className="mt-0.5 size-4 shrink-0" />}
              <div className="space-y-1">
                <div className="font-medium">
                  {bannerResult.ok ? '连接测试成功' : '连接测试失败'}
                  {bannerResult.storageName ? `（${bannerResult.storageName}）` : ''}
                  {bannerResult.latencyMs != null ? ` · 耗时 ${bannerResult.latencyMs} ms` : ''}
                </div>
                <div className="break-all leading-relaxed">{bannerResult.message}</div>
              </div>
            </div>
            <Button size="xs" variant="ghost" onClick={() => setBannerResult(null)}><X className="size-3.5" /></Button>
          </div>
        )}

        <div className="overflow-auto rounded-xl border bg-card">
          <table className="w-full min-w-[960px] text-sm">
            <thead className="bg-muted text-xs text-muted-foreground">
              <tr>
                <th className="p-2.5 text-left">ID</th>
                <th className="p-2.5 text-left">名称</th>
                <th className="p-2.5 text-left">类型</th>
                <th className="p-2.5 text-left">Bucket / 目录</th>
                <th className="p-2.5 text-left">端点 / 本地路径</th>
                <th className="p-2.5 text-left">读权限</th>
                <th className="p-2.5 text-left">状态</th>
                <th className="p-2.5 text-right">操作</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.storageId} className="border-t border-border hover:bg-muted/30">
                  <td className="p-2.5 text-xs text-muted-foreground">{r.storageId}</td>
                  <td className="p-2.5">
                    <div className="font-medium">{r.storageName}</div>
                    {r.remark && <div className="max-w-[160px] truncate text-[11px] text-muted-foreground">{r.remark}</div>}
                  </td>
                  <td className="p-2.5">
                    {r.provider === 's3'
                      ? <Badge variant="secondary" className="font-normal"><Cloud className="mr-1 size-3" />S3 云存储</Badge>
                      : <Badge variant="outline" className="font-normal"><HardDrive className="mr-1 size-3" />本机目录</Badge>}
                  </td>
                  <td className="p-2.5 font-mono text-xs">{r.bucketName || '—'}</td>
                  <td className="p-2.5 font-mono text-xs max-w-[260px] truncate" title={r.localPath || r.endpoint || ''}>
                    {r.localPath || r.endpoint || '—'}
                  </td>
                  <td className="p-2.5 text-xs text-muted-foreground">
                    {r.provider === 's3' ? (r.publicRead ? '公共读直链' : '私有预签名') : '—'}
                  </td>
                  <td className="p-2.5">
                    {r.isActive
                      ? <Badge className="bg-emerald-600 font-normal hover:bg-emerald-600">● 启用中</Badge>
                      : <span className="text-xs text-muted-foreground">未启用</span>}
                  </td>
                  <td className="whitespace-nowrap p-2.5 text-right">
                    <div className="inline-flex items-center gap-1">
                      {!r.isActive && (
                        <Button size="xs" variant="outline" onClick={() => handleActivate(r)}>
                          <Power className="mr-0.5 size-3" />启用
                        </Button>
                      )}
                      <Button size="xs" variant="outline" disabled={testingId === r.storageId}
                              onClick={() => runTestSaved(r)}>
                        {testingId === r.storageId
                          ? <Loader2 className="mr-0.5 size-3 animate-spin" />
                          : <PlugZap className="mr-0.5 size-3" />}
                        测试
                      </Button>
                      <Button size="xs" variant="ghost" onClick={() => openEdit(r)}>
                        <Pencil className="mr-0.5 size-3" />编辑
                      </Button>
                      <Button size="xs" variant="ghost" className="text-destructive hover:text-destructive"
                              disabled={r.isActive} onClick={() => handleDelete(r)}>
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={8} className="p-10 text-center text-sm text-muted-foreground">
                    {busy ? '加载中…' : '暂无存储配置'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {edit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
             onClick={() => setEdit(null)}>
          <div className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border bg-card shadow-xl"
               onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b px-5 py-3.5">
              <h3 className="font-semibold">{edit.storageId ? '编辑存储配置' : '新增存储配置'}</h3>
              <Button size="xs" variant="ghost" onClick={() => setEdit(null)}><X className="size-4" /></Button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 text-sm">
              {/* 快捷预设 */}
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-muted-foreground">快捷填入：</span>
                <Button type="button" size="xs" variant="outline" onClick={() => applyPreset('aliyun')}>阿里云 OSS</Button>
                <Button type="button" size="xs" variant="outline" onClick={() => applyPreset('cos')}>腾讯云 COS</Button>
                <Button type="button" size="xs" variant="outline" onClick={() => applyPreset('minio')}>MinIO</Button>
                <Button type="button" size="xs" variant="outline" onClick={() => applyPreset('local')}>本机目录</Button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>存储名称 <span className="text-destructive">*</span></Label>
                  <Input placeholder="如 aliyun-oss（中英文、数字、-、_）"
                         value={edit.storageName}
                         disabled={!!edit.storageId}
                         onChange={(e) => setEdit({ ...edit, storageName: e.target.value })} />
                  <p className="text-[11px] text-muted-foreground">用于文件归属与删除定位，创建后不可改名</p>
                </div>
                <div className="space-y-1.5">
                  <Label>存储类型</Label>
                  <select
                    className="h-9 w-full rounded-xl border border-input bg-background px-3 text-sm"
                    value={edit.provider || 's3'}
                    disabled={!!edit.storageId}
                    onChange={(e) => setEdit({
                      ...edit,
                      provider: e.target.value,
                      bucketName: e.target.value === 'local' ? (edit.bucketName || 'files') : edit.bucketName,
                    })}
                  >
                    <option value="s3">S3 兼容云存储（阿里云 OSS / COS / MinIO / R2）</option>
                    <option value="local">local 本机目录</option>
                  </select>
                  {edit.storageId && <p className="text-[11px] text-muted-foreground">已有文件归属该类型，编辑时不可切换</p>}
                </div>
              </div>

              {isS3 ? (
                <>
                  <div className="space-y-1.5">
                    <Label>Endpoint（外网访问域名） <span className="text-destructive">*</span></Label>
                    <Input placeholder="https://oss-cn-hangzhou.aliyuncs.com"
                           className="font-mono text-xs"
                           value={edit.endpoint || ''}
                           onChange={(e) => setEdit({ ...edit, endpoint: e.target.value })} />
                    <p className="text-[11px] text-muted-foreground">
                      阿里云 OSS 控制台「Bucket 概览 → 访问域名 → 外网 Endpoint」。直接粘贴 Bucket 完整域名也可，系统会自动剥掉 Bucket 前缀
                    </p>
                  </div>

                  {edit.endpoint?.includes('aliyuncs.com') && (
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="text-muted-foreground">常用地域一键填：</span>
                      {ALIYUN_REGIONS.map(([label, code]) => (
                        <Button
                          key={code}
                          type="button"
                          size="xs"
                          variant={edit.region === code ? 'default' : 'ghost'}
                          className="h-6 px-2"
                          onClick={() => setEdit({
                            ...edit,
                            region: code,
                            endpoint: `https://oss-${code}.aliyuncs.com`,
                          })}
                        >
                          {label}
                        </Button>
                      ))}
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label>Region（地域 ID）</Label>
                      <Input placeholder="如 cn-hangzhou" className="font-mono text-xs"
                             value={edit.region || ''}
                             onChange={(e) => setEdit({ ...edit, region: e.target.value })} />
                      <p className="text-[11px] text-muted-foreground">需与 Bucket 所在地域一致，否则签名/重定向失败</p>
                    </div>
                    <div className="space-y-1.5">
                      <Label>Bucket 名称 <span className="text-destructive">*</span></Label>
                      <Input placeholder="你创建的 Bucket 名称" className="font-mono text-xs"
                             value={edit.bucketName || ''}
                             onChange={(e) => setEdit({ ...edit, bucketName: e.target.value })} />
                      <p className="text-[11px] text-muted-foreground">只填名称，不要带 https:// 或地域域名</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label>AccessKey ID <span className="text-destructive">*</span></Label>
                      <Input placeholder="阿里云 RAM 用户的 AccessKey ID" className="font-mono text-xs"
                             autoComplete="off"
                             value={edit.accessKey || ''}
                             onChange={(e) => setEdit({ ...edit, accessKey: e.target.value })} />
                    </div>
                    <div className="space-y-1.5">
                      <Label>
                        AccessKey Secret <span className="text-destructive">*</span>
                        {edit.hasSecret && edit.storageId && (
                          <span className="ml-2 text-[11px] font-normal text-emerald-600">已保存，留空不改</span>
                        )}
                      </Label>
                      <div className="relative">
                        <Input
                          type={showSecret ? 'text' : 'password'}
                          placeholder={edit.storageId && edit.hasSecret ? '留空则保持原密钥' : '请输入 AccessKey Secret'}
                          className="pr-9 font-mono text-xs"
                          autoComplete="new-password"
                          value={edit.secretKey || ''}
                          onChange={(e) => setEdit({ ...edit, secretKey: e.target.value })}
                        />
                        <button type="button" onClick={() => setShowSecret((v) => !v)}
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                                title={showSecret ? '隐藏密钥' : '显示密钥'}>
                          {showSecret ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                        </button>
                      </div>
                    </div>
                  </div>
                  <p className="-mt-2 text-[11px] text-muted-foreground">
                    建议使用 RAM 子账号密钥，仅授予目标 Bucket 的读写权限，不要直接使用主账号 AK/SK。密钥只存后端数据库，不会写进代码仓库。
                  </p>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label>目录前缀（可选）</Label>
                      <Input placeholder="如 workbench" className="font-mono text-xs"
                             value={edit.objectPrefix || ''}
                             onChange={(e) => setEdit({ ...edit, objectPrefix: e.target.value })} />
                      <p className="text-[11px] text-muted-foreground">对象存放在 Bucket/{'{前缀}'}/日期/ 下，便于和其他应用共用一个 Bucket</p>
                    </div>
                    <div className="space-y-1.5">
                      <Label>临时链接有效期（分钟）</Label>
                      <Input type="number" min={1} max={10080}
                             className="font-mono text-xs"
                             value={edit.presignExpireMinutes ?? 120}
                             onChange={(e) => setEdit({
                               ...edit,
                               presignExpireMinutes: e.target.value === '' ? undefined : Number(e.target.value),
                             })} />
                      <p className="text-[11px] text-muted-foreground">范围 1 ~ 10080（7 天），私有桶复制链接与预览链接的有效期</p>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label>自定义访问域名 / CDN 加速域名（可选）</Label>
                    <Input placeholder="https://cdn.example.com" className="font-mono text-xs"
                           value={edit.publicBaseUrl || ''}
                           onChange={(e) => setEdit({ ...edit, publicBaseUrl: e.target.value })} />
                    <p className="text-[11px] text-muted-foreground">绑定 OSS 自定义域名或 CDN 时填写；填写后公共直链将使用该域名拼接</p>
                  </div>

                  <div className="space-y-3 rounded-xl border bg-muted/30 p-3.5 text-xs">
                    <label className="flex items-start gap-2.5 cursor-pointer">
                      <input type="checkbox" className="mt-0.5 size-4 accent-primary"
                             checked={!!edit.publicRead}
                             onChange={(e) => setEdit({ ...edit, publicRead: e.target.checked })} />
                      <span>
                        <span className="font-medium text-foreground">公共读模式</span>
                        <span className="ml-2 text-muted-foreground">（Bucket 权限为「公共读」时勾选；不勾选则走私有预签名，私有桶推荐不勾）</span>
                      </span>
                    </label>
                    <label className="flex items-start gap-2.5 cursor-pointer">
                      <input type="checkbox" className="mt-0.5 size-4 accent-primary"
                             checked={!!edit.pathStyle}
                             onChange={(e) => setEdit({ ...edit, pathStyle: e.target.checked })} />
                      <span>
                        <span className="font-medium text-foreground">Path-Style 寻址</span>
                        <span className="ml-2 text-muted-foreground">（阿里云 OSS / 腾讯云 COS 请勿勾选；MinIO 或部分自建 S3 需要勾选）</span>
                      </span>
                    </label>
                    <p className="text-[11px] text-muted-foreground">
                      {edit.publicRead
                        ? '当前为公共读模式：复制链接返回永久直链。请确认 Bucket ACL 为公共读（或已配置上方自定义域名），否则外部直接打开链接会返回 403。'
                        : '当前为私有读模式：Bucket 保持私有最安全，列表链接和复制链接由后端实时签发带过期时间的预签名 URL，过期后刷新页面即可获取新链接。'}
                    </p>
                  </div>
                </>
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label>子目录名</Label>
                      <Input value={edit.bucketName || 'files'}
                             onChange={(e) => setEdit({ ...edit, bucketName: e.target.value })} />
                    </div>
                    <div className="space-y-1.5">
                      <Label>目录前缀（可选）</Label>
                      <Input placeholder="如 archive"
                             value={edit.objectPrefix || ''}
                             onChange={(e) => setEdit({ ...edit, objectPrefix: e.target.value })} />
                    </div>
                  </div>
                  <p className="rounded-lg bg-muted/40 p-3 text-xs leading-relaxed text-muted-foreground">
                    本地根目录为后端配置的 workbench.oss.local-root（Docker 默认挂载宿主机 ~/Documents/workbench-oss，重启容器不丢失文件）。
                    若服务器同时配置了云 OSS，也可将日志备份与绘画作品写入本地目录。
                  </p>
                </div>
              )}

              <div className="space-y-1.5">
                <Label>备注</Label>
                <Input placeholder="例如：生产图片 Bucket（杭州）"
                       value={edit.remark || ''}
                       onChange={(e) => setEdit({ ...edit, remark: e.target.value })} />
              </div>

              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input type="checkbox" className="size-4 accent-primary"
                       checked={!!edit.isActive}
                       onChange={(e) => setEdit({ ...edit, isActive: e.target.checked })} />
                <span>保存后立即设为当前启用的存储</span>
              </label>

              {formResult && (
                <div className={
                  'rounded-xl border p-3 text-xs leading-relaxed ' +
                  (formResult.ok
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
                    : 'border-destructive/40 bg-destructive/10 text-destructive')
                }>
                  <div className="mb-1 flex items-center gap-1.5 font-medium">
                    {formResult.ok ? <CheckCircle2 className="size-3.5" /> : <XCircle className="size-3.5" />}
                    <span>{formResult.ok ? '连接测试成功' : '连接测试失败'}</span>
                    {formResult.latencyMs != null && <span className="font-normal">（{formResult.latencyMs} ms）</span>}
                  </div>
                  <div className="break-all">{formResult.message}</div>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t px-5 py-3">
              <Button variant="outline" size="sm" disabled={testingForm} onClick={runTestForm}>
                {testingForm
                  ? <Loader2 className="mr-1.5 size-3.5 animate-spin" />
                  : <PlugZap className="mr-1.5 size-3.5" />}
                {testingForm ? '正在连接远端测试…' : '测试当前配置'}
              </Button>
              <div className="flex items-center gap-2">
                <Button variant="ghost" size="sm" onClick={() => setEdit(null)}>取消</Button>
                <Button size="sm" disabled={busy} onClick={save}>{busy ? '保存中…' : '保存'}</Button>
              </div>
            </div>
          </div>
        </div>
      )}
      {confirmDialog}
    </PageShell>
  );
}
