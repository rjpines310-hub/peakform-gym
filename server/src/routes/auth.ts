import { Router } from 'express';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import prisma from '../config/database';
import { h, parse, HttpError, badRequest } from '../lib/http';
import { authenticate, issueTokens, clearTokens, verifyRefresh, loadAuthUser, REFRESH_COOKIE } from '../middleware/auth';
import { permissionsFor } from '../lib/permissions';
import { audit, notify } from '../lib/domain';
import { imageUpload, publicPath, removeUpload } from '../lib/upload';
import { guardDemoAccount } from '../lib/demo';

const router = Router();

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false, message: { message: 'Too many attempts. Please wait a few minutes and try again.' } });

export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .regex(/[A-Za-z]/, 'Password must contain a letter')
  .regex(/[0-9]/, 'Password must contain a number');
const phoneSchema = z
  .string()
  .trim()
  .regex(/^[0-9+()\-\s]{7,20}$/, 'Enter a valid phone number')
  .optional()
  .or(z.literal('').transform(() => undefined));

const registerSchema = z.object({
  firstName: z.string().trim().min(1, 'First name is required').max(60),
  lastName: z.string().trim().min(1, 'Last name is required').max(60),
  email: z.string().trim().toLowerCase().email('Enter a valid email'),
  phone: phoneSchema,
  password: passwordSchema,
});

export const userSelect = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  phone: true,
  role: true,
  status: true,
  avatar: true,
  createdAt: true,
  memberProfile: true,
  staffProfile: { include: { trainer: true } },
} as const;

const getMe = async (userId: string) => {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: userSelect });
  return { ...user, permissions: permissionsFor(user.role) };
};

router.post(
  '/register',
  authLimiter,
  h(async (req, res) => {
    const data = parse(registerSchema, req.body);
    const exists = await prisma.user.findUnique({ where: { email: data.email } });
    if (exists) throw new HttpError(409, 'An account with this email already exists');
    const user = await prisma.user.create({
      data: {
        ...data,
        password: await bcrypt.hash(data.password, 10),
        role: 'MEMBER',
        memberProfile: { create: {} },
      },
    });
    await notify(user.id, 'Welcome to PEAKFORM!', 'Your account is ready. Choose a membership plan to start booking classes and checking in.', 'WELCOME');
    await audit(user.id, 'auth.register', undefined, req.ip);
    issueTokens(res, user.id);
    res.status(201).json(await getMe(user.id));
  }),
);

router.post(
  '/login',
  authLimiter,
  h(async (req, res) => {
    const { email, password } = parse(
      z.object({ email: z.string().trim().toLowerCase().email('Enter a valid email'), password: z.string().min(1, 'Password is required') }),
      req.body,
    );
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || !(await bcrypt.compare(password, user.password))) throw new HttpError(401, 'Incorrect email or password');
    if (user.status !== 'ACTIVE') throw new HttpError(403, `This account is ${user.status.toLowerCase()}. Please contact the front desk.`);
    issueTokens(res, user.id);
    await audit(user.id, 'auth.login', undefined, req.ip);
    res.json(await getMe(user.id));
  }),
);

router.post(
  '/refresh',
  h(async (req, res) => {
    const token = req.cookies?.[REFRESH_COOKIE];
    if (!token) throw new HttpError(401, 'Please log in to continue');
    let sub: string;
    try {
      sub = verifyRefresh(token).sub;
    } catch {
      clearTokens(res);
      throw new HttpError(401, 'Your session has expired');
    }
    const user = await loadAuthUser(sub);
    if (!user) {
      clearTokens(res);
      throw new HttpError(401, 'Your account is not active');
    }
    issueTokens(res, user.id);
    res.json({ ok: true });
  }),
);

router.post('/logout', (_req, res) => {
  clearTokens(res);
  res.json({ ok: true });
});

router.get(
  '/me',
  authenticate,
  h(async (req, res) => {
    res.json(await getMe(req.user!.id));
  }),
);

const profileSchema = z.object({
  firstName: z.string().trim().min(1, 'First name is required').max(60),
  lastName: z.string().trim().min(1, 'Last name is required').max(60),
  phone: phoneSchema,
  dateOfBirth: z.coerce.date().refine((d) => d <= new Date(), 'Birth date cannot be in the future').optional().nullable().or(z.literal('').transform(() => null)),
  gender: z.string().trim().max(30).optional().nullable(),
  address: z.string().trim().max(500).optional().nullable(),
  emergencyContact: z.string().trim().max(100).optional().nullable(),
  emergencyPhone: phoneSchema.nullable(),
  bio: z.string().trim().max(2000).optional().nullable(),
});

router.put(
  '/me',
  authenticate,
  h(async (req, res) => {
    const { firstName, lastName, phone, bio, ...member } = parse(profileSchema, req.body);
    const u = req.user!;
    await prisma.user.update({ where: { id: u.id }, data: { firstName, lastName, phone: phone ?? null } });
    if (u.memberProfileId) {
      await prisma.memberProfile.update({
        where: { id: u.memberProfileId },
        data: {
          dateOfBirth: member.dateOfBirth ?? null,
          gender: member.gender || null,
          address: member.address || null,
          emergencyContact: member.emergencyContact || null,
          emergencyPhone: member.emergencyPhone || null,
        },
      });
    }
    if (u.staffProfileId && bio !== undefined) {
      await prisma.staffProfile.update({ where: { id: u.staffProfileId }, data: { bio: bio || null } });
    }
    res.json(await getMe(u.id));
  }),
);

router.put(
  '/me/password',
  authenticate,
  h(async (req, res) => {
    const { currentPassword, newPassword } = parse(z.object({ currentPassword: z.string().min(1, 'Current password is required'), newPassword: passwordSchema }), req.body);
    await guardDemoAccount(req.user!.id);
    const user = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.id } });
    if (!(await bcrypt.compare(currentPassword, user.password))) throw badRequest('Current password is incorrect');
    await prisma.user.update({ where: { id: user.id }, data: { password: await bcrypt.hash(newPassword, 10) } });
    await audit(user.id, 'auth.password_change', undefined, req.ip);
    res.json({ ok: true });
  }),
);

router.post(
  '/me/avatar',
  authenticate,
  imageUpload.single('avatar'),
  h(async (req, res) => {
    if (!req.file) throw badRequest('Choose an image to upload');
    const prev = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.id }, select: { avatar: true } });
    await prisma.user.update({ where: { id: req.user!.id }, data: { avatar: publicPath(req.file.filename) } });
    removeUpload(prev.avatar);
    res.json(await getMe(req.user!.id));
  }),
);

export default router;
