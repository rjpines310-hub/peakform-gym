import { useState, type FormEvent } from 'react';
import { z } from 'zod';
import toast from 'react-hot-toast';
import { CheckCircle2, Clock, Mail, MapPin, Phone, Send } from 'lucide-react';
import { PageHero } from '../components/PageHero';
import { Reveal } from '../components/motion';
import { Button, Input, Textarea } from '../components/ui';
import { useSettings } from '../context/SettingsContext';
import { api, errorMessage } from '../lib/api';
import { lines } from '../lib/format';

const schema = z.object({
  name: z.string().trim().min(2, 'Please enter your name'),
  email: z.string().trim().email('Enter a valid email'),
  phone: z.string().trim().max(30).optional(),
  subject: z.string().trim().max(150).optional(),
  message: z.string().trim().min(10, 'Message should be at least 10 characters'),
});
type Form = z.infer<typeof schema>;
const empty: Form = { name: '', email: '', phone: '', subject: '', message: '' };

const Contact = () => {
  const { settings } = useSettings();
  const [form, setForm] = useState<Form>(empty);
  const [errors, setErrors] = useState<Partial<Record<keyof Form, string>>>({});
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const set = (k: keyof Form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const parsed = schema.safeParse(form);
    if (!parsed.success) {
      setErrors(Object.fromEntries(parsed.error.issues.map((i) => [i.path[0], i.message])));
      return;
    }
    setErrors({});
    setSending(true);
    try {
      await api.post('/public/contact', parsed.data);
      setSent(true);
      setForm(empty);
      toast.success("Message sent! We'll get back to you soon.");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSending(false);
    }
  };

  const info = [
    { icon: MapPin, label: 'Address', value: settings.address },
    { icon: Phone, label: 'Phone', value: settings.phone, href: settings.phone ? `tel:${settings.phone}` : undefined },
    { icon: Mail, label: 'Email', value: settings.email, href: settings.email ? `mailto:${settings.email}` : undefined },
  ].filter((x) => x.value);

  return (
    <div>
      <PageHero eyebrow="Get in touch" title="Contact" highlight="Us">
        Questions about memberships, classes or personal training? Send us a message and our team will reply.
      </PageHero>
      <section className="mx-auto grid max-w-7xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-5 lg:px-8">
        <div className="space-y-4 lg:col-span-2">
          {info.map((x, i) => (
            <Reveal key={x.label} delay={i * 90}>
              <div className="card flex items-start gap-4 p-5">
                <div className="rounded-lg bg-brand-soft p-3">
                  <x.icon className="h-5 w-5 text-brand-deep" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold tracking-wider text-muted uppercase">{x.label}</p>
                  {x.href ? (
                    <a href={x.href} className="break-words text-lg font-semibold hover:text-brand-deep">
                      {x.value}
                    </a>
                  ) : (
                    <p className="text-lg font-semibold">{x.value}</p>
                  )}
                </div>
              </div>
            </Reveal>
          ))}
          {settings.openingHours && (
            <Reveal delay={300}>
              <div className="card flex items-start gap-4 p-5">
                <div className="rounded-lg bg-brand-soft p-3">
                  <Clock className="h-5 w-5 text-brand-deep" />
                </div>
                <div>
                  <p className="text-xs font-semibold tracking-wider text-muted uppercase">Opening hours</p>
                  {lines(settings.openingHours).map((l) => (
                    <p key={l} className="font-semibold">
                      {l}
                    </p>
                  ))}
                </div>
              </div>
            </Reveal>
          )}
        </div>

        <Reveal delay={120} className="lg:col-span-3">
          <div className="card p-6 sm:p-8">
            {sent ? (
              <div className="anim-scale-in flex flex-col items-center py-10 text-center">
                <CheckCircle2 className="mb-4 h-14 w-14 text-brand-deep" />
                <h2 className="display mb-2 text-4xl">Message received</h2>
                <p className="mb-6 text-muted">Thanks for reaching out. Our team usually replies within one business day.</p>
                <Button variant="dark" onClick={() => setSent(false)}>
                  Send another message
                </Button>
              </div>
            ) : (
              <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2" noValidate>
                <h2 className="display text-4xl sm:col-span-2">Send a message</h2>
                <Input label="Name *" value={form.name} onChange={set('name')} error={errors.name} autoComplete="name" />
                <Input label="Email *" type="email" value={form.email} onChange={set('email')} error={errors.email} autoComplete="email" />
                <Input label="Phone" value={form.phone} onChange={set('phone')} autoComplete="tel" />
                <Input label="Subject" value={form.subject} onChange={set('subject')} />
                <Textarea label="Message *" rows={5} value={form.message} onChange={set('message')} error={errors.message} className="sm:col-span-2" />
                <Button type="submit" loading={sending} className="sm:col-span-2" size="lg">
                  <Send className="h-4 w-4" /> Send message
                </Button>
              </form>
            )}
          </div>
        </Reveal>
      </section>
    </div>
  );
};

export default Contact;
