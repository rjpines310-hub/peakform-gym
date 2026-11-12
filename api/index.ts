// Vercel serverless entry: the whole Express API runs as one function, same origin as the site.
import app from '../server/src/index';
import { runMembershipMaintenance } from '../server/src/lib/domain';

const HOUR = 60 * 60 * 1000;
let lastMaintenance = 0;

// There's no long-running process on Vercel, so the hourly membership expiry runs on the first request each hour.
export default async function handler(req: any, res: any) {
  if (Date.now() - lastMaintenance > HOUR) {
    lastMaintenance = Date.now();
    await runMembershipMaintenance().catch((e) => console.error('membership maintenance failed', e));
  }
  return app(req, res);
}
