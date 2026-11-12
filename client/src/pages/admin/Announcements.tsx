import { useState, type FormEvent } from 'react';
import toast from 'react-hot-toast';
import { Megaphone, Send } from 'lucide-react';
import { Button, Input, PageHeader, Select, SkeletonRows, Textarea } from '../../components/ui';
import { confirmAction } from '../../components/confirm';
import { api, errorMessage } from '../../lib/api';
import { useApi } from '../../lib/useApi';
import { dateTime, fullName, label } from '../../lib/format';

const audiences = {
  ALL: 'Everyone (members & staff)',
  MEMBERS: 'All members',
  ACTIVE_MEMBERS: 'Members with an active plan',
  STAFF: 'Staff only',
} as const;

interface Sent {
  id: string;
  details: string;
  createdAt: string;
  user: { firstName: string; lastName: string };
}

export default function Announcements() {
  const history = useApi<Sent[]>('/admin/notifications/sent');
  const [form, setForm] = useState({ title: '', message: '', audience: 'ALL' as keyof typeof audiences });
  const [busy, setBusy] = useState(false);

  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.title.trim() || !form.message.trim()) return toast.error('Title and message are required');
    if (!(await confirmAction({ title: 'Send announcement?', text: `"${form.title}" to ${audiences[form.audience].toLowerCase()}.`, confirmText: 'Send now' }))) return;
    setBusy(true);
    try {
      const { data } = await api.post<{ sent: number }>('/admin/notifications/broadcast', form);
      toast.success(`Sent to ${data.sent} people`);
      setForm({ title: '', message: '', audience: form.audience });
      void history.reload();
      window.dispatchEvent(new Event('notifications:changed'));
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader title="Announcements" subtitle="Send in-app notifications to members and staff — schedule changes, holiday hours, promos." />
      <div className="grid gap-6 lg:grid-cols-5">
        <form onSubmit={send} className="card space-y-4 p-6 lg:col-span-3">
          <Input label="Title" value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} maxLength={100} placeholder="e.g. Holiday hours this weekend" />
          <Textarea label="Message" value={form.message} onChange={(e) => setForm((f) => ({ ...f, message: e.target.value }))} rows={5} maxLength={1000} hint={`${form.message.length}/1000`} />
          <Select label="Send to" value={form.audience} onChange={(e) => setForm((f) => ({ ...f, audience: e.target.value as keyof typeof audiences }))}>
            {Object.entries(audiences).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </Select>
          <Button type="submit" loading={busy} className="w-full">
            <Send className="h-4 w-4" /> Send announcement
          </Button>
        </form>
        <div className="lg:col-span-2">
          <h2 className="mb-3 flex items-center gap-2 text-xl font-extrabold uppercase italic">
            <Megaphone className="h-5 w-5 text-brand-deep" /> Recently sent
          </h2>
          {history.loading && <SkeletonRows rows={3} />}
          {history.data && !history.data.length && <p className="text-sm text-muted">Nothing sent yet.</p>}
          <ul className="space-y-2">
            {(history.data ?? []).map((h) => {
              let d: { title?: string; audience?: string; recipients?: number } = {};
              try {
                d = JSON.parse(h.details);
              } catch {
                /* older rows may be plain text */
              }
              return (
                <li key={h.id} className="card p-3">
                  <p className="font-semibold">{d.title ?? h.details}</p>
                  <p className="text-xs text-muted">
                    {label(d.audience)} · {d.recipients ?? '?'} recipients · {fullName(h.user)} · {dateTime(h.createdAt)}
                  </p>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </div>
  );
}
