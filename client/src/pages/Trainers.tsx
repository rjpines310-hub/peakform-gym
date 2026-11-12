import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, Users } from 'lucide-react';
import { PageHero } from '../components/PageHero';
import { Reveal } from '../components/motion';
import { ClassRow, TrainerCard } from '../components/cards';
import { Avatar, Badge, Button, EmptyState, ErrorState, Modal, PageLoader, SkeletonRows } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useApi } from '../lib/useApi';
import { date } from '../lib/format';
import type { Trainer } from '../lib/types';

function TrainerDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const { user } = useAuth();
  const { data, loading, error } = useApi<Trainer>(`/public/trainers/${id}`);
  const bookHref = user?.role === 'MEMBER' ? `/member/training?trainer=${id}` : `/login?next=${encodeURIComponent(`/member/training?trainer=${id}`)}`;
  return (
    <Modal open onClose={onClose} title={data ? `${data.user.firstName} ${data.user.lastName}` : 'Trainer'} size="max-w-2xl">
      {loading && <PageLoader />}
      {error && <ErrorState message={error} />}
      {data && (
        <div className="space-y-5">
          <div className="flex items-center gap-4">
            <Avatar user={data.user} size="h-20 w-20 text-2xl" />
            <div>
              <p className="font-semibold text-brand-deep">{data.position || 'Trainer'}</p>
              {!!data.experience && (
                <p className="flex items-center gap-1 text-sm text-muted">
                  <Award className="h-4 w-4" /> {data.experience}+ years experience
                </p>
              )}
              {data.certifications && <p className="text-sm text-muted">{data.certifications}</p>}
            </div>
          </div>
          {data.specialties && (
            <div className="flex flex-wrap gap-1.5">
              {data.specialties.split(',').map((s) => (
                <Badge key={s} tone="amber">
                  {s.trim()}
                </Badge>
              ))}
            </div>
          )}
          {data.bio && <p className="whitespace-pre-line text-fg/80">{data.bio}</p>}
          <div>
            <h3 className="mb-3 text-xl font-bold uppercase italic">Upcoming classes</h3>
            {data.classes?.length ? (
              <div className="space-y-2">
                {data.classes.slice(0, 5).map((c) => (
                  <ClassRow key={c.id} c={c} action={<span className="text-sm text-muted">{date(c.schedule)}</span>} />
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted">No group classes in the next two weeks.</p>
            )}
          </div>
          <Link to={bookHref} className="btn btn-primary w-full">
            Book a personal training session
          </Link>
        </div>
      )}
    </Modal>
  );
}

const Trainers = () => {
  const { data, loading, error, reload } = useApi<Trainer[]>('/public/trainers');
  const [selected, setSelected] = useState<string | null>(null);
  return (
    <div>
      <PageHero eyebrow="Coaching team" title="Meet Our" highlight="Trainers">
        Certified coaches for strength, conditioning, combat sports and mobility. Book a 1-on-1 session from your member dashboard.
      </PageHero>
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        {loading && <SkeletonRows rows={3} />}
        {error && <ErrorState message={error} onRetry={reload} />}
        {data && !data.length && (
          <EmptyState icon={Users} title="Coaches coming soon">
            Our coaching team profiles will be published shortly.
          </EmptyState>
        )}
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {(data ?? []).map((t, i) => (
            <Reveal key={t.id} delay={(i % 3) * 110}>
              <TrainerCard
                t={t}
                action={
                  <Button variant="dark" className="w-full" onClick={() => setSelected(t.id)}>
                    View profile & schedule
                  </Button>
                }
              />
            </Reveal>
          ))}
        </div>
      </section>
      {selected && <TrainerDetail id={selected} onClose={() => setSelected(null)} />}
    </div>
  );
};

export default Trainers;
