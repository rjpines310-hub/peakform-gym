import { Router } from 'express';
import prisma from '../config/database';
import { h } from '../lib/http';
import { authenticate } from '../middleware/auth';

const router = Router();
router.use(authenticate);

router.get(
  '/',
  h(async (req, res) => {
    const [items, unread] = await Promise.all([
      prisma.notification.findMany({ where: { userId: req.user!.id }, orderBy: { createdAt: 'desc' }, take: 50 }),
      prisma.notification.count({ where: { userId: req.user!.id, isRead: false } }),
    ]);
    res.json({ items, unread });
  }),
);

router.post(
  '/read-all',
  h(async (req, res) => {
    await prisma.notification.updateMany({ where: { userId: req.user!.id, isRead: false }, data: { isRead: true } });
    res.json({ ok: true });
  }),
);

router.post(
  '/:id/read',
  h(async (req, res) => {
    await prisma.notification.updateMany({ where: { id: req.params.id, userId: req.user!.id }, data: { isRead: true } });
    res.json({ ok: true });
  }),
);

router.delete(
  '/:id',
  h(async (req, res) => {
    await prisma.notification.deleteMany({ where: { id: req.params.id, userId: req.user!.id } });
    res.json({ ok: true });
  }),
);

export default router;
