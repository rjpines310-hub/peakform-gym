import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ExternalLink, LogOut, Menu, X, type LucideIcon } from 'lucide-react';
import toast from 'react-hot-toast';
import Logo from './Logo';
import NotificationBell from './NotificationBell';
import { Avatar, PageLoader } from './ui';
import { homeFor, useAuth } from '../context/AuthContext';
import { fullName, label } from '../lib/format';
import type { Role } from '../lib/types';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
  badge?: number;
}

/** Redirects to /login (remembering where the user was going) unless the user has one of `roles`. */
export function RequireAuth({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <PageLoader />;
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  if (!roles.includes(user.role)) return <Navigate to={homeFor(user)} replace />;
  return <>{children}</>;
}

export default function PortalLayout({ nav, base, children }: { nav: NavItem[]; base: string; children: ReactNode }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setOpen(false);
    window.scrollTo(0, 0);
  }, [pathname]);

  const doLogout = async () => {
    await logout();
    toast.success('Logged out');
    navigate('/login');
  };

  const sidebar = (
    <nav className="flex h-full flex-col" aria-label="Portal">
      <div className="flex h-20 items-center justify-between border-b border-line px-5">
        <Link to="/" aria-label="PEAKFORM website">
          <Logo className="h-10" />
        </Link>
        <button className="rounded-md p-1.5 text-muted lg:hidden" onClick={() => setOpen(false)} aria-label="Close menu">
          <X className="h-5 w-5" />
        </button>
      </div>
      <ul className="flex-1 space-y-0.5 overflow-y-auto px-3 py-4">
        {nav.map((item) => (
          <li key={item.to}>
            <NavLink
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `group relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold transition-colors ${
                  isActive ? 'bg-brand text-ink' : 'text-fg/75 hover:bg-fg/5 hover:text-fg'
                }`
              }
            >
              <item.icon className="h-[18px] w-[18px] shrink-0" />
              <span className="flex-1">{item.label}</span>
              {!!item.badge && <span className="rounded-full bg-red-500 px-1.5 py-0.5 text-[10px] leading-none font-bold text-fg">{item.badge}</span>}
            </NavLink>
          </li>
        ))}
      </ul>
      <div className="border-t border-line p-3">
        <Link to="/" className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-muted hover:bg-fg/5 hover:text-fg">
          <ExternalLink className="h-[18px] w-[18px]" /> View website
        </Link>
        <button onClick={doLogout} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-muted hover:bg-red-500/10 hover:text-red-700">
          <LogOut className="h-[18px] w-[18px]" /> Log out
        </button>
      </div>
    </nav>
  );

  return (
    <div className="min-h-screen bg-paper">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 border-r border-line bg-paper-2 lg:block">{sidebar}</aside>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="anim-fade-in absolute inset-0 bg-black/50" onClick={() => setOpen(false)} />
          <aside className="page-enter absolute inset-y-0 left-0 w-72 max-w-[85vw] border-r border-line bg-paper-2">{sidebar}</aside>
        </div>
      )}
      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-line bg-paper/90 px-4 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-3">
            <button className="rounded-md p-2 lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu">
              <Menu className="h-6 w-6" />
            </button>
            <Link to={base} className="lg:hidden" aria-label="Dashboard">
              <Logo variant="mark" className="h-8" />
            </Link>
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
            <NotificationBell viewAllHref={`${base}/notifications`} />
            <Link to={`${base}/profile`} className="flex items-center gap-2 rounded-full py-1 pr-1 pl-1 hover:bg-fg/5 sm:pr-3">
              <Avatar user={user} size="h-9 w-9" />
              <span className="hidden text-left leading-tight sm:block">
                <span className="block text-sm font-semibold">{fullName(user)}</span>
                <span className="block text-xs text-muted">{label(user?.role)}</span>
              </span>
            </Link>
          </div>
        </header>
        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <div key={pathname} className="page-enter">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
