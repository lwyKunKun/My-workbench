import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { api, streamChat } from '../services/api';
import type { PermissionRequest } from '../types/api';

/**
 * 全局权限卡（人机共批的 UI 侧）：
 * 3s 轮询挂起的写权限申请 → 右下角弹卡 → 批准/拒绝。
 * 决定后 feedback 作为续聊消息发回会话（后台消费流，agent 接着干活）。
 */
export default function PermissionCard() {
  const [pending, setPending] = useState<PermissionRequest[]>([]);
  const [busyId, setBusyId] = useState('');
  const timer = useRef<number | null>(null);

  const poll = useCallback(async () => {
    try {
      setPending(await api.pendingPermissions());
    } catch { /* 后端未就绪静默 */ }
  }, []);

  useEffect(() => {
    poll();
    timer.current = window.setInterval(poll, 3000);
    return () => { if (timer.current) window.clearInterval(timer.current); };
  }, [poll]);

  async function decide(req: PermissionRequest, approve: boolean) {
    setBusyId(req.id);
    try {
      const r = await api.decidePermission(req.id, approve);
      // 后台把 feedback 发回会话（agent 续聊），流式结果不在此渲染
      if (req.sessionId) {
        streamChat(req.sessionId, r.feedback, () => {}).catch(() => { /* 静默 */ });
      }
      setPending((list) => list.filter((p) => p.id !== req.id));
    } catch (e) {
      alert('处理失败：' + String(e));
    } finally {
      setBusyId('');
    }
  }

  if (pending.length === 0) return null;
  const req = pending[0];   // 一次处理一张

  let content = '';
  try {
    content = JSON.parse(req.argsJson ?? '{}').content ?? '';
  } catch { /* ignore */ }

  return (
    <div className="perm-card">
      <div className="perm-head">
        <span className="perm-tier">{"ABCDEFG".includes(req.tier) ? req.tier + " 档" : req.tier}</span>
        <span className="perm-title">AI 申请写入（{req.sceneId}）</span>
      </div>
      <div className="perm-reason">{req.reason}</div>
      <div className="perm-path">📄 {req.relPath}</div>
      {content && <pre className="perm-content">{content.slice(0, 400)}{content.length > 400 ? '…' : ''}</pre>}
      <div className="perm-actions">
        <Button
          type="button"
          className="flex-1 bg-[var(--ok)] hover:bg-[var(--ok)]/90"
          disabled={busyId === req.id}
          onClick={() => decide(req, true)}
        >
          批准写入
        </Button>
        <Button
          type="button"
          variant="destructive"
          className="flex-1"
          disabled={busyId === req.id}
          onClick={() => decide(req, false)}
        >
          拒绝
        </Button>
        {pending.length > 1 && <span className="perm-more">还有 {pending.length - 1} 个待批</span>}
      </div>
    </div>
  );
}
