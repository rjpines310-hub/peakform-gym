import { useState } from 'react';
import toast from 'react-hot-toast';
import { Archive, Inbox, Mail, MailOpen, Phone, Reply, Trash2 } from 'lucide-react';
import { Badge, Button, EmptyState, ErrorState, PageHeader, SkeletonRows, Tabs } from '../../components/ui';
import { confirmAction } from '../../components/confirm';
import { api, errorMessage } from '../../lib/api';
import { useApi } from '../../lib/useApi';
import { dateTime } from '../../lib/format';

interface Message {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  subject?: string | null;
  message: string;
  status: 'NEW' | 'READ' | 'ARCHIVED';
  createdAt: string;
}

export default function Messages() {
  const [tab, setTab] = useState<'' | 'NEW' | 'ARCHIVED'>('');
  const { data, loading, error, reload } = useApi<Message[]>(`/admin/messages${tab ? `?status=${tab}` : ''}`);
  const [open, setOpen] = useState<string | null>(null);

  const setStatus = async (m: Message, status: Message['status']) => {
    try {
      await api.patch(`/admin/messages/${m.id}`, { status });
      if (status === 'ARCHIVED') toast.success('Message archived');
      void reload();
      window.dispatchEvent(new Event('admin:badges'));
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const toggle = (m: Message) => {
    setOpen((o) => (o === m.id ? null : m.id));
    if (m.status === 'NEW') void setStatus(m, 'READ');
  };

  const remove = async (m: Message) => {
    if (!(await confirmAction({ title: 'Delete message?', text: `From ${m.name}. This cannot be undone.`, confirmText: 'Delete', danger: true }))) return;
    try {
      await api.delete(`/admin/messages/${m.id}`);
      toast.success('Message deleted');
      void reload();
      window.dispatchEvent(new Event('admin:badges'));
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <div>
      <PageHeader title="Messages" subtitle="Enquiries sent through the website contact form." />
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: '', label: 'Inbox' },
          { value: 'NEW', label: 'Unread' },
          { value: 'ARCHIVED', label: 'Archived' },
        ]}
      />
      {loading && <SkeletonRows rows={4} />}
      {error && <ErrorState message={error} onRetry={reload} />}
      {data && !data.length && <EmptyState icon={Inbox} title="No messages">New enquiries from the contact page will appear here.</EmptyState>}
      <ul className="space-y-2">
        {(data ?? []).map((m) => (
          <li key={m.id} className={`card overflow-hidden ${m.status === 'NEW' ? 'border-brand/40' : ''}`}>
            <button onClick={() => toggle(m)} className="flex w-full items-start gap-3 p-4 text-left hover:bg-fg/[0.02]" aria-expanded={open === m.id}>
              {m.status === 'NEW' ? <Mail className="mt-0.5 h-5 w-5 shrink-0 text-brand-deep" /> : <MailOpen className="mt-0.5 h-5 w-5 shrink-0 text-muted" />}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className={m.status === 'NEW' ? 'font-bold' : 'font-semibold'}>{m.name}</p>
                  {m.status !== 'READ' && <Badge status={m.status} />}
                  <span className="ml-auto text-xs text-muted">{dateTime(m.createdAt)}</span>
                </div>
                <p className="truncate text-sm text-fg/75">{m.subject || m.message}</p>
              </div>
            </button>
            {open === m.id && (
              <div className="anim-fade-in border-t border-line px-4 py-4">
                <p className="mb-4 whitespace-pre-line text-fg/85">{m.message}</p>
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <a href={`mailto:${m.email}?subject=${encodeURIComponent(`Re: ${m.subject || 'Your enquiry to PEAKFORM'}`)}`} className="btn btn-primary btn-sm">
                    <Reply className="h-4 w-4" /> Reply to {m.email}
                  </a>
                  {m.phone && (
                    <a href={`tel:${m.phone}`} className="btn btn-dark btn-sm">
                      <Phone className="h-4 w-4" /> {m.phone}
                    </a>
                  )}
                  <div className="ml-auto flex gap-1">
                    {m.status !== 'ARCHIVED' ? (
                      <Button size="sm" variant="ghost" onClick={() => setStatus(m, 'ARCHIVED')}>
                        <Archive className="h-4 w-4" /> Archive
                      </Button>
                    ) : (
                      <Button size="sm" variant="ghost" onClick={() => setStatus(m, 'READ')}>
                        <Inbox className="h-4 w-4" /> Move to inbox
                      </Button>
                    )}
                    <Button size="sm" variant="ghost" onClick={() => remove(m)} aria-label="Delete message">
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
