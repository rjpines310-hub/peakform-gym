import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import QRCode from 'qrcode';
import toast from 'react-hot-toast';
import { RefreshCw, ShieldAlert, ShieldCheck } from 'lucide-react';
import Logo from '../../components/Logo';
import { Badge, Button, ErrorState, PageHeader, PageLoader } from '../../components/ui';
import { confirmAction } from '../../components/confirm';
import { useAuth } from '../../context/AuthContext';
import { api, errorMessage } from '../../lib/api';
import { useApi } from '../../lib/useApi';
import { date, dateTime, daysLeft, fullName, time } from '../../lib/format';
import type { Attendance, Membership } from '../../lib/types';

export default function CheckIn() {
  const { user } = useAuth();
  const qr = useApi<{ qrToken: string; membership: Membership | null }>('/member/qr');
  const history = useApi<Attendance[]>('/member/attendance');
  const [img, setImg] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!qr.data?.qrToken) return;
    QRCode.toDataURL(`PEAKFORM:${qr.data.qrToken}`, { width: 360, margin: 1, errorCorrectionLevel: 'M', color: { dark: '#111111', light: '#ffffff' } })
      .then(setImg)
      .catch(() => toast.error('Could not render your QR code'));
  }, [qr.data?.qrToken]);

  const regenerate = async () => {
    if (!(await confirmAction({ title: 'Generate a new QR code?', text: 'Your current code will stop working immediately. Do this if you think someone else has a copy.', confirmText: 'Generate new code' }))) return;
    setBusy(true);
    try {
      const { data } = await api.post<{ qrToken: string }>('/member/qr/regenerate');
      qr.setData((d) => (d ? { ...d, qrToken: data.qrToken } : d));
      toast.success('New QR code generated');
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (qr.loading) return <PageLoader />;
  if (qr.error || !qr.data) return <ErrorState message={qr.error ?? 'Could not load your QR code'} onRetry={qr.reload} />;
  const m = qr.data.membership;

  return (
    <div>
      <PageHeader title="QR Check-in" subtitle="Show this code at the front desk to check in." />
      <div className="grid gap-6 lg:grid-cols-5">
        <div className="lg:col-span-2">
          <div className={`card mx-auto max-w-sm overflow-hidden ${m ? 'border-brand' : 'border-red-500/50'}`}>
            <div className="flex items-center justify-between bg-paper-3 px-5 py-3">
              <Logo className="h-9" />
              {m ? <Badge tone="green">Valid</Badge> : <Badge tone="red">Inactive</Badge>}
            </div>
            <div className="p-5">
              <div className={`relative mx-auto aspect-square w-full max-w-[280px] rounded-xl bg-white p-3 ${m ? 'anim-pulse-ring' : 'opacity-40 grayscale'}`}>
                {img ? <img src={img} alt="Your check-in QR code" className="h-full w-full" /> : <div className="skeleton h-full w-full" />}
              </div>
              <p className="mt-4 text-center font-display text-2xl font-extrabold uppercase italic">{fullName(user)}</p>
              {m ? (
                <p className="flex items-center justify-center gap-1.5 text-center text-sm text-emerald-700">
                  <ShieldCheck className="h-4 w-4" /> {m.membershipPlan.name} · valid until {date(m.endDate)} ({daysLeft(m.endDate)}d)
                </p>
              ) : (
                <div className="text-center">
                  <p className="flex items-center justify-center gap-1.5 text-sm text-red-700">
                    <ShieldAlert className="h-4 w-4" /> No active membership — entry will be denied
                  </p>
                  <Link to="/member/membership" className="btn btn-primary btn-sm mt-3">
                    Activate a plan
                  </Link>
                </div>
              )}
            </div>
            <div className="border-t border-line px-5 py-3 text-center">
              <Button variant="ghost" size="sm" loading={busy} onClick={regenerate}>
                <RefreshCw className="h-4 w-4" /> Generate new code
              </Button>
            </div>
          </div>
          <p className="mx-auto mt-3 max-w-sm text-center text-xs text-muted">Tip: turn up your screen brightness for faster scanning.</p>
        </div>

        <div className="lg:col-span-3">
          <h2 className="mb-3 text-2xl font-extrabold uppercase italic">Visit history</h2>
          {history.loading ? (
            <div className="skeleton h-40" />
          ) : !(history.data ?? []).length ? (
            <div className="card p-8 text-center text-muted">No visits yet. Your check-ins will appear here.</div>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Checked in</th>
                    <th>Checked out</th>
                    <th>Method</th>
                  </tr>
                </thead>
                <tbody>
                  {history.data!.map((a) => (
                    <tr key={a.id}>
                      <td className="whitespace-nowrap">{dateTime(a.checkInTime)}</td>
                      <td>{a.checkOutTime ? time(a.checkOutTime) : <Badge tone="green">In gym</Badge>}</td>
                      <td>
                        <Badge tone="gray">{a.method}</Badge>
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
