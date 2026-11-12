import type { Prisma, PrismaClient } from '@prisma/client';
import { addDays, subDays } from 'date-fns';
import prisma from '../config/database';
import { HttpError } from './http';

type Tx = Prisma.TransactionClient | PrismaClient;

// ---------- notifications & audit ----------

export const notify = (userId: string, title: string, message: string, type = 'GENERAL', db: Tx = prisma) =>
  db.notification.create({ data: { userId, title, message, type } });

export const audit = async (userId: string | undefined, action: string, details?: unknown, ipAddress?: string) => {
  if (!userId) return;
  try {
    await prisma.auditLog.create({
      data: {
        userId,
        action,
        details: details === undefined ? null : typeof details === 'string' ? details : JSON.stringify(details),
        ipAddress: ipAddress ?? null,
      },
    });
  } catch (e) {
    console.error('audit log failed', e);
  }
};

// ---------- memberships ----------

/** The membership that currently grants gym access, if any. */
export const currentMembership = (memberProfileId: string, db: Tx = prisma) => {
  const now = new Date();
  return db.membership.findFirst({
    where: { memberProfileId, status: 'ACTIVE', startDate: { lte: now }, endDate: { gte: now } },
    include: { membershipPlan: true },
    orderBy: { endDate: 'desc' },
  });
};

export const requireActiveMembership = async (memberProfileId: string, db: Tx = prisma) => {
  const m = await currentMembership(memberProfileId, db);
  if (!m) throw new HttpError(403, 'An active membership is required. Purchase or renew a plan first.');
  return m;
};

/** Renewals stack: a new membership starts when the latest active one ends. */
export const nextStartDate = async (memberProfileId: string, db: Tx = prisma) => {
  const latest = await db.membership.findFirst({
    where: { memberProfileId, status: 'ACTIVE', endDate: { gte: new Date() } },
    orderBy: { endDate: 'desc' },
  });
  return latest ? latest.endDate : new Date();
};

/** Mark a payment as paid and activate its membership with fresh dates. */
export const activatePayment = async (paymentId: string, db: Prisma.TransactionClient) => {
  const payment = await db.payment.findUnique({
    where: { id: paymentId },
    include: { membership: { include: { membershipPlan: true, memberProfile: true } } },
  });
  if (!payment) throw new HttpError(404, 'Payment not found');
  if (payment.status !== 'PENDING') throw new HttpError(409, `Payment is already ${payment.status.toLowerCase()}`);
  const m = payment.membership;
  const start = await nextStartDate(m.memberProfileId, db);
  const end = addDays(start, m.membershipPlan.duration);
  await db.membership.update({ where: { id: m.id }, data: { status: 'ACTIVE', startDate: start, endDate: end } });
  const updated = await db.payment.update({ where: { id: paymentId }, data: { status: 'PAID', paidAt: new Date() } });
  await notify(
    m.memberProfile.userId,
    'Payment confirmed',
    `Your ${m.membershipPlan.name} membership is active until ${end.toDateString()}.`,
    'PAYMENT',
    db,
  );
  return updated;
};

/** Expire lapsed memberships and warn members whose plan ends within 3 days. */
export const runMembershipMaintenance = async () => {
  const now = new Date();
  const expired = await prisma.membership.updateMany({
    where: { status: 'ACTIVE', endDate: { lt: now } },
    data: { status: 'EXPIRED' },
  });
  const expiring = await prisma.membership.findMany({
    where: { status: 'ACTIVE', endDate: { gte: now, lte: addDays(now, 3) } },
    include: { memberProfile: true, membershipPlan: true },
  });
  for (const m of expiring) {
    // Skip if the member already renewed (a later membership is queued or pending).
    const later = await prisma.membership.count({
      where: { memberProfileId: m.memberProfileId, id: { not: m.id }, status: { in: ['ACTIVE', 'PENDING'] }, endDate: { gt: m.endDate } },
    });
    if (later) continue;
    const already = await prisma.notification.count({
      where: { userId: m.memberProfile.userId, type: 'MEMBERSHIP_EXPIRING', createdAt: { gte: subDays(now, 4) } },
    });
    if (already) continue;
    await notify(
      m.memberProfile.userId,
      'Membership expiring soon',
      `Your ${m.membershipPlan.name} membership ends on ${m.endDate.toDateString()}. Renew now to keep training without interruption.`,
      'MEMBERSHIP_EXPIRING',
    );
  }
  return expired.count;
};

// ---------- classes ----------

export const lockClass = (classId: string, db: Prisma.TransactionClient) =>
  db.$queryRaw`SELECT id FROM \`Class\` WHERE id = ${classId} FOR UPDATE`;

/** Fill open seats from the waitlist in booking order. */
export const promoteWaitlist = async (classId: string, db: Prisma.TransactionClient) => {
  const cls = await db.class.findUnique({ where: { id: classId } });
  if (!cls || !cls.isActive || cls.schedule < new Date()) return 0;
  const booked = await db.classBooking.count({ where: { classId, status: { in: ['BOOKED', 'ATTENDED'] } } });
  const open = cls.capacity - booked;
  if (open <= 0) return 0;
  const next = await db.classBooking.findMany({
    where: { classId, status: 'WAITLISTED' },
    orderBy: { bookedAt: 'asc' },
    take: open,
    include: { memberProfile: true },
  });
  for (const b of next) {
    await db.classBooking.update({ where: { id: b.id }, data: { status: 'BOOKED' } });
    await notify(
      b.memberProfile.userId,
      'You are off the waitlist!',
      `A spot opened up in ${cls.name} on ${cls.schedule.toLocaleString()}. You're booked in.`,
      'BOOKING',
      db,
    );
  }
  return next.length;
};

/** Book a member into a class, or waitlist them if it is full. */
export const bookClass = async (classId: string, memberProfileId: string) =>
  prisma.$transaction(async (tx) => {
    await lockClass(classId, tx);
    const cls = await tx.class.findUnique({ where: { id: classId } });
    if (!cls || !cls.isActive) throw new HttpError(404, 'Class not found');
    if (cls.schedule < new Date()) throw new HttpError(400, 'This class has already started');
    await requireActiveMembership(memberProfileId, tx);
    const existing = await tx.classBooking.findFirst({
      where: { classId, memberProfileId, status: { in: ['BOOKED', 'WAITLISTED', 'ATTENDED'] } },
    });
    if (existing) {
      throw new HttpError(409, existing.status === 'WAITLISTED' ? 'Already on the waitlist for this class' : 'Already booked for this class');
    }
    const booked = await tx.classBooking.count({ where: { classId, status: { in: ['BOOKED', 'ATTENDED'] } } });
    const status = booked < cls.capacity ? 'BOOKED' : 'WAITLISTED';
    const booking = await tx.classBooking.create({ data: { classId, memberProfileId, status } });
    const profile = await tx.memberProfile.findUniqueOrThrow({ where: { id: memberProfileId } });
    await notify(
      profile.userId,
      status === 'BOOKED' ? 'Class booked' : 'Added to waitlist',
      status === 'BOOKED'
        ? `You're booked for ${cls.name} on ${cls.schedule.toLocaleString()}.`
        : `${cls.name} is full. You're on the waitlist and will be notified if a spot opens.`,
      'BOOKING',
      tx,
    );
    return booking;
  });

export const cancelBooking = async (bookingId: string, opts: { memberProfileId?: string } = {}) =>
  prisma.$transaction(async (tx) => {
    const booking = await tx.classBooking.findUnique({ where: { id: bookingId }, include: { class: true } });
    if (!booking || (opts.memberProfileId && booking.memberProfileId !== opts.memberProfileId)) {
      throw new HttpError(404, 'Booking not found');
    }
    if (!['BOOKED', 'WAITLISTED'].includes(booking.status)) throw new HttpError(409, 'This booking can no longer be cancelled');
    if (booking.class.schedule < new Date()) throw new HttpError(400, 'Past classes cannot be cancelled');
    await lockClass(booking.classId, tx);
    const updated = await tx.classBooking.update({ where: { id: bookingId }, data: { status: 'CANCELLED', cancelledAt: new Date() } });
    if (booking.status === 'BOOKED') await promoteWaitlist(booking.classId, tx);
    return updated;
  });

// ---------- trainers ----------

/** Throws if the trainer already has a class or session overlapping the window. */
export const assertTrainerFree = async (trainerId: string, start: Date, minutes: number, ignore: { classId?: string; sessionId?: string } = {}) => {
  const end = new Date(start.getTime() + minutes * 60000);
  const dayStart = subDays(start, 1);
  const [classes, sessions] = await Promise.all([
    prisma.class.findMany({
      where: { trainerId, isActive: true, schedule: { gte: dayStart, lt: end }, id: ignore.classId ? { not: ignore.classId } : undefined },
    }),
    prisma.trainingSession.findMany({
      where: { trainerId, status: 'SCHEDULED', schedule: { gte: dayStart, lt: end }, id: ignore.sessionId ? { not: ignore.sessionId } : undefined },
    }),
  ]);
  const overlaps = [...classes, ...sessions].some((x) => new Date(x.schedule.getTime() + x.duration * 60000) > start);
  if (overlaps) throw new HttpError(409, 'The trainer is not available at that time. Please pick another slot.');
};

// ---------- settings ----------

export const getSettings = async () => {
  const existing = await prisma.gymSettings.findFirst();
  return existing ?? prisma.gymSettings.create({ data: {} });
};

export const fullName = (u: { firstName: string; lastName: string }) => `${u.firstName} ${u.lastName}`;
