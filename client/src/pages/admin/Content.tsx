import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ExternalLink, Save } from 'lucide-react';
import Logo from '../../components/Logo';
import { Button, ErrorState, Input, PageHeader, PageLoader, Textarea } from '../../components/ui';
import { useSettings } from '../../context/SettingsContext';
import { api, errorMessage } from '../../lib/api';
import { useApi } from '../../lib/useApi';
import type { Settings } from '../../lib/types';

const fields = ['gymName', 'tagline', 'heroTitle', 'heroHighlight', 'heroSubtitle', 'about', 'address', 'phone', 'email', 'openingHours', 'facebookUrl', 'instagramUrl'] as const;
type Form = Record<(typeof fields)[number], string>;

export default function Content() {
  const { reload: reloadPublic } = useSettings();
  const { data, loading, error, reload } = useApi<Settings>('/admin/settings');
  const [form, setForm] = useState<Form | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (data) setForm(Object.fromEntries(fields.map((f) => [f, data[f] ?? ''])) as Form);
  }, [data]);

  if (loading || (!form && !error)) return <PageLoader />;
  if (error || !form) return <ErrorState message={error ?? 'Could not load settings'} onRetry={reload} />;

  const set = (k: keyof Form) => (e: { target: { value: string } }) => setForm((f) => f && { ...f, [k]: e.target.value });

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.gymName.trim()) return toast.error('Gym name is required');
    setBusy(true);
    try {
      await api.put('/admin/settings', form);
      await reloadPublic();
      toast.success('Website updated');
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={save}>
      <PageHeader
        title="Website Content"
        subtitle="Text and contact details shown across the public website."
        actions={
          <>
            <Link to="/" target="_blank" className="btn btn-dark">
              <ExternalLink className="h-4 w-4" /> View site
            </Link>
            <Button type="submit" loading={busy}>
              <Save className="h-4 w-4" /> Publish changes
            </Button>
          </>
        }
      />
      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <section className="card space-y-4 p-6">
            <h2 className="text-2xl font-extrabold uppercase italic">Homepage hero</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="Headline (line 1)" value={form.heroTitle} onChange={set('heroTitle')} placeholder="REACH YOUR" maxLength={60} />
              <Input label="Headline (line 2, gold)" value={form.heroHighlight} onChange={set('heroHighlight')} placeholder="PEAK FORM." maxLength={40} />
            </div>
            <Textarea label="Subheading" value={form.heroSubtitle} onChange={set('heroSubtitle')} rows={2} maxLength={300} />
            <Input label="Tagline" value={form.tagline} onChange={set('tagline')} hint="Shown above the hero headline and in the footer" maxLength={150} />
          </section>
          <section className="card space-y-4 p-6">
            <h2 className="text-2xl font-extrabold uppercase italic">About page</h2>
            <Input label="Gym name" value={form.gymName} onChange={set('gymName')} />
            <Textarea label="Our story" value={form.about} onChange={set('about')} rows={7} hint="Separate paragraphs with a blank line" />
          </section>
        </div>
        <div className="space-y-6">
          <section className="card space-y-4 p-6">
            <h2 className="text-2xl font-extrabold uppercase italic">Contact & hours</h2>
            <Textarea label="Address" value={form.address} onChange={set('address')} rows={2} />
            <Input label="Phone" value={form.phone} onChange={set('phone')} hint="Also shown to members as the GCash/Maya number" />
            <Input label="Email" type="email" value={form.email} onChange={set('email')} />
            <Textarea label="Opening hours (one line per row)" value={form.openingHours} onChange={set('openingHours')} rows={3} />
          </section>
          <section className="card space-y-4 p-6">
            <h2 className="text-2xl font-extrabold uppercase italic">Social links</h2>
            <Input label="Facebook URL" value={form.facebookUrl} onChange={set('facebookUrl')} placeholder="https://facebook.com/…" />
            <Input label="Instagram URL" value={form.instagramUrl} onChange={set('instagramUrl')} placeholder="https://instagram.com/…" />
          </section>
          <section className="card p-6">
            <h2 className="mb-3 text-2xl font-extrabold uppercase italic">Brand</h2>
            <div className="grid grid-cols-2 gap-3">
              <div className="flex items-center justify-center rounded-lg border border-line bg-paper p-4">
                <Logo className="h-14" />
              </div>
              <div className="flex items-center justify-center rounded-lg bg-ink p-4">
                <Logo on="dark" className="h-14" />
              </div>
            </div>
            <p className="mt-2 text-xs text-muted">The PEAKFORM logo is applied automatically across the site, portals and favicon.</p>
          </section>
        </div>
      </div>
    </form>
  );
}
