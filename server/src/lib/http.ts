import type { Request, Response, NextFunction, RequestHandler } from 'express';
import { ZodError, type ZodTypeAny, type infer as ZodInfer } from 'zod';
import { Prisma } from '@prisma/client';

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export const badRequest = (msg: string) => new HttpError(400, msg);
export const notFound = (msg = 'Not found') => new HttpError(404, msg);
export const conflict = (msg: string) => new HttpError(409, msg);
export const forbidden = (msg = 'You do not have permission to do that') => new HttpError(403, msg);

/** Request with plain string route params (our routes never use wildcard params). */
export type Req = Request<Record<string, string>>;

// Express 4 does not forward rejected promises, so every async route goes through this.
export const h =
  (fn: (req: Req, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler =>
  (req, res, next) => {
    fn(req as Req, res, next).catch(next);
  };

export const parse = <T extends ZodTypeAny>(schema: T, data: unknown): ZodInfer<T> => schema.parse(data);

export const errorHandler = (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof ZodError) {
    const first = err.issues[0];
    const field = first?.path.join('.');
    return res.status(400).json({
      message: field ? `${field}: ${first.message}` : first?.message ?? 'Invalid input',
      issues: err.issues,
    });
  }
  if (err instanceof HttpError) return res.status(err.status).json({ message: err.message });
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') return res.status(409).json({ message: 'A record with that value already exists' });
    if (err.code === 'P2025') return res.status(404).json({ message: 'Record not found' });
    if (err.code === 'P2003') return res.status(409).json({ message: 'This record is in use and cannot be removed' });
  }
  if (err && typeof err === 'object' && 'code' in err && (err as { code: string }).code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ message: 'File is too large (max 3 MB)' });
  }
  console.error(err);
  res.status(500).json({ message: 'Something went wrong. Please try again.' });
};

export const pageParams = (q: Request['query'], defaultSize = 20) => {
  const page = Math.max(1, Number(q.page) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(q.pageSize) || defaultSize));
  return { page, pageSize, skip: (page - 1) * pageSize, take: pageSize };
};

/** Parse a query date; plain `yyyy-mm-dd` is read as local midnight, not UTC. */
export const day = (v: unknown) => {
  const s = String(v);
  const d = /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(`${s}T00:00:00`) : new Date(s);
  if (isNaN(d.getTime())) throw new HttpError(400, 'Invalid date');
  return d;
};

export const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
