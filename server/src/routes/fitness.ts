import { Router } from 'express';
import { z } from 'zod';
import prisma from '../config/database';
import { h, parse, notFound, type Req } from '../lib/http';
import { notify } from '../lib/domain';

/**
 * Workout plans, progress entries and goals for one member.
 * Mounted under /api/member (own records) and /api/admin/members/:memberId (trainer/admin).
 */
export const fitnessRouter = (resolveMember: (req: Req) => Promise<string>) => {
  const router = Router({ mergeParams: true });

  const optNum = (max: number) =>
    z.preprocess((v) => (v === '' || v === null || v === undefined ? undefined : v), z.coerce.number().min(0).max(max).optional());

  const exerciseSchema = z.object({
    name: z.string().trim().min(1, 'Exercise name is required').max(100),
    sets: z.preprocess((v) => (v === '' || v == null ? undefined : v), z.coerce.number().int().min(1).max(100).optional()),
    reps: z.string().trim().max(30).optional().nullable(),
    weight: z.string().trim().max(30).optional().nullable(),
    notes: z.string().trim().max(500).optional().nullable(),
  });
  const planSchema = z.object({
    name: z.string().trim().min(1, 'Plan name is required').max(100),
    description: z.string().trim().max(2000).optional().nullable(),
    isActive: z.boolean().optional(),
    exercises: z.array(exerciseSchema).max(50).default([]),
  });

  const ownPlan = async (req: Req) => {
    const memberProfileId = await resolveMember(req);
    const plan = await prisma.workoutPlan.findFirst({ where: { id: req.params.planId, memberProfileId } });
    if (!plan) throw notFound('Workout plan not found');
    return plan;
  };

  const notifyIfStaff = async (req: Req, memberProfileId: string, title: string, message: string) => {
    if (req.user?.role === 'MEMBER') return;
    const p = await prisma.memberProfile.findUnique({ where: { id: memberProfileId } });
    if (p) await notify(p.userId, title, message, 'WORKOUT');
  };

  router.get(
    '/workouts',
    h(async (req, res) => {
      const memberProfileId = await resolveMember(req);
      res.json(
        await prisma.workoutPlan.findMany({
          where: { memberProfileId },
          include: { exercises: { orderBy: { order: 'asc' } } },
          orderBy: [{ isActive: 'desc' }, { updatedAt: 'desc' }],
        }),
      );
    }),
  );

  router.post(
    '/workouts',
    h(async (req, res) => {
      const memberProfileId = await resolveMember(req);
      const { exercises, ...data } = parse(planSchema, req.body);
      const plan = await prisma.workoutPlan.create({
        data: { ...data, memberProfileId, exercises: { create: exercises.map((e, i) => ({ ...e, order: i })) } },
        include: { exercises: { orderBy: { order: 'asc' } } },
      });
      await notifyIfStaff(req, memberProfileId, 'New workout plan', `Your trainer created "${plan.name}" for you.`);
      res.status(201).json(plan);
    }),
  );

  router.put(
    '/workouts/:planId',
    h(async (req, res) => {
      const plan = await ownPlan(req);
      const { exercises, ...data } = parse(planSchema, req.body);
      const updated = await prisma.$transaction(async (tx) => {
        await tx.workoutExercise.deleteMany({ where: { workoutPlanId: plan.id } });
        return tx.workoutPlan.update({
          where: { id: plan.id },
          data: { ...data, exercises: { create: exercises.map((e, i) => ({ ...e, order: i })) } },
          include: { exercises: { orderBy: { order: 'asc' } } },
        });
      });
      await notifyIfStaff(req, plan.memberProfileId, 'Workout plan updated', `Your trainer updated "${updated.name}".`);
      res.json(updated);
    }),
  );

  router.delete(
    '/workouts/:planId',
    h(async (req, res) => {
      const plan = await ownPlan(req);
      await prisma.workoutPlan.delete({ where: { id: plan.id } });
      res.json({ ok: true });
    }),
  );

  const progressSchema = z
    .object({
      weight: optNum(500),
      bodyFat: optNum(100),
      muscleMass: optNum(300),
      waist: optNum(300),
      chest: optNum(300),
      arms: optNum(200),
      legs: optNum(200),
      notes: z.string().trim().max(1000).optional().nullable(),
      recordedAt: z.coerce.date().refine((d) => d.getTime() <= Date.now() + 60000, 'Date cannot be in the future').optional(),
    })
    .refine((d) => ['weight', 'bodyFat', 'muscleMass', 'waist', 'chest', 'arms', 'legs'].some((k) => d[k as keyof typeof d] !== undefined), {
      message: 'Enter at least one measurement',
    });

  router.get(
    '/progress',
    h(async (req, res) => {
      const memberProfileId = await resolveMember(req);
      res.json(await prisma.fitnessProgress.findMany({ where: { memberProfileId }, orderBy: { recordedAt: 'asc' } }));
    }),
  );

  router.post(
    '/progress',
    h(async (req, res) => {
      const memberProfileId = await resolveMember(req);
      const data = parse(progressSchema, req.body);
      res.status(201).json(await prisma.fitnessProgress.create({ data: { ...data, memberProfileId } }));
    }),
  );

  router.delete(
    '/progress/:entryId',
    h(async (req, res) => {
      const memberProfileId = await resolveMember(req);
      const { count } = await prisma.fitnessProgress.deleteMany({ where: { id: req.params.entryId, memberProfileId } });
      if (!count) throw notFound('Entry not found');
      res.json({ ok: true });
    }),
  );

  const goalSchema = z.object({
    title: z.string().trim().min(1, 'Goal title is required').max(150),
    targetValue: optNum(100000),
    currentValue: optNum(100000),
    unit: z.string().trim().max(20).optional().nullable(),
    deadline: z.preprocess((v) => (v === '' ? null : v), z.coerce.date().optional().nullable()),
    status: z.enum(['ACTIVE', 'ACHIEVED', 'ABANDONED']).optional(),
  });

  router.get(
    '/goals',
    h(async (req, res) => {
      const memberProfileId = await resolveMember(req);
      res.json(await prisma.fitnessGoal.findMany({ where: { memberProfileId }, orderBy: [{ status: 'asc' }, { createdAt: 'desc' }] }));
    }),
  );

  router.post(
    '/goals',
    h(async (req, res) => {
      const memberProfileId = await resolveMember(req);
      const data = parse(goalSchema, req.body);
      res.status(201).json(await prisma.fitnessGoal.create({ data: { ...data, memberProfileId } }));
    }),
  );

  router.put(
    '/goals/:goalId',
    h(async (req, res) => {
      const memberProfileId = await resolveMember(req);
      const goal = await prisma.fitnessGoal.findFirst({ where: { id: req.params.goalId, memberProfileId } });
      if (!goal) throw notFound('Goal not found');
      const data = parse(goalSchema.partial(), req.body);
      res.json(await prisma.fitnessGoal.update({ where: { id: goal.id }, data }));
    }),
  );

  router.delete(
    '/goals/:goalId',
    h(async (req, res) => {
      const memberProfileId = await resolveMember(req);
      const { count } = await prisma.fitnessGoal.deleteMany({ where: { id: req.params.goalId, memberProfileId } });
      if (!count) throw notFound('Goal not found');
      res.json({ ok: true });
    }),
  );

  return router;
};
