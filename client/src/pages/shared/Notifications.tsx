import toast from 'react-hot-toast';
import { Bell, CheckCheck, Trash2 } from 'lucide-react';
import { Badge, Button, EmptyState, ErrorState, PageHeader, SkeletonRows } from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { useApi } from '../../lib/useApi';
import { dateTime, label } from '../../lib/format';
import type { Notification } from '../../lib/types';

export default function Notifications() {
  const { data, setData, loading, error, reload } = useApi<{ items: Notification[]; unread: number }>('/notifications');
  const changed = () => window.dispatchEvent(new Event('notifications:changed'));

  const markAll = async () => {
    try {
      await api.post('/notifications/read-all');
      setData((d) => d && { items: d.items.map((n) => ({ ...n, isRead: true })), unread: 0 });
      changed();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };
  const markRead = async (n: Notification) => {
    if (n.isRead) return;
    try {
      await api.post(`/notifications/${n.id}/read`);
      setData((d) => d && { items: d.items.map((x) => (x.id === n.id ? { ...x, isRead: true } : x)), unread: Math.max(0, d.unread - 1) });
      changed();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };
  const remove = async (n: Notification) => {
    try {
      await api.delete(`/notifications/${n.id}`);
      setData((d) => d && { items: d.items.filter((x) => x.id !== n.id), unread: d.unread - (n.isRead ? 0 : 1) });
      changed();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <div>
      <PageHeader
        title="Notifications"
        subtitle={data ? `${data.unread} unread` : undefined}
        actions={
          !!data?.unread && (
            <Button variant="dark" onClick={markAll}>
              <CheckCheck className="h-4 w-4" /> Mark all as read
            </Button>
          )
        }
      />
      {loading && <SkeletonRows rows={5} />}
      {error && <ErrorState message={error} onRetry={reload} />}
      {data && !data.items.length && <EmptyState icon={Bell} title="No notifications">Booking confirmations, payment updates and gym announcements will show up here.</EmptyState>}
      <ul className="space-y-2">
        {(data?.items ?? []).map((n, i) => (
          <li
            key={n.id}
            className={`card page-enter flex items-start gap-3 p-4 transition-colors ${n.isRead ? 'opacity-70' : 'border-brand/30'}`}
            style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}
          >
            <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${n.isRead ? 'bg-paper-4' : 'bg-brand'}`} aria-hidden />
            <button className="min-w-0 flex-1 text-left" onClick={() => markRead(n)}>
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-semibold">{n.title}</p>
                <Badge tone="gray">{label(n.type.split('_')[0])}</Badge>
              </div>
              <p className="text-sm text-fg/75">{n.message}</p>
              <p className="mt-1 text-xs text-muted">{dateTime(n.createdAt)}</p>
            </button>
            <button onClick={() => remove(n)} className="rounded-md p-2 text-muted hover:bg-red-500/10 hover:text-red-700" aria-label="Delete notification">
              <Trash2 className="h-4 w-4" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
