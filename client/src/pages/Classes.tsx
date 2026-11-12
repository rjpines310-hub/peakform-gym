import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays } from 'lucide-react';
import { PageHero } from '../components/PageHero';
import { Reveal } from '../components/motion';
import { ClassRow, groupByDay } from '../components/cards';
import { EmptyState, ErrorState, SkeletonRows } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useApi } from '../lib/useApi';
import { weekday } from '../lib/format';
import type { GymClass } from '../lib/types';

const Classes = () => {
  const { user } = useAuth();
  const { data, loading, error, reload } = useApi<GymClass[]>('/public/classes');
  const [type, setType] = useState('All');
  const types = useMemo(() => ['All', ...new Set((data ?? []).map((c) => c.type).filter(Boolean) as string[])], [data]);
  const filtered = (data ?? []).filter((c) => type === 'All' || c.type === type);
  const bookHref = user?.role === 'MEMBER' ? '/member/classes' : `/login?next=${encodeURIComponent('/member/classes')}`;

  return (
    <div>
      <PageHero eyebrow="Schedule" title="Our" highlight="Classes">
        Live availability for the next two weeks. Members can book or join the waitlist in one tap.
      </PageHero>
      <section className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
        {types.length > 2 && (
          <div className="mb-8 flex flex-wrap gap-2" role="group" aria-label="Filter by class type">
            {types.map((t) => (
              <button key={t} onClick={() => setType(t)} aria-pressed={type === t} className={`btn btn-sm ${type === t ? 'btn-primary' : 'btn-dark'}`}>
                {t}
              </button>
            ))}
          </div>
        )}
        {loading && <SkeletonRows rows={6} />}
        {error && <ErrorState message={error} onRetry={reload} />}
        {!loading && !error && !filtered.length && (
          <EmptyState icon={CalendarDays} title="No classes scheduled">
            New classes are added every week. Check back soon.
          </EmptyState>
        )}
        <div className="space-y-10">
          {groupByDay(filtered).map(([day, list]) => (
            <div key={day}>
              <Reveal>
                <h2 className="mb-4 flex items-center gap-3 text-2xl font-extrabold uppercase italic">
                  <span className="h-6 w-1.5 bg-brand" /> {weekday(list[0].schedule)}
                </h2>
              </Reveal>
              <div className="space-y-3">
                {list.map((c, i) => (
                  <Reveal key={c.id} delay={Math.min(i, 5) * 70}>
                    <ClassRow
                      c={c}
                      action={
                        <Link to={bookHref} className={`btn btn-sm ${c.bookedCount >= c.capacity ? 'btn-dark' : 'btn-primary'}`}>
                          {c.bookedCount >= c.capacity ? 'Join waitlist' : 'Book'}
                        </Link>
                      }
                    />
                  </Reveal>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};

export default Classes;
