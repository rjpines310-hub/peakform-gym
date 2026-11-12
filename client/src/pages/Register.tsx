import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import toast from 'react-hot-toast';
import { UserPlus } from 'lucide-react';
import AuthShell from '../components/AuthShell';
import { Button, Input } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { errorMessage } from '../lib/api';
import { safeNext } from './Login';

const schema = z
  .object({
    firstName: z.string().trim().min(1, 'First name is required'),
    lastName: z.string().trim().min(1, 'Last name is required'),
    email: z.string().trim().email('Enter a valid email'),
    phone: z.string().trim().regex(/^$|^[0-9+()\-\s]{7,20}$/, 'Enter a valid phone number'),
    password: z.string().min(8, 'At least 8 characters').regex(/[A-Za-z]/, 'Include a letter').regex(/[0-9]/, 'Include a number'),
    confirm: z.string(),
    terms: z.literal(true, { message: 'Please accept the gym rules to continue' }),
  })
  .refine((d) => d.password === d.confirm, { message: 'Passwords do not match', path: ['confirm'] });

type Form = { firstName: string; lastName: string; email: string; phone: string; password: string; confirm: string; terms: boolean };

const strength = (p: string) => [p.length >= 8, /[A-Z]/.test(p) && /[a-z]/.test(p), /[0-9]/.test(p), /[^A-Za-z0-9]/.test(p)].filter(Boolean).length;

const Register = () => {
  const { user, register, loading } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [form, setForm] = useState<Form>({ firstName: '', lastName: '', email: '', phone: '', password: '', confirm: '', terms: false });
  const [errors, setErrors] = useState<Partial<Record<keyof Form, string>>>({});
  const [busy, setBusy] = useState(false);
  const plan = params.get('plan');
  const next = plan ? `/member/membership?plan=${plan}` : params.get('next');

  if (!loading && user) return <Navigate to={safeNext(next, user)} replace />;

  const set = (k: keyof Form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const score = strength(form.password);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const parsed = schema.safeParse(form);
    if (!parsed.success) {
      setErrors(Object.fromEntries(parsed.error.issues.map((i) => [i.path[0], i.message])));
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      const { confirm: _c, terms: _t, ...body } = parsed.data;
      const me = await register(body);
      toast.success(`Welcome to PEAKFORM, ${me.firstName}!`);
      navigate(safeNext(next ?? '/member/membership', me), { replace: true });
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell
      title="Join PEAKFORM"
      subtitle={
        <>
          Already a member?{' '}
          <Link to="/login" className="font-semibold text-brand-deep hover:underline">
            Log in
          </Link>
        </>
      }
    >
      <form onSubmit={submit} className="grid grid-cols-2 gap-4" noValidate>
        <Input label="First name" value={form.firstName} onChange={set('firstName')} error={errors.firstName} autoComplete="given-name" />
        <Input label="Last name" value={form.lastName} onChange={set('lastName')} error={errors.lastName} autoComplete="family-name" />
        <Input label="Email" type="email" value={form.email} onChange={set('email')} error={errors.email} autoComplete="email" className="col-span-2" />
        <Input label="Mobile number (optional)" type="tel" value={form.phone} onChange={set('phone')} error={errors.phone} autoComplete="tel" className="col-span-2" />
        <div className="col-span-2">
          <Input label="Password" type="password" value={form.password} onChange={set('password')} error={errors.password} autoComplete="new-password" />
          {form.password && (
            <div className="mt-2 flex gap-1" aria-label={`Password strength ${score} of 4`}>
              {[0, 1, 2, 3].map((i) => (
                <span key={i} className={`h-1 flex-1 rounded-full transition-colors ${i < score ? (score <= 1 ? 'bg-red-500' : score <= 2 ? 'bg-brand' : 'bg-emerald-500') : 'bg-paper-4'}`} />
              ))}
            </div>
          )}
        </div>
        <Input label="Confirm password" type="password" value={form.confirm} onChange={set('confirm')} error={errors.confirm} autoComplete="new-password" className="col-span-2" />
        <label className="col-span-2 flex items-start gap-3 text-sm text-fg/80">
          <input type="checkbox" checked={form.terms} onChange={(e) => setForm((f) => ({ ...f, terms: e.target.checked }))} className="mt-0.5 h-4 w-4 accent-[#eba51e]" />
          <span>I agree to follow the gym rules and understand memberships activate once payment is confirmed.</span>
        </label>
        {errors.terms && <p className="col-span-2 -mt-2 text-xs text-red-700">{errors.terms}</p>}
        <Button type="submit" loading={busy} size="lg" className="btn-shine col-span-2">
          <UserPlus className="h-5 w-5" /> Create account
        </Button>
      </form>
    </AuthShell>
  );
};

export default Register;
