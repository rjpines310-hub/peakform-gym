import { useState, type FormEvent } from 'react';
import toast from 'react-hot-toast';
import { KeyRound, Pencil, Plus, ShieldCheck } from 'lucide-react';
import { Avatar, Badge, Button, EmptyState, ErrorState, Input, Modal, PageHeader, Select, SkeletonRows } from '../../components/ui';
import { promptText } from '../../components/confirm';
import { useAuth } from '../../context/AuthContext';
import { api, errorMessage } from '../../lib/api';
import { useApi } from '../../lib/useApi';
import { date, fullName, label } from '../../lib/format';

interface StaffUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone?: string | null;
  role: 'ADMIN' | 'RECEPTIONIST' | 'TRAINER';
  status: 'ACTIVE' | 'SUSPENDED' | 'INACTIVE';
  avatar?: string | null;
  createdAt: string;
  staffProfile?: { position?: string | null } | null;
}

const roleInfo: Record<StaffUser['role'], string> = {
  ADMIN: 'Full access: settings, staff, reports, plans, inventory and refunds.',
  RECEPTIONIST: 'Front desk: members, check-in, payments, POS, bookings and messages.',
  TRAINER: 'Coaching: own classes & rosters, PT sessions, client workouts and progress.',
};

function StaffForm({ staff, onClose, onSaved }: { staff?: StaffUser; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({
    firstName: staff?.firstName ?? '',
    lastName: staff?.lastName ?? '',
    email: staff?.email ?? '',
    phone: staff?.phone ?? '',
    role: staff?.role ?? 'RECEPTIONIST',
    status: staff?.status ?? 'ACTIVE',
    position: staff?.staffProfile?.position ?? '',
    password: '',
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!staff) {
      if (!form.firstName.trim() || !form.lastName.trim()) return setError('Name is required');
      if (!/^\S+@\S+\.\S+$/.test(form.email)) return setError('Enter a valid email');
      if (form.password.length < 8 || !/[A-Za-z]/.test(form.password) || !/\d/.test(form.password)) return setError('Password needs 8+ characters with a letter and a number');
    }
    setBusy(true);
    setError('');
    try {
      if (staff) await api.put(`/admin/staff/${staff.id}`, { role: form.role, status: form.status, position: form.position });
      else await api.post('/admin/staff', form);
      toast.success(staff ? 'Staff account updated' : 'Staff account created');
      onSaved();
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={staff ? `Edit ${fullName(staff)}` : 'New staff account'}
      footer={
        <>
          <Button variant="dark" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="staff-form" loading={busy}>
            Save
          </Button>
        </>
      }
    >
      <form id="staff-form" onSubmit={submit} className="grid grid-cols-2 gap-4">
        {error && <p className="col-span-2 rounded-md bg-red-500/10 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}
        {!staff && (
          <>
            <Input label="First name *" value={form.firstName} onChange={set('firstName')} />
            <Input label="Last name *" value={form.lastName} onChange={set('lastName')} />
            <Input label="Email (login) *" type="email" value={form.email} onChange={set('email')} className="col-span-2" />
            <Input label="Phone" value={form.phone} onChange={set('phone')} />
            <Input label="Temporary password *" value={form.password} onChange={set('password')} autoComplete="off" />
          </>
        )}
        <Select label="Role" value={form.role} onChange={set('role')}>
          <option value="RECEPTIONIST">Receptionist</option>
          <option value="TRAINER">Trainer</option>
          <option value="ADMIN">Admin</option>
        </Select>
        <Input label="Position / title" value={form.position} onChange={set('position')} />
        <p className="col-span-2 -mt-2 text-xs text-muted">{roleInfo[form.role as StaffUser['role']]}</p>
        {staff && (
          <Select label="Account status" value={form.status} onChange={set('status')} className="col-span-2">
            <option value="ACTIVE">Active</option>
            <option value="SUSPENDED">Suspended (cannot log in)</option>
            <option value="INACTIVE">Inactive (left the gym)</option>
          </Select>
        )}
      </form>
    </Modal>
  );
}

export default function Staff() {
  const { user } = useAuth();
  const { data, loading, error, reload } = useApi<StaffUser[]>('/admin/staff');
  const [editing, setEditing] = useState<StaffUser | 'new' | null>(null);

  const resetPassword = async (s: StaffUser) => {
    const pw = await promptText({ title: 'Reset password', text: `New temporary password for ${fullName(s)} (8+ chars, letter & number).`, confirmText: 'Reset', minLength: 8 });
    if (!pw) return;
    try {
      await api.post(`/admin/staff/${s.id}/reset-password`, { password: pw });
      toast.success('Password reset');
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <div>
      <PageHeader
        title="Staff & Roles"
        subtitle="Accounts that can access the staff portal, and what each role can do."
        actions={
          <Button onClick={() => setEditing('new')}>
            <Plus className="h-4 w-4" /> New staff
          </Button>
        }
      />
      <div className="mb-6 grid gap-3 md:grid-cols-3">
        {(Object.keys(roleInfo) as StaffUser['role'][]).map((r) => (
          <div key={r} className="card p-4">
            <p className="flex items-center gap-2 font-display text-lg font-bold uppercase">
              <ShieldCheck className="h-4 w-4 text-brand-deep" /> {label(r)}
            </p>
            <p className="text-sm text-muted">{roleInfo[r]}</p>
          </div>
        ))}
      </div>
      {loading && <SkeletonRows rows={4} />}
      {error && <ErrorState message={error} onRetry={reload} />}
      {data && !data.length && <EmptyState title="No staff accounts" />}
      {data && !!data.length && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Role</th>
                <th>Position</th>
                <th>Status</th>
                <th>Since</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data.map((s) => (
                <tr key={s.id}>
                  <td>
                    <div className="flex items-center gap-2">
                      <Avatar user={s} size="h-8 w-8" />
                      <div>
                        <p className="font-semibold">
                          {fullName(s)} {s.id === user?.id && <span className="text-xs text-brand-deep">(you)</span>}
                        </p>
                        <p className="text-xs text-muted">{s.email}</p>
                      </div>
                    </div>
                  </td>
                  <td>
                    <Badge tone={s.role === 'ADMIN' ? 'amber' : s.role === 'TRAINER' ? 'blue' : 'gray'}>{label(s.role)}</Badge>
                  </td>
                  <td className="text-muted">{s.staffProfile?.position || '—'}</td>
                  <td>
                    <Badge status={s.status} />
                  </td>
                  <td className="text-muted">{date(s.createdAt)}</td>
                  <td className="text-right whitespace-nowrap">
                    <Button size="sm" variant="ghost" onClick={() => setEditing(s)} aria-label={`Edit ${fullName(s)}`}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => resetPassword(s)} aria-label={`Reset password for ${fullName(s)}`}>
                      <KeyRound className="h-4 w-4" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {editing && <StaffForm staff={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} onSaved={reload} />}
    </div>
  );
}
