import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CheckCheck } from 'lucide-react';
import { api } from '../lib/api';
import { relative } from '../lib/format';
import type { Notification } from '../lib/types';

/** Bell with unread count; polls every minute. `viewAllHref` links to the full notifications page. */
export default function NotificationBell({ viewAllHref }: { viewAllHref: string }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Notification[]>([]);
  const [unread, setUnread] = useState(0);
  const box = useRef<HTMLDivElement>(null);

  const load = async () => {
    try {
      const { data } = await api.get<{ items: Notification[]; unread: number }>('/notifications');
      setItems(data.items);
      setUnread(data.unread);
    } catch {
      /* bell is non-critical */
    }
  };

  useEffect(() => {
    void load();
    const t = setInterval(load, 60000);
    const refresh = () => void load();
    window.addEventListener('notifications:changed', refresh);
    return () => {
      clearInterval(t);
      window.removeEventListener('notifications:changed', refresh);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);

  const markAll = async () => {
    await api.post('/notifications/read-all');
    setItems((xs) => xs.map((x) => ({ ...x, isRead: true })));
    setUnread(0);
  };

  const openItem = async (n: Notification) => {
    if (n.isRead) return;
    await api.post(`/notifications/${n.id}/read`);
    setItems((xs) => xs.map((x) => (x.id === n.id ? { ...x, isRead: true } : x)));
    setUnread((u) => Math.max(0, u - 1));
  };

  return (
    <div className="relative" ref={box}>
      <button
        type="button"
        onClick={() => {
          setOpen((o) => !o);
          if (!open) void load();
        }}
        className="relative rounded-full p-2 text-fg/80 transition-colors hover:bg-fg/5 hover:text-fg"
        aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}
        aria-expanded={open}
      >
        <Bell className="h-5 w-5" />
        {unread > 0 && (
          <span className="absolute -top-0.5 -right-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand px-1 text-[11px] font-bold text-ink">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>
      {open && (
        <div className="anim-scale-in absolute right-0 z-50 mt-2 w-[min(92vw,22rem)] overflow-hidden rounded-xl border border-line bg-paper-2 shadow-2xl">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <span className="font-display font-bold uppercase">Notifications</span>
            {unread > 0 && (
              <button onClick={markAll} className="inline-flex items-center gap-1 text-xs text-brand-deep hover:underline">
                <CheckCheck className="h-3.5 w-3.5" /> Mark all read
              </button>
            )}
          </div>
          <ul className="max-h-80 overflow-y-auto">
            {items.length === 0 && <li className="px-4 py-8 text-center text-sm text-muted">You're all caught up.</li>}
            {items.slice(0, 8).map((n) => (
              <li key={n.id}>
                <button onClick={() => openItem(n)} className={`w-full border-b border-line/60 px-4 py-3 text-left transition-colors hover:bg-fg/[0.03] ${n.isRead ? 'opacity-60' : ''}`}>
                  <div className="flex items-start gap-2">
                    {!n.isRead && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand" />}
                    <div className="min-w-0">
                      <p className="text-sm font-semibold">{n.title}</p>
                      <p className="line-clamp-2 text-xs text-muted">{n.message}</p>
                      <p className="mt-1 text-[11px] text-fg/40">{relative(n.createdAt)}</p>
                    </div>
                  </div>
                </button>
              </li>
            ))}
          </ul>
          <Link to={viewAllHref} onClick={() => setOpen(false)} className="block px-4 py-3 text-center text-sm font-semibold text-brand-deep hover:bg-fg/[0.03]">
            View all notifications
          </Link>
        </div>
      )}
    </div>
  );
}
