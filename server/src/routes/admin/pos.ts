import { Router } from 'express';
import { z } from 'zod';
import { addDays } from 'date-fns';
import type { Prisma } from '@prisma/client';
import prisma from '../../config/database';
import { h, parse, notFound, conflict, badRequest, pageParams, str, day, HttpError } from '../../lib/http';
import { requirePermission } from '../../middleware/auth';
import { audit } from '../../lib/domain';
import { imageUpload, publicPath, removeUpload } from '../../lib/upload';

const router = Router();

const productSchema = z.object({
  name: z.string().trim().min(1, 'Product name is required').max(100),
  description: z.string().trim().max(1000).optional().nullable(),
  price: z.coerce.number().min(0, 'Price cannot be negative').max(1_000_000),
  category: z.string().trim().min(1, 'Category is required').max(50),
  stock: z.coerce.number().int().min(0, 'Stock cannot be negative').max(1_000_000),
  lowStockThreshold: z.coerce.number().int().min(0).max(100000).default(5),
  isActive: z.boolean().default(true),
});

router.get(
  '/products',
  requirePermission('pos.use'),
  h(async (req, res) => {
    const search = str(req.query.search);
    const where: Prisma.ProductWhereInput = {
      ...(req.query.active === 'true' ? { isActive: true } : {}),
      ...(search ? { OR: [{ name: { contains: search } }, { category: { contains: search } }] } : {}),
    };
    res.json(await prisma.product.findMany({ where, orderBy: [{ isActive: 'desc' }, { category: 'asc' }, { name: 'asc' }] }));
  }),
);

router.post(
  '/products',
  requirePermission('inventory.manage'),
  h(async (req, res) => {
    const p = await prisma.product.create({ data: parse(productSchema, req.body) });
    await audit(req.user!.id, 'product.create', { productId: p.id, name: p.name }, req.ip);
    res.status(201).json(p);
  }),
);

router.put(
  '/products/:id',
  requirePermission('inventory.manage'),
  h(async (req, res) => {
    const before = await prisma.product.findUnique({ where: { id: req.params.id } });
    if (!before) throw notFound('Product not found');
    const p = await prisma.product.update({ where: { id: before.id }, data: parse(productSchema, req.body) });
    await audit(req.user!.id, 'product.update', { productId: p.id, stock: [before.stock, p.stock] }, req.ip);
    res.json(p);
  }),
);

router.post(
  '/products/:id/restock',
  requirePermission('inventory.manage'),
  h(async (req, res) => {
    const { quantity, note } = parse(
      z.object({ quantity: z.coerce.number().int().refine((n) => n !== 0, 'Quantity cannot be zero').refine((n) => Math.abs(n) <= 100000, 'Too large'), note: z.string().trim().max(200).optional() }),
      req.body,
    );
    const p = await prisma.product.findUnique({ where: { id: req.params.id } });
    if (!p) throw notFound('Product not found');
    if (p.stock + quantity < 0) throw badRequest(`Only ${p.stock} in stock`);
    const updated = await prisma.product.update({ where: { id: p.id }, data: { stock: { increment: quantity } } });
    await audit(req.user!.id, quantity > 0 ? 'inventory.restock' : 'inventory.adjust', { productId: p.id, quantity, note }, req.ip);
    res.json(updated);
  }),
);

// Upload (multipart "image") or, with no file, remove the product photo.
router.post(
  '/products/:id/image',
  requirePermission('inventory.manage'),
  imageUpload.single('image'),
  h(async (req, res) => {
    const p = await prisma.product.findUnique({ where: { id: req.params.id } });
    if (!p) throw notFound('Product not found');
    const image = req.file ? publicPath(req.file.filename) : null;
    const updated = await prisma.product.update({ where: { id: p.id }, data: { image } });
    removeUpload(p.image);
    await audit(req.user!.id, image ? 'product.image' : 'product.image_remove', { productId: p.id }, req.ip);
    res.json(updated);
  }),
);

router.delete(
  '/products/:id',
  requirePermission('inventory.manage'),
  h(async (req, res) => {
    const sold = await prisma.pOSTransactionItem.count({ where: { productId: req.params.id } });
    if (sold) {
      await prisma.product.update({ where: { id: req.params.id }, data: { isActive: false } });
      return res.json({ archived: true, message: 'Product has sales history, so it was hidden instead of deleted.' });
    }
    await prisma.product.delete({ where: { id: req.params.id } });
    await audit(req.user!.id, 'product.delete', { productId: req.params.id }, req.ip);
    res.json({ deleted: true });
  }),
);

router.post(
  '/pos/checkout',
  requirePermission('pos.use'),
  h(async (req, res) => {
    const { items, method, notes } = parse(
      z.object({
        items: z.array(z.object({ productId: z.string().uuid(), quantity: z.coerce.number().int().min(1).max(1000) })).min(1, 'Cart is empty'),
        method: z.enum(['CASH', 'GCASH', 'MAYA', 'BANK_TRANSFER', 'ONLINE']),
        notes: z.string().trim().max(500).optional(),
      }),
      req.body,
    );
    const merged = new Map<string, number>();
    items.forEach((i) => merged.set(i.productId, (merged.get(i.productId) ?? 0) + i.quantity));
    const tx = await prisma.$transaction(async (db) => {
      const products = await db.product.findMany({ where: { id: { in: [...merged.keys()] } } });
      let total = 0;
      const lines = [...merged].map(([productId, quantity]) => {
        const p = products.find((x) => x.id === productId);
        if (!p || !p.isActive) throw notFound('A product in the cart is no longer available');
        total += Number(p.price) * quantity;
        return { productId, quantity, price: p.price, name: p.name };
      });
      for (const l of lines) {
        // Conditional decrement guards against overselling under concurrent checkouts.
        const { count } = await db.product.updateMany({ where: { id: l.productId, stock: { gte: l.quantity } }, data: { stock: { decrement: l.quantity } } });
        if (!count) {
          const p = await db.product.findUnique({ where: { id: l.productId } });
          throw new HttpError(409, `Not enough stock for ${l.name} (${p?.stock ?? 0} left)`);
        }
      }
      return db.pOSTransaction.create({
        data: { totalAmount: Math.round(total * 100) / 100, method, notes, items: { create: lines.map(({ name: _n, ...l }) => l) } },
        include: { items: { include: { product: true } } },
      });
    });
    await audit(req.user!.id, 'pos.sale', { transactionId: tx.id, total: tx.totalAmount }, req.ip);
    res.status(201).json(tx);
  }),
);

router.get(
  '/pos/transactions',
  requirePermission('pos.use'),
  h(async (req, res) => {
    const { skip, take, page, pageSize } = pageParams(req.query);
    const where: Prisma.POSTransactionWhereInput =
      req.query.from || req.query.to
        ? { createdAt: { ...(req.query.from ? { gte: day(req.query.from) } : {}), ...(req.query.to ? { lt: addDays(day(req.query.to), 1) } : {}) } }
        : {};
    const [total, items, sum] = await Promise.all([
      prisma.pOSTransaction.count({ where }),
      prisma.pOSTransaction.findMany({ where, include: { items: { include: { product: true } } }, orderBy: { createdAt: 'desc' }, skip, take }),
      prisma.pOSTransaction.aggregate({ where: { ...where, status: 'PAID' }, _sum: { totalAmount: true } }),
    ]);
    res.json({ total, page, pageSize, items, revenue: Number(sum._sum.totalAmount ?? 0) });
  }),
);

router.post(
  '/pos/transactions/:id/refund',
  requirePermission('payments.refund'),
  h(async (req, res) => {
    const t = await prisma.pOSTransaction.findUnique({ where: { id: req.params.id }, include: { items: true } });
    if (!t) throw notFound('Transaction not found');
    if (t.status !== 'PAID') throw conflict('Only paid sales can be refunded');
    await prisma.$transaction([
      prisma.pOSTransaction.update({ where: { id: t.id }, data: { status: 'REFUNDED' } }),
      ...t.items.map((i) => prisma.product.update({ where: { id: i.productId }, data: { stock: { increment: i.quantity } } })),
    ]);
    await audit(req.user!.id, 'pos.refund', { transactionId: t.id }, req.ip);
    res.json({ ok: true });
  }),
);

export default router;
