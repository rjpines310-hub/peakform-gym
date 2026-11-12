import { Router } from 'express';
import { z } from 'zod';
import prisma from '../config/database';
import { h, parse, notFound, badRequest } from '../lib/http';
import { requirePermission } from '../middleware/auth';
import { audit } from '../lib/domain';
import { imageUpload, publicPath, removeUpload } from '../lib/upload';

const order = [{ sortOrder: 'asc' as const }, { createdAt: 'desc' as const }];

// ---------- public ----------

export const publicGalleryRouter = Router();

publicGalleryRouter.get(
  '/gallery',
  h(async (_req, res) => {
    const images = await prisma.galleryImage.findMany({
      where: { isPublished: true },
      select: { id: true, url: true, caption: true, category: true },
      orderBy: order,
    });
    res.json(images);
  }),
);

// ---------- admin (mounted under /api/admin, which already requires a staff login) ----------

export const adminGalleryRouter = Router();
adminGalleryRouter.use('/gallery', requirePermission('content.manage'));

const meta = z.object({
  caption: z.string().trim().max(200).optional().nullable().transform((v) => v || null),
  category: z.string().trim().min(1, 'Category is required').max(40).default('Facility'),
  isPublished: z.boolean().optional(),
});

/** New images go after the current last one. */
const nextOrder = async () => ((await prisma.galleryImage.aggregate({ _max: { sortOrder: true } }))._max.sortOrder ?? -1) + 1;

adminGalleryRouter.get(
  '/gallery',
  h(async (_req, res) => {
    res.json(await prisma.galleryImage.findMany({ orderBy: order }));
  }),
);

adminGalleryRouter.post(
  '/gallery',
  imageUpload.array('images', 12),
  h(async (req, res) => {
    const files = (req.files as Express.Multer.File[] | undefined) ?? [];
    if (!files.length) throw badRequest('Choose at least one image to upload');
    const { caption, category } = parse(meta, req.body);
    let sortOrder = await nextOrder();
    const created = await prisma.$transaction(
      files.map((f) => prisma.galleryImage.create({ data: { url: publicPath(f.filename), caption, category, sortOrder: sortOrder++ } })),
    );
    await audit(req.user!.id, 'gallery.upload', { count: created.length, category }, req.ip);
    res.status(201).json(created);
  }),
);

adminGalleryRouter.post(
  '/gallery/url',
  h(async (req, res) => {
    const { url, caption, category } = parse(
      meta.extend({ url: z.string().trim().url('Enter a full image URL (https://…)').refine((u) => /^https:\/\//i.test(u), 'Image URL must start with https://') }),
      req.body,
    );
    const image = await prisma.galleryImage.create({ data: { url, caption, category, sortOrder: await nextOrder() } });
    await audit(req.user!.id, 'gallery.add_url', { id: image.id }, req.ip);
    res.status(201).json(image);
  }),
);

adminGalleryRouter.put(
  '/gallery/:id',
  h(async (req, res) => {
    const data = parse(meta.partial(), req.body);
    const image = await prisma.galleryImage.update({ where: { id: req.params.id }, data });
    res.json(image);
  }),
);

adminGalleryRouter.post(
  '/gallery/reorder',
  h(async (req, res) => {
    const { ids } = parse(z.object({ ids: z.array(z.string().uuid()).min(1).max(500) }), req.body);
    await prisma.$transaction(ids.map((id, i) => prisma.galleryImage.updateMany({ where: { id }, data: { sortOrder: i } })));
    res.json({ ok: true });
  }),
);

adminGalleryRouter.delete(
  '/gallery/:id',
  h(async (req, res) => {
    const image = await prisma.galleryImage.findUnique({ where: { id: req.params.id } });
    if (!image) throw notFound('Image not found');
    await prisma.galleryImage.delete({ where: { id: image.id } });
    removeUpload(image.url); // only deletes files we stored; external URLs are left alone
    await audit(req.user!.id, 'gallery.delete', { id: image.id }, req.ip);
    res.json({ ok: true });
  }),
);
