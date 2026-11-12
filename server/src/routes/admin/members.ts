import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { addDays } from 'date-fns';
import type { Prisma } from '@prisma/client';
import prisma from '../../config/database';
import { h, parse, notFound, conflict, badRequest, pageParams, str, forbidden, day } from '../../lib/http';
import { requirePermission } from '../../middleware/auth';
import { activatePayment, audit, currentMembership, nextStartDate, notify } from '../../lib/domain';
import { passwordSchema } from '../auth';
import { guardDemoAccount } from '../../lib/demo';
import { fitnessRouter } from '../fitness';
import { trainerInclude } from '../public';

const router = Router();

const memberUserSelect = { id: true, email: true, firstName: true, lastName: true, phone: true, status: true, avatar: true, createdAt: true } as const;

// ---------- members ----------

router.get(
  '/members',
  requirePermission('members.view'),
  h(async (req, res) => {
    const { skip, take, page, pageSize } = pageParams(req.query);
    const search = str(req.query.search);
    const status = str(req.query.status);
    const membership = str(req.query.membership);
    const now = new Date();
    const activeFilter = { some: { status: 'ACTIVE' as const, startDate: { lte: now }, endDate: { gte: now } } };
    const where: Prisma.MemberProfileWhereInput = {
      user: {
        role: 'MEMBER',
        ...(status ? { status: status as 'ACTIVE' } : {}),
        ...(search
          ? { OR: [{ firstName: { contains: search } }, { lastName: { contains: search } }, { email: { contains: search } }, { phone: { contains: search } }] }
          : {}),
      },
      ...(membership === 'active' ? { memberships: activeFilter } : membership === 'none' ? { NOT: { memberships: activeFilter } } : {}),
    };
    // Trainers only see members they coach.
    if (req.user!.role === 'TRAINER') {
      where.trainingSessions = { some: { trainerId: req.user!.trainerId ?? '-' } };
    }
    const [total, rows] = await Promise.all([
      prisma.memberProfile.count({ where }),
      prisma.memberProfile.findMany({
        where,
        include: {
          user: { select: memberUserSelect },
          memberships: { where: { status: { in: ['ACTIVE', 'PENDING'] } }, include: { membershipPlan: true }, orderBy: { endDate: 'desc' } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
    ]);
    res.json({ total, page, pageSize, items: rows });
  }),
);

const memberSchema = z.object({
  firstName: z.string().trim().min(1, 'First name is required').max(60),
  lastName: z.string().trim().min(1, 'Last name is required').max(60),
  email: z.string().trim().toLowerCase().email('Enter a valid email'),
  phone: z.string().trim().max(30).optional().nullable(),
  dateOfBirth: z.preprocess((v) => (v === '' ? null : v), z.coerce.date().optional().nullable()),
  gender: z.string().trim().max(30).optional().nullable(),
  address: z.string().trim().max(500).optional().nullable(),
  emergencyContact: z.string().trim().max(100).optional().nullable(),
  emergencyPhone: z.string().trim().max(30).optional().nullable(),
});

router.post(
  '/members',
  requirePermission('members.manage'),
  h(async (req, res) => {
    const body = parse(
      memberSchema.extend({
        password: passwordSchema,
        planId: z.string().uuid().optional().or(z.literal('').transform(() => undefined)),
        method: z.enum(['CASH', 'GCASH', 'MAYA', 'BANK_TRANSFER', 'ONLINE']).default('CASH'),
        reference: z.string().trim().max(100).optional(),
      }),
      req.body,
    );
    const { firstName, lastName, email, phone, password, planId, method, reference, ...profile } = body;
    if (await prisma.user.findUnique({ where: { email } })) throw conflict('An account with this email already exists');
    const plan = planId ? await prisma.membershipPlan.findFirst({ where: { id: planId, isActive: true } }) : null;
    if (planId && !plan) throw notFound('Plan not found');
    const user = await prisma.$transaction(async (tx) => {
      const u = await tx.user.create({
        data: {
          firstName,
          lastName,
          email,
          phone: phone || null,
          password: await bcrypt.hash(password, 10),
          role: 'MEMBER',
          memberProfile: { create: { ...profile, dateOfBirth: profile.dateOfBirth ?? null } },
        },
        include: { memberProfile: true },
      });
      if (plan) {
        const start = new Date();
        await tx.membership.create({
          data: {
            memberProfileId: u.memberProfile!.id,
            membershipPlanId: plan.id,
            startDate: start,
            endDate: addDays(start, plan.duration),
            status: 'ACTIVE',
            payments: { create: { amount: plan.price, method, status: 'PAID', paidAt: start, transactionId: reference || null, notes: 'Front desk sign-up' } },
          },
        });
      }
      return u;
    });
    await notify(user.id, 'Welcome to PEAKFORM!', 'Your member account was created at the front desk. You can log in with the email and password you provided.', 'WELCOME');
    await audit(req.user!.id, 'member.create', { memberId: user.id, email }, req.ip);
    res.status(201).json({ id: user.memberProfile!.id });
  }),
);

const findMember = async (id: string) => {
  const m = await prisma.memberProfile.findUnique({ where: { id }, include: { user: { select: memberUserSelect } } });
  if (!m) throw notFound('Member not found');
  return m;
};

router.get(
  '/members/:id',
  requirePermission('members.view'),
  h(async (req, res) => {
    const m = await findMember(req.params.id);
    if (req.user!.role === 'TRAINER') {
      const coached = await prisma.trainingSession.count({ where: { memberProfileId: m.id, trainerId: req.user!.trainerId ?? '-' } });
      if (!coached) throw forbidden('You can only view members you coach');
    }
    const [memberships, payments, bookings, attendance, sessions, current] = await Promise.all([
      prisma.membership.findMany({ where: { memberProfileId: m.id }, include: { membershipPlan: true }, orderBy: { createdAt: 'desc' } }),
      prisma.payment.findMany({ where: { membership: { memberProfileId: m.id } }, include: { membership: { include: { membershipPlan: true } } }, orderBy: { createdAt: 'desc' } }),
      prisma.classBooking.findMany({ where: { memberProfileId: m.id }, include: { class: true }, orderBy: { bookedAt: 'desc' }, take: 30 }),
      prisma.attendance.findMany({ where: { memberProfileId: m.id }, orderBy: { checkInTime: 'desc' }, take: 30 }),
      prisma.trainingSession.findMany({ where: { memberProfileId: m.id }, include: { trainer: { include: trainerInclude } }, orderBy: { schedule: 'desc' }, take: 30 }),
      currentMembership(m.id),
    ]);
    res.json({ ...m, memberships, payments, bookings, attendance, sessions, currentMembership: current });
  }),
);

router.put(
  '/members/:id',
  requirePermission('members.manage'),
  h(async (req, res) => {
    const m = await findMember(req.params.id);
    const { firstName, lastName, email, phone, ...profile } = parse(memberSchema, req.body);
    const clash = await prisma.user.findFirst({ where: { email, id: { not: m.userId } } });
    if (clash) throw conflict('Another account already uses this email');
    await guardDemoAccount(m.userId, email);
    await prisma.user.update({
      where: { id: m.userId },
      data: { firstName, lastName, email, phone: phone || null, memberProfile: { update: { ...profile, dateOfBirth: profile.dateOfBirth ?? null } } },
    });
    await audit(req.user!.id, 'member.update', { memberId: m.id }, req.ip);
    res.json({ ok: true });
  }),
);

router.patch(
  '/members/:id/status',
  requirePermission('members.manage'),
  h(async (req, res) => {
    const m = await findMember(req.params.id);
    const { status } = parse(z.object({ status: z.enum(['ACTIVE', 'SUSPENDED', 'INACTIVE']) }), req.body);
    await guardDemoAccount(m.userId);
    await prisma.user.update({ where: { id: m.userId }, data: { status } });
    await audit(req.user!.id, 'member.status', { memberId: m.id, status }, req.ip);
    res.json({ ok: true });
  }),
);

router.post(
  '/members/:id/reset-password',
  requirePermission('members.manage'),
  h(async (req, res) => {
    const m = await findMember(req.params.id);
    const { password } = parse(z.object({ password: passwordSchema }), req.body);
    await guardDemoAccount(m.userId);
    await prisma.user.update({ where: { id: m.userId }, data: { password: await bcrypt.hash(password, 10) } });
    await audit(req.user!.id, 'member.reset_password', { memberId: m.id }, req.ip);
    res.json({ ok: true });
  }),
);

// Front desk sells or renews a plan for a member; paid immediately unless marked pending.
router.post(
  '/members/:id/memberships',
  requirePermission('payments.manage'),
  h(async (req, res) => {
    const m = await findMember(req.params.id);
    const { planId, method, reference, notes } = parse(
      z.object({
        planId: z.string().uuid('Choose a plan'),
        method: z.enum(['CASH', 'GCASH', 'MAYA', 'BANK_TRANSFER', 'ONLINE']),
        reference: z.string().trim().max(100).optional().or(z.literal('').transform(() => undefined)),
        notes: z.string().trim().max(500).optional(),
      }),
      req.body,
    );
    const plan = await prisma.membershipPlan.findFirst({ where: { id: planId, isActive: true } });
    if (!plan) throw notFound('Plan not found');
    if (reference && (await prisma.payment.findUnique({ where: { transactionId: reference } }))) throw conflict('This reference number has already been used');
    const result = await prisma.$transaction(async (tx) => {
      const start = await nextStartDate(m.id, tx);
      const membership = await tx.membership.create({
        data: { memberProfileId: m.id, membershipPlanId: plan.id, status: 'PENDING', startDate: start, endDate: start },
      });
      const payment = await tx.payment.create({
        data: { membershipId: membership.id, amount: plan.price, method, transactionId: reference ?? null, notes: notes || 'Recorded at front desk' },
      });
      return activatePayment(payment.id, tx);
    });
    await audit(req.user!.id, 'membership.sell', { memberId: m.id, plan: plan.name, method }, req.ip);
    res.status(201).json(result);
  }),
);

router.patch(
  '/memberships/:id',
  requirePermission('payments.manage'),
  h(async (req, res) => {
    const { status } = parse(z.object({ status: z.enum(['ACTIVE', 'SUSPENDED', 'CANCELLED']) }), req.body);
    const m = await prisma.membership.findUnique({ where: { id: req.params.id }, include: { memberProfile: true, membershipPlan: true } });
    if (!m) throw notFound('Membership not found');
    if (m.status === 'PENDING' || m.status === 'EXPIRED') throw badRequest(`A ${m.status.toLowerCase()} membership cannot be changed this way`);
    if (status === 'ACTIVE' && m.endDate < new Date()) throw badRequest('This membership has already ended');
    await prisma.membership.update({ where: { id: m.id }, data: { status } });
    await notify(m.memberProfile.userId, 'Membership updated', `Your ${m.membershipPlan.name} membership is now ${status.toLowerCase()}.`, 'MEMBERSHIP');
    await audit(req.user!.id, 'membership.status', { membershipId: m.id, status }, req.ip);
    res.json({ ok: true });
  }),
);

// ---------- plans ----------

const planSchema = z.object({
  name: z.string().trim().min(1, 'Plan name is required').max(80),
  description: z.string().trim().max(1000).optional().nullable(),
  price: z.coerce.number().min(0, 'Price cannot be negative').max(1_000_000),
  duration: z.coerce.number().int().min(1, 'Duration must be at least 1 day').max(3650),
  type: z.enum(['MONTHLY', 'QUARTERLY', 'ANNUAL', 'DAY_PASS']),
  benefits: z.string().trim().max(2000).optional().nullable(),
  restrictions: z.string().trim().max(2000).optional().nullable(),
  isActive: z.boolean().default(true),
});

router.get(
  '/plans',
  requirePermission('members.view'),
  h(async (_req, res) => {
    const plans = await prisma.membershipPlan.findMany({ orderBy: [{ isActive: 'desc' }, { price: 'asc' }], include: { _count: { select: { memberships: true } } } });
    res.json(plans);
  }),
);

router.post(
  '/plans',
  requirePermission('plans.manage'),
  h(async (req, res) => {
    const plan = await prisma.membershipPlan.create({ data: parse(planSchema, req.body) });
    await audit(req.user!.id, 'plan.create', { planId: plan.id, name: plan.name }, req.ip);
    res.status(201).json(plan);
  }),
);

router.put(
  '/plans/:id',
  requirePermission('plans.manage'),
  h(async (req, res) => {
    const plan = await prisma.membershipPlan.update({ where: { id: req.params.id }, data: parse(planSchema, req.body) });
    await audit(req.user!.id, 'plan.update', { planId: plan.id }, req.ip);
    res.json(plan);
  }),
);

router.delete(
  '/plans/:id',
  requirePermission('plans.manage'),
  h(async (req, res) => {
    const used = await prisma.membership.count({ where: { membershipPlanId: req.params.id } });
    if (used) {
      await prisma.membershipPlan.update({ where: { id: req.params.id }, data: { isActive: false } });
      await audit(req.user!.id, 'plan.archive', { planId: req.params.id }, req.ip);
      return res.json({ archived: true, message: 'Plan has existing memberships, so it was hidden instead of deleted.' });
    }
    await prisma.membershipPlan.delete({ where: { id: req.params.id } });
    await audit(req.user!.id, 'plan.delete', { planId: req.params.id }, req.ip);
    res.json({ deleted: true });
  }),
);

// ---------- payments ----------

router.get(
  '/payments',
  requirePermission('payments.manage'),
  h(async (req, res) => {
    const { skip, take, page, pageSize } = pageParams(req.query);
    const search = str(req.query.search);
    const where: Prisma.PaymentWhereInput = {
      ...(str(req.query.status) ? { status: str(req.query.status) as 'PAID' } : {}),
      ...(str(req.query.method) ? { method: str(req.query.method) as 'CASH' } : {}),
      ...(req.query.from || req.query.to
        ? { createdAt: { ...(req.query.from ? { gte: day(req.query.from) } : {}), ...(req.query.to ? { lt: addDays(day(req.query.to), 1) } : {}) } }
        : {}),
      ...(search
        ? {
            OR: [
              { transactionId: { contains: search } },
              { membership: { memberProfile: { user: { OR: [{ firstName: { contains: search } }, { lastName: { contains: search } }, { email: { contains: search } }] } } } },
            ],
          }
        : {}),
    };
    const [total, items, pendingCount] = await Promise.all([
      prisma.payment.count({ where }),
      prisma.payment.findMany({
        where,
        include: { membership: { include: { membershipPlan: true, memberProfile: { include: { user: { select: memberUserSelect } } } } } },
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
      prisma.payment.count({ where: { status: 'PENDING' } }),
    ]);
    res.json({ total, page, pageSize, items, pendingCount });
  }),
);

router.post(
  '/payments/:id/verify',
  requirePermission('payments.manage'),
  h(async (req, res) => {
    const payment = await prisma.$transaction((tx) => activatePayment(req.params.id, tx));
    await audit(req.user!.id, 'payment.verify', { paymentId: payment.id }, req.ip);
    res.json(payment);
  }),
);

router.post(
  '/payments/:id/reject',
  requirePermission('payments.manage'),
  h(async (req, res) => {
    const { reason } = parse(z.object({ reason: z.string().trim().min(3, 'Give a short reason').max(300) }), req.body);
    const p = await prisma.payment.findUnique({ where: { id: req.params.id }, include: { membership: { include: { memberProfile: true, membershipPlan: true } } } });
    if (!p) throw notFound('Payment not found');
    if (p.status !== 'PENDING') throw conflict('Only pending payments can be rejected');
    await prisma.$transaction([
      prisma.payment.update({ where: { id: p.id }, data: { status: 'FAILED', notes: `Rejected: ${reason}` } }),
      prisma.membership.update({ where: { id: p.membershipId }, data: { status: 'CANCELLED' } }),
    ]);
    await notify(p.membership.memberProfile.userId, 'Payment not confirmed', `We couldn't confirm your payment for ${p.membership.membershipPlan.name}: ${reason}`, 'PAYMENT');
    await audit(req.user!.id, 'payment.reject', { paymentId: p.id, reason }, req.ip);
    res.json({ ok: true });
  }),
);

router.post(
  '/payments/:id/refund',
  requirePermission('payments.refund'),
  h(async (req, res) => {
    const { reason } = parse(z.object({ reason: z.string().trim().min(3, 'Give a short reason').max(300) }), req.body);
    const p = await prisma.payment.findUnique({ where: { id: req.params.id }, include: { membership: { include: { memberProfile: true, membershipPlan: true } } } });
    if (!p) throw notFound('Payment not found');
    if (p.status !== 'PAID') throw conflict('Only paid payments can be refunded');
    await prisma.$transaction([
      prisma.payment.update({ where: { id: p.id }, data: { status: 'REFUNDED', notes: `${p.notes ? p.notes + ' | ' : ''}Refunded: ${reason}` } }),
      prisma.membership.update({ where: { id: p.membershipId }, data: { status: 'CANCELLED' } }),
    ]);
    await notify(p.membership.memberProfile.userId, 'Payment refunded', `Your payment for ${p.membership.membershipPlan.name} was refunded and the membership cancelled.`, 'PAYMENT');
    await audit(req.user!.id, 'payment.refund', { paymentId: p.id, reason }, req.ip);
    res.json({ ok: true });
  }),
);

// ---------- member fitness (trainers & admins) ----------

router.use(
  '/members/:memberId',
  requirePermission('workouts.manage'),
  fitnessRouter(async (req) => {
    const m = await findMember(req.params.memberId);
    if (req.user!.role === 'TRAINER') {
      const coached = await prisma.trainingSession.count({ where: { memberProfileId: m.id, trainerId: req.user!.trainerId ?? '-' } });
      if (!coached) throw forbidden('You can only manage plans for members you coach');
    }
    return m.id;
  }),
);

export default router;
