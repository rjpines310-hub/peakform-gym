import { Route, Routes } from 'react-router-dom';
import { Bell, CalendarDays, CreditCard, Dumbbell, Home, LineChart, QrCode, User, UserCheck } from 'lucide-react';
import PortalLayout, { RequireAuth, type NavItem } from '../../components/PortalLayout';
import { Goals, ProgressTracker, WorkoutPlans } from '../../components/fitness';
import { PageHeader } from '../../components/ui';
import Overview from './Overview';
import MembershipPage from './MembershipPage';
import ClassesPage from './ClassesPage';
import TrainingPage from './TrainingPage';
import CheckIn from './CheckIn';
import Profile from '../shared/Profile';
import Notifications from '../shared/Notifications';
import NotFound from '../NotFound';

const nav: NavItem[] = [
  { to: '/member', label: 'Overview', icon: Home, end: true },
  { to: '/member/membership', label: 'Membership & Payments', icon: CreditCard },
  { to: '/member/classes', label: 'Book Classes', icon: CalendarDays },
  { to: '/member/training', label: 'Personal Training', icon: UserCheck },
  { to: '/member/workouts', label: 'Workout Plans', icon: Dumbbell },
  { to: '/member/progress', label: 'Progress & Goals', icon: LineChart },
  { to: '/member/check-in', label: 'QR Check-in', icon: QrCode },
  { to: '/member/notifications', label: 'Notifications', icon: Bell },
  { to: '/member/profile', label: 'Profile', icon: User },
];

const MemberDashboard = () => {
  return (
    <RequireAuth roles={['MEMBER']}>
      <PortalLayout nav={nav} base="/member">
        <Routes>
          <Route index element={<Overview />} />
          <Route path="membership" element={<MembershipPage />} />
          <Route path="classes" element={<ClassesPage />} />
          <Route path="training" element={<TrainingPage />} />
          <Route
            path="workouts"
            element={
              <>
                <PageHeader title="Workout Plans" subtitle="Your routines and the plans your coach builds for you." />
                <WorkoutPlans base="/member" />
              </>
            }
          />
          <Route
            path="progress"
            element={
              <>
                <PageHeader title="Progress & Goals" subtitle="Measure, chart and celebrate your gains." />
                <div className="grid gap-8 xl:grid-cols-3">
                  <div className="xl:col-span-2">
                    <ProgressTracker base="/member" />
                  </div>
                  <Goals base="/member" />
                </div>
              </>
            }
          />
          <Route path="check-in" element={<CheckIn />} />
          <Route path="notifications" element={<Notifications />} />
          <Route path="profile" element={<Profile />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </PortalLayout>
    </RequireAuth>
  );
};

export default MemberDashboard;
