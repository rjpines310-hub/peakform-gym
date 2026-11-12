import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { addDays, startOfDay } from 'date-fns';
import prisma from '../config/database';
import { h, parse, notFound } from '../lib/http';
import { getSettings, notify } from '../lib/domain';

const router = Router();

export const trainerInclude = {
  staffProfile: {
    include: { user: { select: { id: true, firstName: true, lastName: true, avatar: true, email: true, phone: true, status: true } } },
  },
} as const;

export const classWithCounts = async <T extends { id: string }>(classes: T[]) => {
  if (!classes.length) return [];
  const counts = await prisma.classBooking.groupBy({
    by: ['classId', 'status'],
    where: { classId: { in: classes.map((c) => c.id) }, status: { in: ['BOOKED', 'ATTENDED', 'WAITLISTED'] } },
    _count: true,
  });
  return classes.map((c) => {
    const mine = counts.filter((x) => x.classId === c.id);
    return {
      ...c,
      bookedCount: mine.filter((x) => x.status !== 'WAITLISTED').reduce((s, x) => s + x._count, 0),
      waitlistCount: mine.find((x) => x.status === 'WAITLISTED')?._count ?? 0,
    };
  });
};

router.get(
  '/settings',
  h(async (_req, res) => {
    res.json(await getSettings());
  }),
);

router.get(
  '/plans',
  h(async (_req, res) => {
    res.json(await prisma.membershipPlan.findMany({ where: { isActive: true }, orderBy: { price: 'asc' } }));
  }),
);

router.get(
  '/trainers',
  h(async (_req, res) => {
    const trainers = await prisma.trainer.findMany({
      where: { isActive: true, staffProfile: { user: { status: 'ACTIVE' } } },
      include: trainerInclude,
      orderBy: { createdAt: 'asc' },
    });
    res.json(trainers.map(({ staffProfile, ...t }) => ({ ...t, bio: staffProfile.bio, position: staffProfile.position, user: { ...staffProfile.user, email: undefined, phone: undefined } })));
  }),
);

router.get(
  '/trainers/:id',
  h(async (req, res) => {
    const t = await prisma.trainer.findFirst({ where: { id: req.params.id, isActive: true }, include: trainerInclude });
    if (!t) throw notFound('Trainer not found');
    const classes = await prisma.class.findMany({
      where: { trainerId: t.id, isActive: true, schedule: { gte: new Date(), lte: addDays(new Date(), 14) } },
      orderBy: { schedule: 'asc' },
      take: 20,
    });
    const { staffProfile, ...rest } = t;
    res.json({
      ...rest,
      bio: staffProfile.bio,
      position: staffProfile.position,
      user: { id: staffProfile.user.id, firstName: staffProfile.user.firstName, lastName: staffProfile.user.lastName, avatar: staffProfile.user.avatar },
      classes: await classWithCounts(classes),
    });
  }),
);

router.get(
  '/classes',
  h(async (req, res) => {
    const from = req.query.from ? new Date(String(req.query.from)) : new Date();
    const to = req.query.to ? new Date(String(req.query.to)) : addDays(startOfDay(from), 14);
    const classes = await prisma.class.findMany({
      where: { isActive: true, schedule: { gte: from, lt: to } },
      include: { trainer: { include: trainerInclude } },
      orderBy: { schedule: 'asc' },
    });
    const shaped = classes.map(({ trainer, ...c }) => ({
      ...c,
      trainer: { id: trainer.id, firstName: trainer.staffProfile.user.firstName, lastName: trainer.staffProfile.user.lastName, avatar: trainer.staffProfile.user.avatar },
    }));
    res.json(await classWithCounts(shaped));
  }),
);

router.get(
  '/stats',
  h(async (_req, res) => {
    const now = new Date();
    const [members, trainers, classesThisWeek, plans] = await Promise.all([
      prisma.membership.findMany({ where: { status: 'ACTIVE', startDate: { lte: now }, endDate: { gte: now } }, distinct: ['memberProfileId'], select: { id: true } }),
      prisma.trainer.count({ where: { isActive: true } }),
      prisma.class.count({ where: { isActive: true, schedule: { gte: now, lt: addDays(now, 7) } } }),
      prisma.membershipPlan.count({ where: { isActive: true } }),
    ]);
    res.json({ activeMembers: members.length, trainers, classesThisWeek, plans });
  }),
);

const contactLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 10, message: { message: 'Too many messages sent. Please try again later.' } });

router.post(
  '/contact',
  contactLimiter,
  h(async (req, res) => {
    const data = parse(
      z.object({
        name: z.string().trim().min(2, 'Please enter your name').max(100),
        email: z.string().trim().email('Enter a valid email'),
        phone: z.string().trim().max(30).optional(),
        subject: z.string().trim().max(150).optional(),
        message: z.string().trim().min(10, 'Message should be at least 10 characters').max(5000),
      }),
      req.body,
    );
    const msg = await prisma.contactMessage.create({ data });
    const staff = await prisma.user.findMany({ where: { role: { in: ['ADMIN', 'RECEPTIONIST'] }, status: 'ACTIVE' }, select: { id: true } });
    await Promise.all(staff.map((s) => notify(s.id, 'New contact message', `${data.name}: ${data.subject || data.message.slice(0, 80)}`, 'MESSAGE')));
    res.status(201).json({ id: msg.id });
  }),
);

export default router;
