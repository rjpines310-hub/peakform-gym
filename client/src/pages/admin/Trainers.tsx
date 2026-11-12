import { useRef, useState, type FormEvent } from 'react';
import toast from 'react-hot-toast';
import { Camera, Pencil, Plus, UsersRound } from 'lucide-react';
import { Avatar, Badge, Button, EmptyState, ErrorState, Input, Modal, PageHeader, SkeletonRows, Textarea, Toggle } from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { useApi } from '../../lib/useApi';
import { fullName } from '../../lib/format';
import type { Trainer } from '../../lib/types';

function TrainerForm({ trainer, onClose, onSaved }: { trainer?: Trainer; onClose: () => void; onSaved: () => void }) {
  const u = trainer?.staffProfile?.user;
  const [form, setForm] = useState({
    firstName: u?.firstName ?? '',
    lastName: u?.lastName ?? '',
    email: u?.email ?? '',
    phone: u?.phone ?? '',
    password: '',
    position: trainer?.staffProfile?.position ?? 'Trainer',
    bio: trainer?.staffProfile?.bio ?? '',
    specialties: trainer?.specialties ?? '',
    certifications: trainer?.certifications ?? '',
    experience: trainer?.experience != null ? String(trainer.experience) : '',
    isActive: trainer?.isActive ?? true,
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.firstName.trim() || !form.lastName.trim()) return setError('Name is required');
    if (!/^\S+@\S+\.\S+$/.test(form.email)) return setError('Enter a valid email');
    if (!trainer && (form.password.length < 8 || !/[A-Za-z]/.test(form.password) || !/\d/.test(form.password))) return setError('Password needs 8+ characters with a letter and a number');
    setBusy(true);
    setError('');
    try {
      if (trainer) await api.put(`/admin/trainers/${trainer.id}`, form);
      else await api.post('/admin/trainers', form);
      toast.success(trainer ? 'Trainer updated' : 'Trainer added — they can log in to the staff portal');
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
      title={trainer ? 'Edit trainer' : 'Add trainer'}
      size="max-w-2xl"
      footer={
        <>
          <Button variant="dark" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="trainer-form" loading={busy}>
            Save
          </Button>
        </>
      }
    >
      <form id="trainer-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        {error && <p className="rounded-md bg-red-500/10 px-3 py-2 text-sm text-red-700 sm:col-span-2" role="alert">{error}</p>}
        <Input label="First name *" value={form.firstName} onChange={set('firstName')} />
        <Input label="Last name *" value={form.lastName} onChange={set('lastName')} />
        <Input label="Email (login) *" type="email" value={form.email} onChange={set('email')} />
        <Input label="Phone" value={form.phone} onChange={set('phone')} />
        {!trainer && <Input label="Temporary password *" value={form.password} onChange={set('password')} autoComplete="off" />}
        <Input label="Title / position" value={form.position} onChange={set('position')} />
        <Input label="Specialties (comma separated)" value={form.specialties} onChange={set('specialties')} placeholder="Strength, HIIT, Mobility" className="sm:col-span-2" />
        <Input label="Certifications" value={form.certifications} onChange={set('certifications')} />
        <Input label="Years of experience" type="number" min="0" value={form.experience} onChange={set('experience')} />
        <Textarea label="Bio (public)" value={form.bio} onChange={set('bio')} rows={4} className="sm:col-span-2" />
        <div className="sm:col-span-2">
          <Toggle checked={form.isActive} onChange={(v) => setForm((f) => ({ ...f, isActive: v }))} label="Show on website and allow bookings" />
        </div>
      </form>
    </Modal>
  );
}

function PhotoButton({ t, onDone }: { t: Trainer; onDone: () => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const upload = async (file?: File) => {
    if (!file || !t.staffProfile) return;
    if (file.size > 3 * 1024 * 1024) return toast.error('Image must be under 3 MB');
    const fd = new FormData();
    fd.append('avatar', file);
    setBusy(true);
    try {
      await api.post(`/admin/users/${t.staffProfile.user.id}/avatar`, fd);
      toast.success('Photo updated');
      onDone();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
      if (ref.current) ref.current.value = '';
    }
  };
  return (
    <>
      <Button size="sm" variant="dark" loading={busy} onClick={() => ref.current?.click()}>
        <Camera className="h-4 w-4" /> Photo
      </Button>
      <input ref={ref} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => upload(e.target.files?.[0])} />
    </>
  );
}

export default function Trainers() {
  const { data, loading, error, reload } = useApi<Trainer[]>('/admin/trainers');
  const [editing, setEditing] = useState<Trainer | 'new' | null>(null);
  return (
    <div>
      <PageHeader
        title="Trainers"
        subtitle="Profiles shown on the website. Trainers log in to manage their classes and clients."
        actions={
          <Button onClick={() => setEditing('new')}>
            <Plus className="h-4 w-4" /> Add trainer
          </Button>
        }
      />
      {loading && <SkeletonRows rows={3} />}
      {error && <ErrorState message={error} onRetry={reload} />}
      {data && !data.length && <EmptyState icon={UsersRound} title="No trainers yet" action={<Button onClick={() => setEditing('new')}>Add trainer</Button>} />}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {(data ?? []).map((t) => {
          const u = t.staffProfile!.user;
          return (
            <div key={t.id} className={`card flex flex-col p-5 ${t.isActive ? '' : 'opacity-60'}`}>
              <div className="flex items-center gap-4">
                <Avatar user={u} size="h-16 w-16 text-xl" />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="truncate text-xl font-extrabold uppercase italic">{fullName(u)}</h3>
                    {!t.isActive && <Badge tone="gray">Hidden</Badge>}
                  </div>
                  <p className="text-sm text-brand-deep">{t.staffProfile?.position || 'Trainer'}</p>
                  <p className="truncate text-xs text-muted">{u.email}</p>
                </div>
              </div>
              {t.specialties && <p className="mt-3 text-sm text-fg/75">{t.specialties}</p>}
              <div className="mt-3 flex gap-4 text-xs text-muted">
                <span>{t._count?.classes ?? 0} upcoming classes</span>
                <span>{t._count?.trainingSessions ?? 0} PT sessions</span>
              </div>
              <div className="mt-4 flex gap-2 border-t border-line pt-3">
                <Button size="sm" variant="dark" onClick={() => setEditing(t)}>
                  <Pencil className="h-4 w-4" /> Edit
                </Button>
                <PhotoButton t={t} onDone={reload} />
              </div>
            </div>
          );
        })}
      </div>
      {editing && <TrainerForm trainer={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} onSaved={reload} />}
    </div>
  );
}
