import { Link } from 'react-router-dom';
import { Clock, Globe, Mail, MapPin, Phone } from 'lucide-react';
import Logo from './Logo';
import { useSettings } from '../context/SettingsContext';
import { lines } from '../lib/format';

const Footer = () => {
  const { settings } = useSettings();
  return (
    <footer className="relative mt-24 border-t border-line bg-paper-2">
      <div className="absolute inset-x-0 top-0 h-1 bg-brand" aria-hidden />
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <Logo variant="stacked" className="mb-4 h-24" />
            <p className="text-muted">{settings.tagline || 'Fitness · Strength · Conditioning'}</p>
            <div className="mt-4 flex gap-2">
              {settings.facebookUrl && (
                <a href={settings.facebookUrl} target="_blank" rel="noreferrer" className="btn btn-dark btn-sm">
                  <Globe className="h-4 w-4" /> Facebook
                </a>
              )}
              {settings.instagramUrl && (
                <a href={settings.instagramUrl} target="_blank" rel="noreferrer" className="btn btn-dark btn-sm">
                  <Globe className="h-4 w-4" /> Instagram
                </a>
              )}
            </div>
          </div>
          <div>
            <h3 className="mb-4 text-lg font-bold uppercase italic">Explore</h3>
            <ul className="space-y-2 text-muted">
              {[
                ['/about', 'About Us'],
                ['/membership', 'Membership'],
                ['/classes', 'Class Schedule'],
                ['/trainers', 'Trainers'],
                ['/shop', 'Shop'],
                ['/gallery', 'Gallery'],
                ['/contact', 'Contact'],
              ].map(([to, l]) => (
                <li key={to}>
                  <Link to={to} className="transition-colors hover:text-brand-deep">
                    {l}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="mb-4 text-lg font-bold uppercase italic">Members</h3>
            <ul className="space-y-2 text-muted">
              <li><Link to="/login" className="transition-colors hover:text-brand-deep">Member Login</Link></li>
              <li><Link to="/register" className="transition-colors hover:text-brand-deep">Create Account</Link></li>
              <li><Link to="/member/classes" className="transition-colors hover:text-brand-deep">Book a Class</Link></li>
              <li><Link to="/member/check-in" className="transition-colors hover:text-brand-deep">My QR Check-in</Link></li>
            </ul>
          </div>
          <div>
            <h3 className="mb-4 text-lg font-bold uppercase italic">Visit Us</h3>
            <ul className="space-y-3 text-sm text-muted">
              {settings.address && (
                <li className="flex gap-2"><MapPin className="h-4 w-4 shrink-0 text-brand-deep" /> {settings.address}</li>
              )}
              {settings.phone && (
                <li className="flex gap-2"><Phone className="h-4 w-4 shrink-0 text-brand-deep" /> <a href={`tel:${settings.phone}`} className="hover:text-fg">{settings.phone}</a></li>
              )}
              {settings.email && (
                <li className="flex gap-2"><Mail className="h-4 w-4 shrink-0 text-brand-deep" /> <a href={`mailto:${settings.email}`} className="break-all hover:text-fg">{settings.email}</a></li>
              )}
              {settings.openingHours && (
                <li className="flex gap-2">
                  <Clock className="h-4 w-4 shrink-0 text-brand-deep" />
                  <span>{lines(settings.openingHours).map((l) => <span key={l} className="block">{l}</span>)}</span>
                </li>
              )}
            </ul>
          </div>
        </div>
        <div className="mt-12 flex flex-col items-center justify-between gap-2 border-t border-line pt-6 text-sm text-muted sm:flex-row">
          <p>&copy; {new Date().getFullYear()} {settings.gymName}. All rights reserved.</p>
          <p className="font-display font-bold tracking-widest text-fg/40 uppercase italic">Reach your peak.</p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
