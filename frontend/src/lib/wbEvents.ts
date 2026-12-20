/** 工作台跨面板事件（轻量，不引状态库）。 */

export type MemoryChangedDetail = {
  sceneId: string;
  /** 相对记忆路径，如 wuyefei/项目信息.md；可空表示场景记忆有变 */
  path?: string;
  source?: string;
};

const MEMORY = 'wb:memory-changed';

export function emitMemoryChanged(detail: MemoryChangedDetail) {
  window.dispatchEvent(new CustomEvent(MEMORY, { detail }));
}

export function onMemoryChanged(handler: (d: MemoryChangedDetail) => void): () => void {
  const fn = (e: Event) => handler((e as CustomEvent<MemoryChangedDetail>).detail);
  window.addEventListener(MEMORY, fn);
  return () => window.removeEventListener(MEMORY, fn);
}
