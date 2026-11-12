import type { Role } from '@prisma/client';

export const PERMISSIONS = {
  'dashboard.view': ['ADMIN', 'RECEPTIONIST', 'TRAINER'],
  'members.view': ['ADMIN', 'RECEPTIONIST', 'TRAINER'],
  'members.manage': ['ADMIN', 'RECEPTIONIST'],
  'plans.manage': ['ADMIN'],
  'payments.manage': ['ADMIN', 'RECEPTIONIST'],
  'payments.refund': ['ADMIN'],
  'attendance.manage': ['ADMIN', 'RECEPTIONIST'],
  'classes.view': ['ADMIN', 'RECEPTIONIST', 'TRAINER'],
  'classes.manage': ['ADMIN'],
  'trainers.manage': ['ADMIN'],
  'sessions.manage': ['ADMIN', 'RECEPTIONIST', 'TRAINER'],
  'workouts.manage': ['ADMIN', 'TRAINER'],
  'reports.view': ['ADMIN'],
  'content.manage': ['ADMIN'],
  'messages.manage': ['ADMIN', 'RECEPTIONIST'],
  'staff.manage': ['ADMIN'],
  'settings.manage': ['ADMIN'],
  'pos.use': ['ADMIN', 'RECEPTIONIST'],
  'inventory.manage': ['ADMIN'],
  'notifications.broadcast': ['ADMIN'],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export const can = (role: Role, perm: Permission) => (PERMISSIONS[perm] as readonly Role[]).includes(role);

export const permissionsFor = (role: Role) =>
  (Object.keys(PERMISSIONS) as Permission[]).filter((p) => can(role, p));
