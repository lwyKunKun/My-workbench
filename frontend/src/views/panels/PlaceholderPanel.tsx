/**
 * 占位面板——尚未实现的面板类型（harness→阶段2、health/authority→阶段3、embed→阶段4…）。
 * 显示类型与后续计划，面板配置里有 url 等信息时一并提示。
 */
export default function PlaceholderPanel({ type }: { type: string; title: string }) {
  const phase: Record<string, string> = {
    harness: 'AI 会话 · 阶段 2（Spring AI 对话闭环）',
    health: '体检 · 阶段 3/4（doctor 逻辑迁移）',
    authority: '修改权 · 阶段 3（权限门迁移）',
    embed: '外部嵌入 · 阶段 4（Palantir 等）',
    todo: '待办 · 阶段 3',
  };
  return (
    <div className="panel-empty">
      <div>🚧 {type} 面板待接入</div>
      <div className="panel-empty-sub">{phase[type] ?? '后续阶段实现'}</div>
    </div>
  );
}
