import { useRef, useState, type FormEvent } from 'react';
import toast from 'react-hot-toast';
import { Camera, KeyRound, Save } from 'lucide-react';
import { Avatar, Button, Input, PageHeader, Select, Textarea } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { api, errorMessage } from '../../lib/api';
import { date, label, toDateInput } from '../../lib/format';
import type { Me } from '../../lib/types';

export default function Profile() {
  const { user, setUser } = useAuth();
  const mp = user?.memberProfile;
  const [form, setForm] = useState({
    firstName: user?.firstName ?? '',
    lastName: user?.lastName ?? '',
    phone: user?.phone ?? '',
    dateOfBirth: toDateInput(mp?.dateOfBirth),
    gender: mp?.gender ?? '',
    address: mp?.address ?? '',
    emergencyContact: mp?.emergencyContact ?? '',
    emergencyPhone: mp?.emergencyPhone ?? '',
    bio: user?.staffProfile?.bio ?? '',
  });
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [pwError, setPwError] = useState('');
  const [saving, setSaving] = useState(false);
  const [savingPw, setSavingPw] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  if (!user) return null;

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.firstName.trim() || !form.lastName.trim()) return toast.error('First and last name are required');
    setSaving(true);
    try {
      const { data } = await api.put<Me>('/auth/me', { ...form, bio: user.staffProfile ? form.bio : undefined });
      setUser(data);
      toast.success('Profile saved');
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const changePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (pw.newPassword.length < 8 || !/[A-Za-z]/.test(pw.newPassword) || !/[0-9]/.test(pw.newPassword)) return setPwError('New password needs 8+ characters with a letter and a number');
    if (pw.newPassword !== pw.confirm) return setPwError('Passwords do not match');
    setPwError('');
    setSavingPw(true);
    try {
      await api.put('/auth/me/password', { currentPassword: pw.currentPassword, newPassword: pw.newPassword });
      setPw({ currentPassword: '', newPassword: '', confirm: '' });
      toast.success('Password changed');
    } catch (err) {
      setPwError(errorMessage(err));
    } finally {
      setSavingPw(false);
    }
  };

  const upload = async (file?: File) => {
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) return toast.error('Image must be under 3 MB');
    const fd = new FormData();
    fd.append('avatar', file);
    setUploading(true);
    try {
      const { data } = await api.post<Me>('/auth/me/avatar', fd);
      setUser(data);
      toast.success('Photo updated');
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div>
      <PageHeader title="My Profile" subtitle={`${label(user.role)} · member since ${date(user.createdAt)}`} />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <form onSubmit={save} className="card space-y-5 p-6">
            <div className="flex items-center gap-4">
              <div className="relative">
                <Avatar user={user} size="h-20 w-20 text-2xl" />
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  disabled={uploading}
                  className="absolute -right-1 -bottom-1 rounded-full bg-brand p-2 text-ink shadow-lg transition-transform hover:scale-110 disabled:opacity-60"
                  aria-label="Change photo"
                >
                  <Camera className="h-4 w-4" />
                </button>
                <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={(e) => upload(e.target.files?.[0])} />
              </div>
              <div>
                <p className="font-display text-2xl font-bold uppercase">
                  {user.firstName} {user.lastName}
                </p>
                <p className="text-sm text-muted">{user.email}</p>
                {uploading && <p className="text-xs text-brand-deep">Uploading…</p>}
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="First name" value={form.firstName} onChange={set('firstName')} autoComplete="given-name" />
              <Input label="Last name" value={form.lastName} onChange={set('lastName')} autoComplete="family-name" />
              <Input label="Mobile number" value={form.phone} onChange={set('phone')} autoComplete="tel" />
              <Input label="Email" value={user.email} disabled hint="Contact the front desk to change your email" />
              {mp && (
                <>
                  <Input label="Date of birth" type="date" max={toDateInput(new Date())} value={form.dateOfBirth} onChange={set('dateOfBirth')} />
                  <Select label="Gender" value={form.gender} onChange={set('gender')}>
                    <option value="">Prefer not to say</option>
                    <option>Female</option>
                    <option>Male</option>
                    <option>Non-binary</option>
                  </Select>
                  <Textarea label="Address" value={form.address} onChange={set('address')} rows={2} className="sm:col-span-2" />
                  <Input label="Emergency contact name" value={form.emergencyContact} onChange={set('emergencyContact')} />
                  <Input label="Emergency contact phone" value={form.emergencyPhone} onChange={set('emergencyPhone')} />
                </>
              )}
              {user.staffProfile && <Textarea label="Bio (shown on your public trainer profile)" value={form.bio} onChange={set('bio')} rows={4} className="sm:col-span-2" />}
            </div>
            <div className="flex justify-end">
              <Button type="submit" loading={saving}>
                <Save className="h-4 w-4" /> Save changes
              </Button>
            </div>
          </form>
        </div>
        <form onSubmit={changePassword} className="card h-fit space-y-4 p-6">
          <h2 className="flex items-center gap-2 text-2xl font-extrabold uppercase italic">
            <KeyRound className="h-5 w-5 text-brand-deep" /> Password
          </h2>
          {pwError && <p className="rounded-md bg-red-500/10 px-3 py-2 text-sm text-red-700" role="alert">{pwError}</p>}
          <Input label="Current password" type="password" autoComplete="current-password" value={pw.currentPassword} onChange={(e) => setPw((p) => ({ ...p, currentPassword: e.target.value }))} />
          <Input label="New password" type="password" autoComplete="new-password" value={pw.newPassword} onChange={(e) => setPw((p) => ({ ...p, newPassword: e.target.value }))} hint="8+ characters with a letter and a number" />
          <Input label="Confirm new password" type="password" autoComplete="new-password" value={pw.confirm} onChange={(e) => setPw((p) => ({ ...p, confirm: e.target.value }))} />
          <Button type="submit" variant="dark" loading={savingPw} className="w-full" disabled={!pw.currentPassword || !pw.newPassword}>
            Update password
          </Button>
        </form>
      </div>
    </div>
  );
}
