import { useEffect, useState, type ReactNode } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import {
  BarChart3, Bell, CalendarDays, Images, ClipboardList, CreditCard, Globe, LayoutDashboard, Mail, Megaphone, Package, QrCode, ShieldCheck, ShoppingCart, Tag, User, UserCheck, Users, UsersRound,
} from 'lucide-react';
import PortalLayout, { RequireAuth, type NavItem } from '../../components/PortalLayout';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../lib/api';
import Overview from './Overview';
import Members from './Members';
import MemberDetail from './MemberDetail';
import Payments from './Payments';
import Plans from './Plans';
import Attendance from './Attendance';
import Classes from './Classes';
import Trainers from './Trainers';
import Sessions from './Sessions';
import POS from './POS';
import Inventory from './Inventory';
import Reports from './Reports';
import Messages from './Messages';
import Content from './Content';
import Staff from './Staff';
import Announcements from './Announcements';
import AuditLog from './AuditLog';
import GalleryAdmin from './Gallery';
import Profile from '../shared/Profile';
import Notifications from '../shared/Notifications';
import NotFound from '../NotFound';

const items: (NavItem & { perm?: string; badgeKey?: 'payments' | 'messages' })[] = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true, perm: 'dashboard.view' },
  { to: '/admin/attendance', label: 'Check-in', icon: QrCode, perm: 'attendance.manage' },
  { to: '/admin/members', label: 'Members', icon: Users, perm: 'members.view' },
  { to: '/admin/payments', label: 'Payments', icon: CreditCard, perm: 'payments.manage', badgeKey: 'payments' },
  { to: '/admin/plans', label: 'Membership Plans', icon: Tag, perm: 'plans.manage' },
  { to: '/admin/classes', label: 'Classes', icon: CalendarDays, perm: 'classes.view' },
  { to: '/admin/sessions', label: 'PT Sessions', icon: UserCheck, perm: 'sessions.manage' },
  { to: '/admin/trainers', label: 'Trainers', icon: UsersRound, perm: 'trainers.manage' },
  { to: '/admin/pos', label: 'Point of Sale', icon: ShoppingCart, perm: 'pos.use' },
  { to: '/admin/inventory', label: 'Inventory', icon: Package, perm: 'inventory.manage' },
  { to: '/admin/reports', label: 'Reports', icon: BarChart3, perm: 'reports.view' },
  { to: '/admin/messages', label: 'Messages', icon: Mail, perm: 'messages.manage', badgeKey: 'messages' },
  { to: '/admin/announcements', label: 'Announcements', icon: Megaphone, perm: 'notifications.broadcast' },
  { to: '/admin/content', label: 'Website Content', icon: Globe, perm: 'content.manage' },
  { to: '/admin/gallery', label: 'Gallery', icon: Images, perm: 'content.manage' },
  { to: '/admin/staff', label: 'Staff & Roles', icon: ShieldCheck, perm: 'staff.manage' },
  { to: '/admin/audit', label: 'Audit Log', icon: ClipboardList, perm: 'settings.manage' },
  { to: '/admin/notifications', label: 'Notifications', icon: Bell },
  { to: '/admin/profile', label: 'My Profile', icon: User },
];

/** Renders the page only if the user has `perm`; otherwise sends them to the dashboard. */
function Guard({ perm, children }: { perm: string; children: ReactNode }) {
  const { can } = useAuth();
  return can(perm) ? <>{children}</> : <Navigate to="/admin" replace />;
}

function AdminPortal() {
  const { can } = useAuth();
  const [badges, setBadges] = useState<{ payments: number; messages: number }>({ payments: 0, messages: 0 });

  useEffect(() => {
    if (!can('payments.manage') && !can('messages.manage')) return;
    const load = async () => {
      try {
        const [p, m] = await Promise.all([
          can('payments.manage') ? api.get<{ pendingCount: number }>('/admin/payments?pageSize=1&status=PENDING') : null,
          can('messages.manage') ? api.get<unknown[]>('/admin/messages?status=NEW') : null,
        ]);
        setBadges({ payments: p?.data.pendingCount ?? 0, messages: m?.data.length ?? 0 });
      } catch {
        /* badges are best-effort */
      }
    };
    void load();
    const t = setInterval(load, 60000);
    window.addEventListener('admin:badges', load);
    return () => {
      clearInterval(t);
      window.removeEventListener('admin:badges', load);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const nav = items.filter((i) => !i.perm || can(i.perm)).map((i) => ({ ...i, badge: i.badgeKey ? badges[i.badgeKey] : undefined }));

  return (
    <PortalLayout nav={nav} base="/admin">
      <Routes>
        <Route index element={<Overview />} />
        <Route path="attendance" element={<Guard perm="attendance.manage"><Attendance /></Guard>} />
        <Route path="members" element={<Guard perm="members.view"><Members /></Guard>} />
        <Route path="members/:id" element={<Guard perm="members.view"><MemberDetail /></Guard>} />
        <Route path="payments" element={<Guard perm="payments.manage"><Payments /></Guard>} />
        <Route path="plans" element={<Guard perm="plans.manage"><Plans /></Guard>} />
        <Route path="classes" element={<Guard perm="classes.view"><Classes /></Guard>} />
        <Route path="sessions" element={<Guard perm="sessions.manage"><Sessions /></Guard>} />
        <Route path="trainers" element={<Guard perm="trainers.manage"><Trainers /></Guard>} />
        <Route path="pos" element={<Guard perm="pos.use"><POS /></Guard>} />
        <Route path="inventory" element={<Guard perm="inventory.manage"><Inventory /></Guard>} />
        <Route path="reports" element={<Guard perm="reports.view"><Reports /></Guard>} />
        <Route path="messages" element={<Guard perm="messages.manage"><Messages /></Guard>} />
        <Route path="announcements" element={<Guard perm="notifications.broadcast"><Announcements /></Guard>} />
        <Route path="content" element={<Guard perm="content.manage"><Content /></Guard>} />
        <Route path="gallery" element={<Guard perm="content.manage"><GalleryAdmin /></Guard>} />
        <Route path="staff" element={<Guard perm="staff.manage"><Staff /></Guard>} />
        <Route path="audit" element={<Guard perm="settings.manage"><AuditLog /></Guard>} />
        <Route path="notifications" element={<Notifications />} />
        <Route path="profile" element={<Profile />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </PortalLayout>
  );
}

const AdminDashboard = () => (
  <RequireAuth roles={['ADMIN', 'RECEPTIONIST', 'TRAINER']}>
    <AdminPortal />
  </RequireAuth>
);

export default AdminDashboard;
