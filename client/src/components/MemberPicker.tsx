import { useEffect, useState } from 'react';
import { Search, X } from 'lucide-react';
import { Avatar } from './ui';
import { api } from '../lib/api';
import { fullName } from '../lib/format';
import type { MemberProfile, UserLite } from '../lib/types';

export type PickedMember = MemberProfile & { user: UserLite };

/** Type-ahead search over members (name, email or phone). */
export default function MemberPicker({ value, onChange, label = 'Member', autoFocus }: { value: PickedMember | null; onChange: (m: PickedMember | null) => void; label?: string; autoFocus?: boolean }) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState<PickedMember[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (q.trim().length < 2) {
      setResults([]);
      return;
    }
    setLoading(true);
    const t = setTimeout(async () => {
      try {
        const { data } = await api.get<PickedMember[]>(`/admin/member-search?q=${encodeURIComponent(q.trim())}`);
        setResults(data);
      } catch {
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  if (value)
    return (
      <div>
        <p className="label">{label}</p>
        <div className="flex items-center gap-3 rounded-md border border-brand/50 bg-brand-soft px-3 py-2">
          <Avatar user={value.user} size="h-8 w-8" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{fullName(value.user)}</p>
            <p className="truncate text-xs text-muted">{value.user.email}</p>
          </div>
          <button type="button" onClick={() => onChange(null)} className="rounded p-1 text-muted hover:text-fg" aria-label="Clear member">
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    );

  return (
    <div className="relative">
      <label className="label" htmlFor="member-picker">
        {label}
      </label>
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" />
        <input id="member-picker" className="input pl-9" placeholder="Search name, email or phone…" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" autoFocus={autoFocus} />
      </div>
      {q.trim().length >= 2 && (
        <ul className="absolute z-20 mt-1 max-h-64 w-full overflow-y-auto rounded-md border border-line bg-paper-2 shadow-2xl">
          {loading && <li className="px-3 py-2 text-sm text-muted">Searching…</li>}
          {!loading && !results.length && <li className="px-3 py-2 text-sm text-muted">No members found</li>}
          {results.map((m) => (
            <li key={m.id}>
              <button
                type="button"
                onClick={() => {
                  onChange(m);
                  setQ('');
                }}
                className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-fg/5"
              >
                <Avatar user={m.user} size="h-8 w-8" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{fullName(m.user)}</p>
                  <p className="truncate text-xs text-muted">{m.user.email}</p>
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
