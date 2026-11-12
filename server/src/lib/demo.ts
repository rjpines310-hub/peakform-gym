import prisma from '../config/database';
import { forbidden } from './http';

/** Public demo deployments set DEMO_MODE=true so visitors can't lock everyone else out of the shared accounts. */
export const DEMO_MODE = process.env.DEMO_MODE === 'true';

// Must match the one-click accounts on the login page and server/prisma/seed.ts.
const DEMO_EMAILS = new Set(['admin@activgym.com', 'frontdesk@activgym.com', 'marco@activgym.com', 'member@activgym.com']);

/**
 * Throws if `userId` is a shared demo account and demo mode is on.
 * Pass `newEmail` for profile edits: they stay allowed as long as the email is unchanged.
 */
export const guardDemoAccount = async (userId: string, newEmail?: string) => {
  if (!DEMO_MODE) return;
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
  if (!u || !DEMO_EMAILS.has(u.email)) return;
  if (newEmail !== undefined && newEmail === u.email) return;
  throw forbidden('This is a shared demo account, so its login details, role and status are locked.');
};
