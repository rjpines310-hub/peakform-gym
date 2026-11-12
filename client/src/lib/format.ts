const peso = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP', maximumFractionDigits: 2, minimumFractionDigits: 0 });

export const money = (v: number | string | null | undefined) => peso.format(Number(v ?? 0));

export const num = (v: number | string | null | undefined, digits = 1) =>
  v === null || v === undefined || v === '' ? '—' : Number(v).toLocaleString(undefined, { maximumFractionDigits: digits });

export const date = (d?: string | Date | null) =>
  d ? new Date(d).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '—';

export const dateTime = (d?: string | Date | null) =>
  d ? new Date(d).toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—';

export const time = (d?: string | Date | null) => (d ? new Date(d).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : '—');

export const weekday = (d: string | Date) => new Date(d).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });

export const relative = (d: string | Date) => {
  const diff = (Date.now() - new Date(d).getTime()) / 1000;
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  if (diff < 604800) return `${Math.floor(diff / 86400)}d ago`;
  return date(d);
};

export const daysLeft = (end: string | Date) => Math.max(0, Math.ceil((new Date(end).getTime() - Date.now()) / 86400000));

export const label = (s?: string | null) => (s ? s.replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()) : '');

export const fullName = (u?: { firstName: string; lastName: string } | null) => (u ? `${u.firstName} ${u.lastName}` : '');

export const initials = (u?: { firstName: string; lastName: string } | null) => (u ? `${u.firstName[0] ?? ''}${u.lastName[0] ?? ''}`.toUpperCase() : '');

/** Value for <input type="datetime-local"> in local time. */
export const toLocalInput = (d: string | Date) => {
  const x = new Date(d);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}T${pad(x.getHours())}:${pad(x.getMinutes())}`;
};

export const toDateInput = (d?: string | Date | null) => (d ? toLocalInput(d).slice(0, 10) : '');

export const lines = (s?: string | null) => (s ? s.split(/\r?\n/).map((l) => l.trim()).filter(Boolean) : []);

export const downloadCsv = (filename: string, rows: (string | number | null | undefined)[][]) => {
  const csv = rows.map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  a.click();
  URL.revokeObjectURL(url);
};
