import path from 'path';
import fs from 'fs';
import multer from 'multer';
import { v4 as uuid } from 'uuid';
import { badRequest } from './http';

// Files shipped with the code (seeded sample images).
export const BUNDLED_UPLOAD_DIR = path.resolve(__dirname, '../../uploads');
// Vercel's filesystem is read-only except /tmp, so new uploads land there (and don't outlive the instance).
export const UPLOAD_DIR = process.env.VERCEL ? '/tmp/uploads' : BUNDLED_UPLOAD_DIR;
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const ALLOWED = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

export const imageUpload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (_req, file, cb) => cb(null, `${uuid()}${path.extname(file.originalname).toLowerCase() || '.png'}`),
  }),
  limits: { fileSize: 3 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED.has(file.mimetype)) cb(null, true);
    else cb(badRequest('Only JPG, PNG, WEBP or GIF images are allowed'));
  },
});

export const publicPath = (filename: string) => `/uploads/${filename}`;

/** Best-effort removal of a previously uploaded file. */
export const removeUpload = (url?: string | null) => {
  if (!url?.startsWith('/uploads/')) return;
  fs.unlink(path.join(UPLOAD_DIR, path.basename(url)), () => undefined);
};
