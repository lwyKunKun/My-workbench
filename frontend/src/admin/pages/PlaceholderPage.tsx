import { useLocation } from 'react-router-dom';

/** 尚未移植业务页的占位。 */
export default function AdminPlaceholderPage({ title }: { title?: string }) {
  const loc = useLocation();
  return (
    <div className="p-6">
      <h2 className="text-base font-[Georgia,serif] mb-2">{title || '功能建设中'}</h2>
      <p className="text-sm text-muted-foreground">
        路径 <code className="text-xs bg-muted px-1 rounded">{loc.pathname}</code>
        —— M1+ 将从 personal-work 整包迁入对应 features。
      </p>
    </div>
  );
}
