import { Component, type ErrorInfo, type ReactNode } from 'react';
import Logo from './Logo';

/** Catches render errors so a single broken component shows a recovery screen instead of a blank page. */
export default class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Render error', error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-paper px-4 text-center text-fg">
        <Logo variant="stacked" className="h-24" />
        <h1 className="display text-4xl">Something went wrong</h1>
        <p className="max-w-md text-muted">An unexpected error occurred while showing this page. Reloading usually fixes it.</p>
        <div className="flex gap-2">
          <button className="btn btn-primary" onClick={() => window.location.reload()}>
            Reload page
          </button>
          <a className="btn btn-dark" href="/">
            Go home
          </a>
        </div>
      </div>
    );
  }
}
