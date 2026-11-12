import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Eye, EyeOff, LogIn, Dumbbell, ShieldCheck, User, UserCog } from 'lucide-react';
import AuthShell from '../components/AuthShell';
import { Button, Input } from '../components/ui';
import { homeFor, useAuth } from '../context/AuthContext';
import { errorMessage } from '../lib/api';
import type { Me } from '../lib/types';

/** Only follow `next` if it points inside the area this user may access. */
export const safeNext = (next: string | null, user: Me) => {
  if (!next || !next.startsWith('/') || next.startsWith('//')) return homeFor(user);
  if (next.startsWith('/admin') && user.role === 'MEMBER') return homeFor(user);
  if (next.startsWith('/member') && user.role !== 'MEMBER') return homeFor(user);
  return next;
};

// Seeded accounts (server/prisma/seed.ts). Shown in dev, and on the public demo build (VITE_DEMO_MODE=true),
// where the server's DEMO_MODE stops visitors from changing these accounts' logins.
const DEMO_ACCOUNTS = import.meta.env.DEV || import.meta.env.VITE_DEMO_MODE === 'true'
  ? [
      { role: 'Admin', email: 'admin@activgym.com', password: 'Admin@12345', icon: ShieldCheck },
      { role: 'Front desk', email: 'frontdesk@activgym.com', password: 'Staff@12345', icon: UserCog },
      { role: 'Trainer', email: 'marco@activgym.com', password: 'Trainer@12345', icon: Dumbbell },
      { role: 'Member', email: 'member@activgym.com', password: 'Member@12345', icon: User },
    ]
  : [];

const Login = () => {
  const { user, login, loading } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [demoBusy, setDemoBusy] = useState('');

  if (!loading && user) return <Navigate to={safeNext(params.get('next'), user)} replace />;

  const signIn = async (emailValue: string, passwordValue: string) => {
    setError('');
    try {
      const me = await login(emailValue, passwordValue);
      toast.success(`Welcome back, ${me.firstName}!`);
      navigate(safeNext(params.get('next'), me), { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setError('Enter your email and password');
      return;
    }
    setBusy(true);
    await signIn(email.trim(), password);
    setBusy(false);
  };

  const demoSignIn = async (account: (typeof DEMO_ACCOUNTS)[number]) => {
    setEmail(account.email);
    setPassword(account.password);
    setDemoBusy(account.role);
    await signIn(account.email, account.password);
    setDemoBusy('');
  };

  return (
    <AuthShell
      title="Welcome back"
      subtitle={
        <>
          New to PEAKFORM?{' '}
          <Link to={`/register${params.get('next') ? `?next=${encodeURIComponent(params.get('next')!)}` : ''}`} className="font-semibold text-brand-deep hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      {DEMO_ACCOUNTS.length > 0 && (
        <div className="mb-6 border-b border-line pb-5">
          <p className="mb-3 text-center text-xs font-semibold tracking-wider text-muted uppercase">One-click demo sign in</p>
          <div className="grid grid-cols-2 gap-2">
            {DEMO_ACCOUNTS.map((account) => (
              <Button
                key={account.role}
                variant="outline"
                size="sm"
                loading={demoBusy === account.role}
                disabled={busy || (!!demoBusy && demoBusy !== account.role)}
                onClick={() => demoSignIn(account)}
                title={account.email}
              >
                {demoBusy !== account.role && <account.icon className="h-4 w-4" />} {account.role}
              </Button>
            ))}
          </div>
          <p className="mt-3 text-center text-xs text-muted">Or log in with your own account below.</p>
        </div>
      )}
      <form onSubmit={submit} className="space-y-4" noValidate>
        {error && (
          <div className="anim-scale-in rounded-md border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-700" role="alert">
            {error}
          </div>
        )}
        <Input label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
        <div className="relative">
          <Input label="Password" type={show ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          <button type="button" onClick={() => setShow((s) => !s)} className="absolute top-9 right-3 text-muted hover:text-fg" aria-label={show ? 'Hide password' : 'Show password'}>
            {show ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
          </button>
        </div>
        <Button type="submit" loading={busy} disabled={!!demoBusy} size="lg" className="btn-shine w-full">
          <LogIn className="h-5 w-5" /> Log in
        </Button>
        <p className="text-center text-sm text-muted">Forgot your password? Ask the front desk to reset it for you.</p>
      </form>
    </AuthShell>
  );
};

export default Login;
