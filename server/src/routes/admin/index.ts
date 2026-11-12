import { Router } from 'express';
import { z } from 'zod';
import { addDays, format, startOfDay, startOfMonth, subDays, subMonths, eachMonthOfInterval, eachDayOfInterval } from 'date-fns';
import prisma from '../../config/database';
import { h, parse, notFound, badRequest, pageParams, str, forbidden, day } from '../../lib/http';
import { authenticate, requirePermission } from '../../middleware/auth';
import { audit, getSettings } from '../../lib/domain';
import { trainerInclude, classWithCounts } from '../public';
import membersRouter from './members';
import operationsRouter from './operations';
import posRouter from './pos';
import { adminGalleryRouter } from '../gallery';

const router = Router();
router.use(authenticate, (req, _res, next) => (req.user!.role === 'MEMBER' ? next(forbidden('Staff only')) : next()));

router.get(
  '/dashboard',
  requirePermission('dashboard.view'),
  h(async (req, res) => {
    const now = new Date();
    const today = startOfDay(now);
    if (req.user!.role === 'TRAINER') {
      const trainerId = req.user!.trainerId ?? '-';
      const [classes, sessions, clients] = await Promise.all([
        prisma.class.findMany({ where: { trainerId, isActive: true, schedule: { gte: today, lt: addDays(today, 7) } }, orderBy: { schedule: 'asc' } }),
        prisma.trainingSession.findMany({
          where: { trainerId, status: 'SCHEDULED', schedule: { gte: today } },
          include: { memberProfile: { include: { user: { select: { firstName: true, lastName: true, avatar: true } } } } },
          orderBy: { schedule: 'asc' },
          take: 10,
        }),
        prisma.trainingSession.findMany({ where: { trainerId }, distinct: ['memberProfileId'], select: { memberProfileId: true } }),
      ]);
      return res.json({ role: 'TRAINER', classes: await classWithCounts(classes), sessions, clients: clients.length });
    }
    const monthStart = startOfMonth(now);
    const sixMonthsAgo = startOfMonth(subMonths(now, 5));
    const [activeMembers, totalMembers, newMembers, checkInsToday, inside, pendingPayments, monthPayments, monthPos, classesToday, lowStock, newMessages, payments6, pos6, attendance14, recentCheckIns, expiringSoon] =
      await Promise.all([
        prisma.membership.findMany({ where: { status: 'ACTIVE', startDate: { lte: now }, endDate: { gte: now } }, distinct: ['memberProfileId'], select: { id: true } }),
        prisma.user.count({ where: { role: 'MEMBER' } }),
        prisma.user.count({ where: { role: 'MEMBER', createdAt: { gte: monthStart } } }),
        prisma.attendance.count({ where: { checkInTime: { gte: today } } }),
        prisma.attendance.count({ where: { checkInTime: { gte: today }, checkOutTime: null } }),
        prisma.payment.count({ where: { status: 'PENDING' } }),
        prisma.payment.aggregate({ where: { status: 'PAID', paidAt: { gte: monthStart } }, _sum: { amount: true } }),
        prisma.pOSTransaction.aggregate({ where: { status: 'PAID', createdAt: { gte: monthStart } }, _sum: { totalAmount: true } }),
        prisma.class.findMany({ where: { isActive: true, schedule: { gte: today, lt: addDays(today, 1) } }, include: { trainer: { include: trainerInclude } }, orderBy: { schedule: 'asc' } }),
        prisma.$queryRaw<{ id: string; name: string; stock: number; lowStockThreshold: number }[]>`SELECT id, name, stock, lowStockThreshold FROM Product WHERE isActive = true AND stock <= lowStockThreshold ORDER BY stock ASC LIMIT 5`,
        prisma.contactMessage.count({ where: { status: 'NEW' } }),
        prisma.payment.findMany({ where: { status: 'PAID', paidAt: { gte: sixMonthsAgo } }, select: { amount: true, paidAt: true } }),
        prisma.pOSTransaction.findMany({ where: { status: 'PAID', createdAt: { gte: sixMonthsAgo } }, select: { totalAmount: true, createdAt: true } }),
        prisma.attendance.findMany({ where: { checkInTime: { gte: subDays(today, 13) } }, select: { checkInTime: true } }),
        prisma.attendance.findMany({ take: 6, orderBy: { checkInTime: 'desc' }, include: { memberProfile: { include: { user: { select: { firstName: true, lastName: true, avatar: true } } } } } }),
        prisma.membership.count({ where: { status: 'ACTIVE', endDate: { gte: now, lte: addDays(now, 7) } } }),
      ]);
    const revenue = eachMonthOfInterval({ start: sixMonthsAgo, end: now }).map((m) => {
      const key = format(m, 'yyyy-MM');
      return {
        month: format(m, 'MMM'),
        memberships: payments6.filter((p) => p.paidAt && format(p.paidAt, 'yyyy-MM') === key).reduce((s, p) => s + Number(p.amount), 0),
        pos: pos6.filter((p) => format(p.createdAt, 'yyyy-MM') === key).reduce((s, p) => s + Number(p.totalAmount), 0),
      };
    });
    const attendance = eachDayOfInterval({ start: subDays(today, 13), end: today }).map((d) => ({
      day: format(d, 'MMM d'),
      visits: attendance14.filter((a) => format(a.checkInTime, 'yyyy-MM-dd') === format(d, 'yyyy-MM-dd')).length,
    }));
    res.json({
      role: req.user!.role,
      stats: {
        activeMembers: activeMembers.length,
        totalMembers,
        newMembers,
        checkInsToday,
        inside,
        pendingPayments,
        expiringSoon,
        newMessages,
        revenueMonth: Number(monthPayments._sum.amount ?? 0) + Number(monthPos._sum.totalAmount ?? 0),
      },
      revenue,
      attendance,
      classesToday: await classWithCounts(classesToday),
      lowStock,
      recentCheckIns,
    });
  }),
);

router.get(
  '/reports',
  requirePermission('reports.view'),
  h(async (req, res) => {
    const to = addDays(startOfDay(req.query.to ? day(req.query.to) : new Date()), 1);
    const from = req.query.from ? startOfDay(day(req.query.from)) : startOfMonth(subMonths(new Date(), 5));
    if (from >= to) throw badRequest('The start date must be before the end date');
    const [payments, sales, newMembers, visits, bookings, sessions] = await Promise.all([
      prisma.payment.findMany({ where: { status: 'PAID', paidAt: { gte: from, lt: to } }, include: { membership: { include: { membershipPlan: true } } } }),
      prisma.pOSTransaction.findMany({ where: { status: 'PAID', createdAt: { gte: from, lt: to } }, include: { items: { include: { product: true } } } }),
      prisma.user.findMany({ where: { role: 'MEMBER', createdAt: { gte: from, lt: to } }, select: { createdAt: true } }),
      prisma.attendance.findMany({ where: { checkInTime: { gte: from, lt: to } }, select: { checkInTime: true } }),
      prisma.classBooking.groupBy({ by: ['status'], where: { class: { schedule: { gte: from, lt: to } } }, _count: true }),
      prisma.trainingSession.groupBy({ by: ['status'], where: { schedule: { gte: from, lt: to } }, _count: true }),
    ]);
    const months = eachMonthOfInterval({ start: from, end: subDays(to, 1) });
    const byMonth = months.map((m) => {
      const key = format(m, 'yyyy-MM');
      return {
        month: format(m, 'MMM yyyy'),
        memberships: payments.filter((p) => p.paidAt && format(p.paidAt, 'yyyy-MM') === key).reduce((s, p) => s + Number(p.amount), 0),
        pos: sales.filter((s) => format(s.createdAt, 'yyyy-MM') === key).reduce((s, x) => s + Number(x.totalAmount), 0),
        newMembers: newMembers.filter((u) => format(u.createdAt, 'yyyy-MM') === key).length,
        visits: visits.filter((v) => format(v.checkInTime, 'yyyy-MM') === key).length,
      };
    });
    const sumBy = <T>(rows: T[], key: (r: T) => string, val: (r: T) => number) => {
      const m = new Map<string, number>();
      rows.forEach((r) => m.set(key(r), (m.get(key(r)) ?? 0) + val(r)));
      return [...m].map(([name, value]) => ({ name, value: Math.round(value * 100) / 100 })).sort((a, b) => b.value - a.value);
    };
    const productLines = sales.flatMap((s) => s.items);
    res.json({
      range: { from, to: subDays(to, 1) },
      totals: {
        membershipRevenue: payments.reduce((s, p) => s + Number(p.amount), 0),
        posRevenue: sales.reduce((s, x) => s + Number(x.totalAmount), 0),
        newMembers: newMembers.length,
        visits: visits.length,
        transactions: sales.length,
      },
      byMonth,
      byMethod: sumBy([...payments.map((p) => ({ m: p.method, v: Number(p.amount) })), ...sales.map((s) => ({ m: s.method, v: Number(s.totalAmount) }))], (r) => r.m.replace('_', ' '), (r) => r.v),
      byPlan: sumBy(payments, (p) => p.membership.membershipPlan.name, (p) => Number(p.amount)),
      topProducts: sumBy(productLines, (i) => i.product.name, (i) => Number(i.price) * i.quantity).slice(0, 8),
      visitsByHour: Array.from({ length: 24 }, (_, hr) => ({ hour: format(new Date(2000, 0, 1, hr), 'ha'), visits: visits.filter((v) => v.checkInTime.getHours() === hr).length })).filter(
        (x, i) => i >= 5 && i <= 23,
      ),
      visitsByWeekday: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d, i) => ({ day: d, visits: visits.filter((v) => v.checkInTime.getDay() === i).length })),
      bookings: bookings.map((b) => ({ name: b.status, value: b._count })),
      sessions: sessions.map((s) => ({ name: s.status, value: s._count })),
    });
  }),
);

// ---------- website content & settings ----------

const settingsSchema = z.object({
  gymName: z.string().trim().min(1, 'Gym name is required').max(80),
  tagline: z.string().trim().max(150).optional().nullable(),
  address: z.string().trim().max(300).optional().nullable(),
  phone: z.string().trim().max(40).optional().nullable(),
  email: z.string().trim().email('Enter a valid email').optional().nullable().or(z.literal('').transform(() => null)),
  openingHours: z.string().trim().max(500).optional().nullable(),
  about: z.string().trim().max(5000).optional().nullable(),
  heroTitle: z.string().trim().max(60).optional().nullable(),
  heroHighlight: z.string().trim().max(40).optional().nullable(),
  heroSubtitle: z.string().trim().max(300).optional().nullable(),
  facebookUrl: z.string().trim().url('Enter a full URL (https://…)').optional().nullable().or(z.literal('').transform(() => null)),
  instagramUrl: z.string().trim().url('Enter a full URL (https://…)').optional().nullable().or(z.literal('').transform(() => null)),
});

router.get(
  '/settings',
  requirePermission('dashboard.view'),
  h(async (_req, res) => {
    res.json(await getSettings());
  }),
);

router.put(
  '/settings',
  requirePermission('content.manage'),
  h(async (req, res) => {
    const s = await getSettings();
    const updated = await prisma.gymSettings.update({ where: { id: s.id }, data: parse(settingsSchema, req.body) });
    await audit(req.user!.id, 'settings.update', undefined, req.ip);
    res.json(updated);
  }),
);

// ---------- contact messages ----------

router.get(
  '/messages',
  requirePermission('messages.manage'),
  h(async (req, res) => {
    const status = str(req.query.status);
    res.json(await prisma.contactMessage.findMany({ where: status ? { status: status as 'NEW' } : { status: { not: 'ARCHIVED' } }, orderBy: { createdAt: 'desc' }, take: 200 }));
  }),
);

router.patch(
  '/messages/:id',
  requirePermission('messages.manage'),
  h(async (req, res) => {
    const { status } = parse(z.object({ status: z.enum(['NEW', 'READ', 'ARCHIVED']) }), req.body);
    res.json(await prisma.contactMessage.update({ where: { id: req.params.id }, data: { status } }));
  }),
);

router.delete(
  '/messages/:id',
  requirePermission('messages.manage'),
  h(async (req, res) => {
    await prisma.contactMessage.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  }),
);

// ---------- broadcast notifications ----------

router.post(
  '/notifications/broadcast',
  requirePermission('notifications.broadcast'),
  h(async (req, res) => {
    const { title, message, audience } = parse(
      z.object({
        title: z.string().trim().min(1, 'Title is required').max(100),
        message: z.string().trim().min(1, 'Message is required').max(1000),
        audience: z.enum(['ALL', 'MEMBERS', 'ACTIVE_MEMBERS', 'STAFF']),
      }),
      req.body,
    );
    const now = new Date();
    const users = await prisma.user.findMany({
      where: {
        status: 'ACTIVE',
        ...(audience === 'MEMBERS' ? { role: 'MEMBER' } : {}),
        ...(audience === 'STAFF' ? { role: { not: 'MEMBER' } } : {}),
        ...(audience === 'ACTIVE_MEMBERS' ? { role: 'MEMBER', memberProfile: { memberships: { some: { status: 'ACTIVE', startDate: { lte: now }, endDate: { gte: now } } } } } : {}),
      },
      select: { id: true },
    });
    await prisma.notification.createMany({ data: users.map((u) => ({ userId: u.id, title, message, type: 'ANNOUNCEMENT' })) });
    await audit(req.user!.id, 'notification.broadcast', { title, audience, recipients: users.length }, req.ip);
    res.json({ sent: users.length });
  }),
);

router.get(
  '/notifications/sent',
  requirePermission('notifications.broadcast'),
  h(async (_req, res) => {
    const logs = await prisma.auditLog.findMany({ where: { action: 'notification.broadcast' }, include: { user: { select: { firstName: true, lastName: true } } }, orderBy: { createdAt: 'desc' }, take: 20 });
    res.json(logs);
  }),
);

// ---------- audit log ----------

router.get(
  '/audit-logs',
  requirePermission('settings.manage'),
  h(async (req, res) => {
    const { skip, take, page, pageSize } = pageParams(req.query, 30);
    const action = str(req.query.action);
    const where = action ? { action: { contains: action } } : {};
    const [total, items] = await Promise.all([
      prisma.auditLog.count({ where }),
      prisma.auditLog.findMany({ where, include: { user: { select: { firstName: true, lastName: true, email: true, role: true } } }, orderBy: { createdAt: 'desc' }, skip, take }),
    ]);
    res.json({ total, page, pageSize, items });
  }),
);

router.use(membersRouter);
router.use(operationsRouter);
router.use(posRouter);
router.use(adminGalleryRouter);

router.use(() => {
  throw notFound('Endpoint not found');
});

export default router;
