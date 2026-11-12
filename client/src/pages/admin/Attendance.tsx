import { useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import axios from 'axios';
import { CheckCircle2, LogOut, ScanLine, UserCheck, XCircle } from 'lucide-react';
import QRScanner from '../../components/QRScanner';
import MemberPicker, { type PickedMember } from '../../components/MemberPicker';
import { Avatar, Badge, Button, EmptyState, ErrorState, PageHeader, SkeletonRows } from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { useApi, useAction } from '../../lib/useApi';
import { date, fullName, time, toDateInput } from '../../lib/format';
import type { Attendance as AttendanceRow, Membership, MemberProfile, UserLite } from '../../lib/types';

interface Result {
  ok: boolean;
  message: string;
  member?: MemberProfile & { user: UserLite };
  membership?: Membership | null;
  at: number;
}

export default function Attendance() {
  const [day, setDay] = useState(toDateInput(new Date()));
  const { data, loading, error, reload } = useApi<{ items: AttendanceRow[]; inside: number }>(`/admin/attendance?date=${day}`);
  const [result, setResult] = useState<Result | null>(null);
  const [manual, setManual] = useState<PickedMember | null>(null);
  const [code, setCode] = useState('');
  const [working, setWorking] = useState(false);
  const { busy, run } = useAction();
  const codeInput = useRef<HTMLInputElement>(null);

  const checkIn = async (body: { qrToken?: string; memberProfileId?: string }) => {
    if (working) return;
    setWorking(true);
    try {
      const { data: r } = await api.post<{ member: Result['member']; membership: Membership }>('/admin/attendance/check-in', body);
      setResult({ ok: true, message: 'Checked in', member: r.member, membership: r.membership, at: Date.now() });
      toast.success(`${fullName(r.member?.user)} checked in`);
      setManual(null);
      if (day === toDateInput(new Date())) void reload();
    } catch (err) {
      const payload = axios.isAxiosError(err) ? (err.response?.data as { member?: Result['member'] }) : undefined;
      setResult({ ok: false, message: errorMessage(err), member: payload?.member, at: Date.now() });
    } finally {
      setWorking(false);
      setCode('');
      codeInput.current?.focus();
    }
  };

  const submitCode = (e: FormEvent) => {
    e.preventDefault();
    if (code.trim()) void checkIn({ qrToken: code.trim() });
  };

  const checkOut = (a: AttendanceRow) =>
    run(a.id, async () => {
      try {
        await api.post(`/admin/attendance/${a.id}/check-out`);
        toast.success(`${fullName(a.memberProfile?.user)} checked out`);
        void reload();
      } catch (err) {
        toast.error(errorMessage(err));
      }
    });

  return (
    <div>
      <PageHeader title="Check-in" subtitle="Scan member QR codes or search manually. Entry is only allowed with an active membership." />
      <div className="grid gap-6 xl:grid-cols-5">
        <div className="space-y-4 xl:col-span-2">
          <div className="card p-4">
            <QRScanner onScan={(t) => void checkIn({ qrToken: t })} paused={working} />
            <form onSubmit={submitCode} className="mt-4 flex gap-2">
              <div className="relative flex-1">
                <ScanLine className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" />
                <input
                  ref={codeInput}
                  className="input pl-9"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="USB scanner / paste QR code"
                  aria-label="QR code value"
                  autoComplete="off"
                />
              </div>
              <Button type="submit" loading={working && !!code} disabled={!code.trim()}>
                Check in
              </Button>
            </form>
          </div>

          <div className="card space-y-3 p-4">
            <MemberPicker value={manual} onChange={setManual} label="Manual check-in" />
            <Button className="w-full" disabled={!manual} loading={working && !!manual} onClick={() => manual && checkIn({ memberProfileId: manual.id })}>
              <UserCheck className="h-4 w-4" /> Check in member
            </Button>
          </div>

          {result && (
            <div key={result.at} className={`card anim-scale-in border-2 p-5 ${result.ok ? 'border-emerald-500/70 bg-emerald-500/5' : 'border-red-500/70 bg-red-500/5'}`} role="status" aria-live="polite">
              <div className="flex items-center gap-3">
                {result.ok ? <CheckCircle2 className="h-10 w-10 shrink-0 text-emerald-700" /> : <XCircle className="h-10 w-10 shrink-0 text-red-700" />}
                <div className="min-w-0">
                  <p className={`font-display text-2xl font-extrabold uppercase italic ${result.ok ? 'text-emerald-700' : 'text-red-700'}`}>{result.ok ? 'Access granted' : 'Access denied'}</p>
                  {!result.ok && <p className="text-sm text-fg/80">{result.message}</p>}
                </div>
              </div>
              {result.member && (
                <div className="mt-4 flex items-center gap-3 border-t border-line pt-4">
                  <Avatar user={result.member.user} size="h-12 w-12" />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{fullName(result.member.user)}</p>
                    {result.membership ? (
                      <p className="text-sm text-muted">
                        {result.membership.membershipPlan.name} · until {date(result.membership.endDate)}
                      </p>
                    ) : (
                      <p className="text-sm text-red-700">No active membership</p>
                    )}
                  </div>
                  <Link to={`/admin/members/${result.member.id}`} className="btn btn-dark btn-sm">
                    Profile
                  </Link>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="xl:col-span-3">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <h2 className="text-2xl font-extrabold uppercase italic">Attendance log</h2>
              {data && day === toDateInput(new Date()) && <Badge tone="green">{data.inside} in gym now</Badge>}
            </div>
            <input type="date" className="input w-auto" value={day} max={toDateInput(new Date())} onChange={(e) => setDay(e.target.value)} aria-label="Attendance date" />
          </div>
          {loading && <SkeletonRows rows={5} />}
          {error && <ErrorState message={error} onRetry={reload} />}
          {data && !data.items.length && <EmptyState icon={UserCheck} title="No check-ins">No members checked in on this day.</EmptyState>}
          {data && !!data.items.length && (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Member</th>
                    <th>In</th>
                    <th>Out</th>
                    <th>Method</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((a) => (
                    <tr key={a.id}>
                      <td>
                        <Link to={`/admin/members/${a.memberProfileId}`} className="flex items-center gap-2 hover:text-brand-deep">
                          <Avatar user={a.memberProfile?.user} size="h-8 w-8" />
                          <span className="whitespace-nowrap">{fullName(a.memberProfile?.user)}</span>
                        </Link>
                      </td>
                      <td>{time(a.checkInTime)}</td>
                      <td>{a.checkOutTime ? time(a.checkOutTime) : <Badge tone="green">In gym</Badge>}</td>
                      <td>
                        <Badge tone="gray">{a.method}</Badge>
                      </td>
                      <td className="text-right">
                        {!a.checkOutTime && (
                          <Button size="sm" variant="dark" loading={busy === a.id} onClick={() => checkOut(a)}>
                            <LogOut className="h-4 w-4" /> Check out
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
