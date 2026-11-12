import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { LayoutDashboard, Menu, X } from 'lucide-react';
import Logo from './Logo';
import NotificationBell from './NotificationBell';
import { homeFor, useAuth } from '../context/AuthContext';

const links = [
  { to: '/', label: 'Home' },
  { to: '/about', label: 'About' },
  { to: '/membership', label: 'Membership' },
  { to: '/classes', label: 'Classes' },
  { to: '/trainers', label: 'Trainers' },
  { to: '/shop', label: 'Shop' },
  { to: '/gallery', label: 'Gallery' },
  { to: '/contact', label: 'Contact' },
];

const Navbar = () => {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const overHero = pathname === '/' && !scrolled && !open;

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  const dashboard = user ? homeFor(user) : '/login';

  return (
    <nav
      className={`fixed inset-x-0 top-0 z-50 transition-[background-color,border-color,backdrop-filter] duration-300 ${
        overHero ? 'border-b border-transparent bg-transparent' : 'border-b border-line bg-paper/90 backdrop-blur-md'
      }`}
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between md:h-20">
          <Link to="/" className="flex items-center" aria-label="PEAKFORM home">
            <Logo className="h-10 md:h-12" />
          </Link>

          <div className="hidden items-center gap-1 lg:flex">
            {links.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                end={l.to === '/'}
                className={({ isActive }) =>
                  `group relative px-3 py-2 font-display text-[15px] font-bold uppercase tracking-wider transition-colors ${isActive ? 'text-brand-deep' : 'text-fg/85 hover:text-fg'}`
                }
              >
                {({ isActive }) => (
                  <>
                    {l.label}
                    <span
                      className={`absolute inset-x-3 -bottom-0.5 h-0.5 origin-left bg-brand transition-transform duration-300 ease-(--ease-snap) ${isActive ? 'scale-x-100' : 'scale-x-0 group-hover:scale-x-100'}`}
                    />
                  </>
                )}
              </NavLink>
            ))}
          </div>

          <div className="flex items-center gap-2">
            {user ? (
              <>
                <NotificationBell viewAllHref={`${dashboard}/notifications`} />
                <Link to={dashboard} className="btn btn-primary btn-sm hidden sm:inline-flex">
                  <LayoutDashboard className="h-4 w-4" /> Dashboard
                </Link>
              </>
            ) : (
              <>
                <Link to="/login" className="btn btn-ghost btn-sm hidden sm:inline-flex">
                  Login
                </Link>
                <Link to="/register" className="btn btn-primary btn-sm btn-shine hidden sm:inline-flex">
                  Join Now
                </Link>
              </>
            )}
            <button className="rounded-md p-2 text-fg lg:hidden" onClick={() => setOpen((o) => !o)} aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open}>
              {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
            </button>
          </div>
        </div>
      </div>

      {open && (
        <div className="anim-fade-in border-t border-line bg-paper lg:hidden">
          <div className="mx-auto max-w-7xl space-y-1 px-4 py-4">
            {links.map((l, i) => (
              <NavLink
                key={l.to}
                to={l.to}
                end={l.to === '/'}
                style={{ animationDelay: `${i * 40}ms` }}
                className={({ isActive }) =>
                  `page-enter block rounded-md px-3 py-3 font-display text-xl font-bold uppercase italic ${isActive ? 'bg-brand-soft text-brand-deep' : 'text-fg/90 hover:bg-fg/5'}`
                }
              >
                {l.label}
              </NavLink>
            ))}
            <div className="grid grid-cols-2 gap-2 pt-3">
              {user ? (
                <Link to={dashboard} className="btn btn-primary col-span-2">
                  <LayoutDashboard className="h-4 w-4" /> My Dashboard
                </Link>
              ) : (
                <>
                  <Link to="/login" className="btn btn-dark">
                    Login
                  </Link>
                  <Link to="/register" className="btn btn-primary">
                    Join Now
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </nav>
  );
};

export default Navbar;
