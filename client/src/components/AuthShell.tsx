import type { ReactNode } from 'react';
import Logo from './Logo';
import { FadeImage } from './motion';

/** Split layout for login/register: brand panel + form. */
export default function AuthShell({ title, subtitle, children }: { title: string; subtitle: ReactNode; children: ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden overflow-hidden lg:block">
        <FadeImage
          src="https://images.unsplash.com/photo-1517836357463-d25dfeac3438?w=1400&q=75&auto=format"
          alt=""
          className="anim-ken-burns absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-linear-to-br from-paper/95 via-paper/80 to-paper/40" />
        <div className="anim-slash-in absolute top-[-10%] right-24 h-[120%] w-5 rotate-[24deg] bg-brand" aria-hidden />
        <div className="relative flex h-full flex-col justify-between p-12 pt-32">
          <Logo variant="stacked" tagline className="anim-fade-in h-44 self-start" />
          <div>
            <p className="display text-6xl">
              <span className="line-mask">
                <span>Show up.</span>
              </span>
              <span className="line-mask">
                <span className="text-brand-deep" style={{ animationDelay: '150ms' }}>
                  Get stronger.
                </span>
              </span>
            </p>
            <p className="mt-4 max-w-md text-fg/70">Book classes, track progress and check in with your phone — all from one account.</p>
          </div>
        </div>
      </div>
      <div className="flex items-center justify-center px-4 pt-28 pb-16 sm:px-8">
        <div className="w-full max-w-md">
          <Logo variant="stacked" className="mx-auto mb-8 h-24 lg:hidden" />
          <h1 className="display text-5xl">{title}</h1>
          <p className="mt-2 mb-8 text-muted">{subtitle}</p>
          {children}
        </div>
      </div>
    </div>
  );
}
