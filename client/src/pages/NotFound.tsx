import { Link } from 'react-router-dom';
import Logo from '../components/Logo';

export default function NotFound() {
  return (
    <section className="flex min-h-[80vh] flex-col items-center justify-center px-4 pt-24 text-center">
      <Logo variant="mark" className="anim-fade-in mb-6 h-24" />
      <h1 className="display text-8xl text-brand-deep">404</h1>
      <p className="mt-2 mb-8 text-lg text-muted">This page skipped leg day. It doesn't exist.</p>
      <Link to="/" className="btn btn-primary">
        Back to home
      </Link>
    </section>
  );
}
