/**
 * 展示格式化工具
 */

/** ISO/时间戳字符串 → 'YYYY-MM-DD HH:mm:ss'(空值返回 '-') */
export function formatDate(value?: string | number | Date | null): string {
  if (value === null || value === undefined || value === '') return '-'
  const d = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(d.getTime())) return String(value)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
}

/** 字节数 → 可读大小 */
export function formatBytes(bytes?: number | null): string {
  if (bytes === null || bytes === undefined || Number.isNaN(bytes)) return '-'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let size = bytes
  let i = 0
  while (size >= 1024 && i < units.length - 1) {
    size /= 1024
    i += 1
  }
  return `${size.toFixed(size >= 100 || i === 0 ? 0 : 1)} ${units[i]}`
}

/** 通用状态文案: 0=正常 1=停用 */
export const statusText: Record<string, string> = {
  '0': '正常',
  '1': '停用',
}

/** 工具收藏状态文案: 0=正常 1=过时 */
export const devResourceStatusText: Record<string, string> = {
  '0': '正常',
  '1': '过时',
}

/** 成功失败文案: 0=成功 1=失败 */
export const successFailText: Record<string, string> = {
  '0': '成功',
  '1': '失败',
}

/** 公告类型文案: 1=通知 2=公告 */
export const noticeTypeText: Record<string, string> = {
  '1': '通知',
  '2': '公告',
}

/** 操作类型文案(后端枚举名) */
export const businessTypeText: Record<string, string> = {
  INSERT: '新增',
  UPDATE: '修改',
  DELETE: '删除',
  EXPORT: '导出',
  IMPORT: '导入',
  FORCE: '强退',
  GENCODE: '生成代码',
  CLEAN: '清空',
  OTHER: '其他',
}

/** 菜单类型文案 */
export const menuTypeText: Record<string, string> = {
  M: '目录',
  C: '菜单',
  F: '按钮',
}

/** 性别文案 */
export const sexText: Record<string, string> = {
  '0': '男',
  '1': '女',
  '2': '未知',
}

/** 提示词类型文案 */
export const promptTypeText: Record<string, string> = {
  text: '文本',
  image: '图像',
  video: '视频',
  code: '代码',
}

/** 提示词来源文案 */
export const promptSourceText: Record<string, string> = {
  original: '原创',
  collected: '收集',
}
