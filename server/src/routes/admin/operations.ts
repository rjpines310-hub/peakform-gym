import { Router, type Request } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { addDays, addWeeks, startOfDay } from 'date-fns';
import type { Prisma } from '@prisma/client';
import prisma from '../../config/database';
import { h, parse, notFound, conflict, badRequest, forbidden, pageParams, str, day as parseDay, HttpError } from '../../lib/http';
import { requirePermission } from '../../middleware/auth';
import { audit, notify, currentMembership, bookClass, cancelBooking, promoteWaitlist, lockClass, assertTrainerFree, fullName } from '../../lib/domain';
import { passwordSchema } from '../auth';
import { guardDemoAccount } from '../../lib/demo';
import { trainerInclude, classWithCounts } from '../public';
import { imageUpload, publicPath, removeUpload } from '../../lib/upload';

const router = Router();
const isTrainer = (req: Request) => req.user!.role === 'TRAINER';

// ---------- attendance ----------

const memberCard = { include: { user: { select: { id: true, firstName: true, lastName: true, email: true, avatar: true, status: true } } } } as const;

router.get(
  '/attendance',
  requirePermission('attendance.manage'),
  h(async (req, res) => {
    const from = startOfDay(req.query.date ? parseDay(req.query.date) : new Date());
    const [items, inside] = await Promise.all([
      prisma.attendance.findMany({
        where: { checkInTime: { gte: from, lt: addDays(from, 1) } },
        include: { memberProfile: memberCard },
        orderBy: { checkInTime: 'desc' },
      }),
      prisma.attendance.count({ where: { checkOutTime: null, checkInTime: { gte: startOfDay(new Date()) } } }),
    ]);
    res.json({ items, inside });
  }),
);

// Member lookup by QR token (scanner) or member profile id (manual search).
router.post(
  '/attendance/check-in',
  requirePermission('attendance.manage'),
  h(async (req, res) => {
    const { qrToken, memberProfileId } = parse(
      z.object({ qrToken: z.string().trim().optional(), memberProfileId: z.string().uuid().optional() }).refine((d) => d.qrToken || d.memberProfileId, 'Scan a QR code or pick a member'),
      req.body,
    );
    // Accept the old ACTIVGYM: prefix too, so QR codes saved before the rebrand keep working.
    const token = qrToken?.replace(/^(PEAKFORM|ACTIVGYM):/i, '');
    const member = await prisma.memberProfile.findFirst({
      where: token ? { qrToken: token } : { id: memberProfileId },
      ...memberCard,
    });
    if (!member) throw notFound('No member matches this QR code');
    if (member.user.status !== 'ACTIVE') {
      throw new HttpError(403, `${fullName(member.user)}'s account is ${member.user.status.toLowerCase()}. Entry denied.`);
    }
    const membership = await currentMembership(member.id);
    if (!membership) {
      return res.status(403).json({ message: `${fullName(member.user)} has no active membership. Entry denied.`, member, membership: null });
    }
    const open = await prisma.attendance.findFirst({ where: { memberProfileId: member.id, checkOutTime: null, checkInTime: { gte: startOfDay(new Date()) } } });
    if (open) throw conflict(`${fullName(member.user)} is already checked in (since ${open.checkInTime.toLocaleTimeString()})`);
    const attendance = await prisma.attendance.create({ data: { memberProfileId: member.id, method: token ? 'QR' : 'MANUAL' } });
    // Mark today's class bookings as attended once the member is on site.
    await prisma.classBooking.updateMany({
      where: { memberProfileId: member.id, status: 'BOOKED', class: { schedule: { gte: startOfDay(new Date()), lt: addDays(startOfDay(new Date()), 1) } } },
      data: { status: 'ATTENDED' },
    });
    res.status(201).json({ attendance, member, membership });
  }),
);

router.post(
  '/attendance/:id/check-out',
  requirePermission('attendance.manage'),
  h(async (req, res) => {
    const a = await prisma.attendance.findUnique({ where: { id: req.params.id } });
    if (!a) throw notFound('Attendance record not found');
    if (a.checkOutTime) throw conflict('Already checked out');
    res.json(await prisma.attendance.update({ where: { id: a.id }, data: { checkOutTime: new Date() } }));
  }),
);

router.get(
  '/member-search',
  requirePermission('members.view'),
  h(async (req, res) => {
    const q = str(req.query.q);
    if (!q || q.length < 2) return res.json([]);
    const members = await prisma.memberProfile.findMany({
      where: { user: { role: 'MEMBER', OR: [{ firstName: { contains: q } }, { lastName: { contains: q } }, { email: { contains: q } }, { phone: { contains: q } }] } },
      ...memberCard,
      take: 8,
    });
    res.json(members);
  }),
);

// ---------- classes ----------

const classSchema = z.object({
  name: z.string().trim().min(1, 'Class name is required').max(100),
  description: z.string().trim().max(2000).optional().nullable(),
  trainerId: z.string().uuid('Choose a trainer'),
  schedule: z.coerce.date(),
  duration: z.coerce.number().int().min(15, 'Minimum 15 minutes').max(240),
  capacity: z.coerce.number().int().min(1, 'Capacity must be at least 1').max(500),
  type: z.string().trim().max(50).optional().nullable(),
});

router.get(
  '/classes',
  requirePermission('classes.view'),
  h(async (req, res) => {
    const from = req.query.from ? parseDay(req.query.from) : startOfDay(new Date());
    const to = req.query.to ? parseDay(req.query.to) : addDays(from, 7);
    const where: Prisma.ClassWhereInput = { schedule: { gte: from, lt: to }, isActive: true };
    if (isTrainer(req)) where.trainerId = req.user!.trainerId ?? '-';
    const classes = await prisma.class.findMany({ where, include: { trainer: { include: trainerInclude } }, orderBy: { schedule: 'asc' } });
    res.json(await classWithCounts(classes));
  }),
);

router.post(
  '/classes',
  requirePermission('classes.manage'),
  h(async (req, res) => {
    const { repeatWeeks, ...data } = parse(classSchema.extend({ repeatWeeks: z.coerce.number().int().min(1).max(12).default(1) }), req.body);
    if (data.schedule < new Date()) throw badRequest('Choose a future date and time');
    const trainer = await prisma.trainer.findFirst({ where: { id: data.trainerId, isActive: true } });
    if (!trainer) throw notFound('Trainer not found');
    const dates = Array.from({ length: repeatWeeks }, (_, i) => addWeeks(data.schedule, i));
    for (const d of dates) await assertTrainerFree(trainer.id, d, data.duration);
    await prisma.class.createMany({ data: dates.map((schedule) => ({ ...data, schedule })) });
    await audit(req.user!.id, 'class.create', { name: data.name, count: dates.length }, req.ip);
    res.status(201).json({ created: dates.length });
  }),
);

router.put(
  '/classes/:id',
  requirePermission('classes.manage'),
  h(async (req, res) => {
    const data = parse(classSchema, req.body);
    const existing = await prisma.class.findUnique({ where: { id: req.params.id } });
    if (!existing || !existing.isActive) throw notFound('Class not found');
    await assertTrainerFree(data.trainerId, data.schedule, data.duration, { classId: existing.id });
    const booked = await prisma.classBooking.count({ where: { classId: existing.id, status: { in: ['BOOKED', 'ATTENDED'] } } });
    if (data.capacity < booked) throw badRequest(`${booked} members are already booked. Capacity cannot be lower than that.`);
    const updated = await prisma.$transaction(async (tx) => {
      await lockClass(existing.id, tx);
      const u = await tx.class.update({ where: { id: existing.id }, data });
      await promoteWaitlist(existing.id, tx);
      return u;
    });
    if (existing.schedule.getTime() !== data.schedule.getTime()) {
      const affected = await prisma.classBooking.findMany({ where: { classId: existing.id, status: { in: ['BOOKED', 'WAITLISTED'] } }, include: { memberProfile: true } });
      await Promise.all(affected.map((b) => notify(b.memberProfile.userId, 'Class rescheduled', `${data.name} moved to ${data.schedule.toLocaleString()}.`, 'BOOKING')));
    }
    await audit(req.user!.id, 'class.update', { classId: existing.id }, req.ip);
    res.json(updated);
  }),
);

router.delete(
  '/classes/:id',
  requirePermission('classes.manage'),
  h(async (req, res) => {
    const cls = await prisma.class.findUnique({ where: { id: req.params.id } });
    if (!cls || !cls.isActive) throw notFound('Class not found');
    const affected = await prisma.classBooking.findMany({ where: { classId: cls.id, status: { in: ['BOOKED', 'WAITLISTED'] } }, include: { memberProfile: true } });
    await prisma.$transaction([
      prisma.class.update({ where: { id: cls.id }, data: { isActive: false } }),
      prisma.classBooking.updateMany({ where: { classId: cls.id, status: { in: ['BOOKED', 'WAITLISTED'] } }, data: { status: 'CANCELLED', cancelledAt: new Date() } }),
    ]);
    await Promise.all(affected.map((b) => notify(b.memberProfile.userId, 'Class cancelled', `${cls.name} on ${cls.schedule.toLocaleString()} has been cancelled.`, 'BOOKING')));
    await audit(req.user!.id, 'class.cancel', { classId: cls.id, notified: affected.length }, req.ip);
    res.json({ ok: true, notified: affected.length });
  }),
);

const ensureClassAccess = async (req: Request, classId: string) => {
  const cls = await prisma.class.findUnique({ where: { id: classId }, include: { trainer: { include: trainerInclude } } });
  if (!cls) throw notFound('Class not found');
  if (isTrainer(req) && cls.trainerId !== req.user!.trainerId) throw forbidden('This is not your class');
  return cls;
};

router.get(
  '/classes/:id/roster',
  requirePermission('classes.view'),
  h(async (req, res) => {
    const cls = await ensureClassAccess(req, req.params.id);
    const bookings = await prisma.classBooking.findMany({ where: { classId: cls.id }, include: { memberProfile: memberCard }, orderBy: { bookedAt: 'asc' } });
    res.json({ class: cls, bookings });
  }),
);

router.post(
  '/classes/:id/bookings',
  requirePermission('members.manage'),
  h(async (req, res) => {
    const { memberProfileId } = parse(z.object({ memberProfileId: z.string().uuid('Choose a member') }), req.body);
    res.status(201).json(await bookClass(req.params.id, memberProfileId));
  }),
);

router.patch(
  '/bookings/:id',
  requirePermission('classes.view'),
  h(async (req, res) => {
    const { status } = parse(z.object({ status: z.enum(['ATTENDED', 'NO_SHOW', 'BOOKED', 'CANCELLED']) }), req.body);
    const b = await prisma.classBooking.findUnique({ where: { id: req.params.id } });
    if (!b) throw notFound('Booking not found');
    await ensureClassAccess(req, b.classId);
    if (status === 'CANCELLED') return res.json(await cancelBooking(b.id));
    if (b.status === 'WAITLISTED' || b.status === 'CANCELLED') throw badRequest('Only booked members can be marked');
    res.json(await prisma.classBooking.update({ where: { id: b.id }, data: { status } }));
  }),
);

// ---------- trainers ----------

const trainerSchema = z.object({
  firstName: z.string().trim().min(1, 'First name is required').max(60),
  lastName: z.string().trim().min(1, 'Last name is required').max(60),
  email: z.string().trim().toLowerCase().email('Enter a valid email'),
  phone: z.string().trim().max(30).optional().nullable(),
  position: z.string().trim().max(80).optional().nullable(),
  bio: z.string().trim().max(3000).optional().nullable(),
  specialties: z.string().trim().max(500).optional().nullable(),
  certifications: z.string().trim().max(1000).optional().nullable(),
  experience: z.preprocess((v) => (v === '' || v == null ? null : v), z.coerce.number().int().min(0).max(60).nullable()),
  isActive: z.boolean().default(true),
});

router.get(
  '/trainers',
  requirePermission('classes.view'),
  h(async (_req, res) => {
    const trainers = await prisma.trainer.findMany({
      include: { ...trainerInclude, _count: { select: { classes: { where: { isActive: true, schedule: { gte: new Date() } } }, trainingSessions: { where: { status: 'SCHEDULED' } } } } },
      orderBy: [{ isActive: 'desc' }, { createdAt: 'asc' }],
    });
    res.json(trainers);
  }),
);

router.post(
  '/trainers',
  requirePermission('trainers.manage'),
  h(async (req, res) => {
    const { firstName, lastName, email, phone, position, bio, password, ...trainer } = parse(trainerSchema.extend({ password: passwordSchema }), req.body);
    if (await prisma.user.findUnique({ where: { email } })) throw conflict('An account with this email already exists');
    const user = await prisma.user.create({
      data: {
        firstName,
        lastName,
        email,
        phone: phone || null,
        role: 'TRAINER',
        password: await bcrypt.hash(password, 10),
        staffProfile: { create: { position: position || 'Trainer', bio, trainer: { create: trainer } } },
      },
      include: { staffProfile: { include: { trainer: true } } },
    });
    await audit(req.user!.id, 'trainer.create', { userId: user.id }, req.ip);
    res.status(201).json(user.staffProfile!.trainer);
  }),
);

router.put(
  '/trainers/:id',
  requirePermission('trainers.manage'),
  h(async (req, res) => {
    const t = await prisma.trainer.findUnique({ where: { id: req.params.id }, include: trainerInclude });
    if (!t) throw notFound('Trainer not found');
    const { firstName, lastName, email, phone, position, bio, ...trainer } = parse(trainerSchema, req.body);
    const clash = await prisma.user.findFirst({ where: { email, id: { not: t.staffProfile.user.id } } });
    if (clash) throw conflict('Another account already uses this email');
    await guardDemoAccount(t.staffProfile.user.id, email);
    await prisma.$transaction([
      prisma.user.update({ where: { id: t.staffProfile.user.id }, data: { firstName, lastName, email, phone: phone || null } }),
      prisma.staffProfile.update({ where: { id: t.staffProfileId }, data: { position, bio } }),
      prisma.trainer.update({ where: { id: t.id }, data: trainer }),
    ]);
    await audit(req.user!.id, 'trainer.update', { trainerId: t.id }, req.ip);
    res.json({ ok: true });
  }),
);

router.post(
  '/users/:id/avatar',
  requirePermission('trainers.manage'),
  imageUpload.single('avatar'),
  h(async (req, res) => {
    if (!req.file) throw badRequest('Choose an image to upload');
    const u = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!u) throw notFound('User not found');
    await prisma.user.update({ where: { id: u.id }, data: { avatar: publicPath(req.file.filename) } });
    removeUpload(u.avatar);
    res.json({ avatar: publicPath(req.file.filename) });
  }),
);

// ---------- personal training sessions ----------

router.get(
  '/sessions',
  requirePermission('sessions.manage'),
  h(async (req, res) => {
    const where: Prisma.TrainingSessionWhereInput = {};
    if (isTrainer(req)) where.trainerId = req.user!.trainerId ?? '-';
    else if (str(req.query.trainerId)) where.trainerId = str(req.query.trainerId);
    if (str(req.query.status)) where.status = str(req.query.status) as 'SCHEDULED';
    if (req.query.upcoming === 'true') where.schedule = { gte: startOfDay(new Date()) };
    const { skip, take } = pageParams(req.query, 50);
    res.json(
      await prisma.trainingSession.findMany({
        where,
        include: { trainer: { include: trainerInclude }, memberProfile: memberCard },
        orderBy: { schedule: req.query.upcoming === 'true' ? 'asc' : 'desc' },
        skip,
        take,
      }),
    );
  }),
);

router.post(
  '/sessions',
  requirePermission('sessions.manage'),
  h(async (req, res) => {
    const data = parse(
      z.object({
        memberProfileId: z.string().uuid('Choose a member'),
        trainerId: z.string().uuid('Choose a trainer'),
        schedule: z.coerce.date().refine((d) => d > new Date(), 'Choose a future date and time'),
        duration: z.coerce.number().int().min(15).max(180),
        notes: z.string().trim().max(1000).optional(),
      }),
      req.body,
    );
    if (isTrainer(req) && data.trainerId !== req.user!.trainerId) throw forbidden('Trainers can only book their own sessions');
    const member = await prisma.memberProfile.findUnique({ where: { id: data.memberProfileId } });
    if (!member) throw notFound('Member not found');
    if (!(await currentMembership(member.id))) throw badRequest('This member has no active membership');
    await assertTrainerFree(data.trainerId, data.schedule, data.duration);
    const s = await prisma.trainingSession.create({ data, include: { trainer: { include: trainerInclude } } });
    await notify(member.userId, 'PT session scheduled', `Session with ${fullName(s.trainer.staffProfile.user)} on ${data.schedule.toLocaleString()}.`, 'SESSION');
    await audit(req.user!.id, 'session.create', { sessionId: s.id }, req.ip);
    res.status(201).json(s);
  }),
);

router.patch(
  '/sessions/:id',
  requirePermission('sessions.manage'),
  h(async (req, res) => {
    const data = parse(
      z.object({ status: z.enum(['SCHEDULED', 'COMPLETED', 'CANCELLED', 'NO_SHOW']).optional(), notes: z.string().trim().max(1000).optional().nullable() }),
      req.body,
    );
    const s = await prisma.trainingSession.findUnique({ where: { id: req.params.id }, include: { memberProfile: true } });
    if (!s) throw notFound('Session not found');
    if (isTrainer(req) && s.trainerId !== req.user!.trainerId) throw forbidden('This is not your session');
    const updated = await prisma.trainingSession.update({ where: { id: s.id }, data });
    if (data.status === 'CANCELLED' && s.status !== 'CANCELLED') {
      await notify(s.memberProfile.userId, 'PT session cancelled', `Your session on ${s.schedule.toLocaleString()} was cancelled by the gym.`, 'SESSION');
    }
    res.json(updated);
  }),
);

// ---------- staff accounts ----------

const staffRoles = ['ADMIN', 'RECEPTIONIST', 'TRAINER'] as const;

router.get(
  '/staff',
  requirePermission('staff.manage'),
  h(async (_req, res) => {
    res.json(
      await prisma.user.findMany({
        where: { role: { in: [...staffRoles] } },
        select: { id: true, firstName: true, lastName: true, email: true, phone: true, role: true, status: true, avatar: true, createdAt: true, staffProfile: { include: { trainer: true } } },
        orderBy: [{ role: 'asc' }, { firstName: 'asc' }],
      }),
    );
  }),
);

router.post(
  '/staff',
  requirePermission('staff.manage'),
  h(async (req, res) => {
    const d = parse(
      z.object({
        firstName: z.string().trim().min(1, 'First name is required').max(60),
        lastName: z.string().trim().min(1, 'Last name is required').max(60),
        email: z.string().trim().toLowerCase().email('Enter a valid email'),
        phone: z.string().trim().max(30).optional().nullable(),
        role: z.enum(staffRoles),
        position: z.string().trim().max(80).optional().nullable(),
        password: passwordSchema,
      }),
      req.body,
    );
    if (await prisma.user.findUnique({ where: { email: d.email } })) throw conflict('An account with this email already exists');
    const user = await prisma.user.create({
      data: {
        firstName: d.firstName,
        lastName: d.lastName,
        email: d.email,
        phone: d.phone || null,
        role: d.role,
        password: await bcrypt.hash(d.password, 10),
        staffProfile: { create: { position: d.position || null, ...(d.role === 'TRAINER' ? { trainer: { create: {} } } : {}) } },
      },
    });
    await audit(req.user!.id, 'staff.create', { userId: user.id, role: d.role }, req.ip);
    res.status(201).json({ id: user.id });
  }),
);

router.put(
  '/staff/:id',
  requirePermission('staff.manage'),
  h(async (req, res) => {
    const d = parse(
      z.object({ role: z.enum(staffRoles), status: z.enum(['ACTIVE', 'SUSPENDED', 'INACTIVE']), position: z.string().trim().max(80).optional().nullable() }),
      req.body,
    );
    const u = await prisma.user.findUnique({ where: { id: req.params.id }, include: { staffProfile: { include: { trainer: true } } } });
    if (!u || !staffRoles.includes(u.role as (typeof staffRoles)[number])) throw notFound('Staff member not found');
    if (u.id === req.user!.id && (d.role !== 'ADMIN' || d.status !== 'ACTIVE')) throw badRequest('You cannot demote or deactivate your own account');
    if (u.role === 'ADMIN' && (d.role !== 'ADMIN' || d.status !== 'ACTIVE')) {
      const admins = await prisma.user.count({ where: { role: 'ADMIN', status: 'ACTIVE' } });
      if (admins <= 1) throw badRequest('At least one active admin is required');
    }
    if (d.role !== u.role || d.status !== u.status) await guardDemoAccount(u.id);
    await prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: u.id }, data: { role: d.role, status: d.status } });
      const sp = u.staffProfile ?? (await tx.staffProfile.create({ data: { userId: u.id } }));
      await tx.staffProfile.update({ where: { id: sp.id }, data: { position: d.position ?? null } });
      if (d.role === 'TRAINER' && !u.staffProfile?.trainer) await tx.trainer.create({ data: { staffProfileId: sp.id } });
      if (u.staffProfile?.trainer) await tx.trainer.update({ where: { id: u.staffProfile.trainer.id }, data: { isActive: d.role === 'TRAINER' && d.status === 'ACTIVE' } });
    });
    await audit(req.user!.id, 'staff.update', { userId: u.id, role: d.role, status: d.status }, req.ip);
    res.json({ ok: true });
  }),
);

router.post(
  '/staff/:id/reset-password',
  requirePermission('staff.manage'),
  h(async (req, res) => {
    const { password } = parse(z.object({ password: passwordSchema }), req.body);
    const u = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!u || u.role === 'MEMBER') throw notFound('Staff member not found');
    await guardDemoAccount(u.id);
    await prisma.user.update({ where: { id: u.id }, data: { password: await bcrypt.hash(password, 10) } });
    await audit(req.user!.id, 'staff.reset_password', { userId: u.id }, req.ip);
    res.json({ ok: true });
  }),
);

export default router;
