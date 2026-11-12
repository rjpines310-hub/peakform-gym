import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import dotenv from 'dotenv';
import authRoutes from './routes/auth';
import publicRoutes from './routes/public';
import memberRoutes from './routes/member';
import notificationRoutes from './routes/notifications';
import adminRoutes from './routes/admin';
import { publicShopRouter } from './routes/shop';
import { publicGalleryRouter } from './routes/gallery';
import { errorHandler } from './lib/http';
import { runMembershipMaintenance } from './lib/domain';
import { BUNDLED_UPLOAD_DIR, UPLOAD_DIR } from './lib/upload';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

// Vercel puts one proxy in front of the function; locally only the Vite proxy (loopback) does.
app.set('trust proxy', process.env.VERCEL ? 1 : 'loopback');
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({
  origin: process.env.CLIENT_URL || 'http://localhost:5173',
  credentials: true
}));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '7d' }));
if (BUNDLED_UPLOAD_DIR !== UPLOAD_DIR) app.use('/uploads', express.static(BUNDLED_UPLOAD_DIR, { maxAge: '7d' }));

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'Gym API is running' });
});

app.use('/api/auth', authRoutes);
app.use('/api/public', publicRoutes);
app.use('/api/public', publicShopRouter);
app.use('/api/public', publicGalleryRouter);
app.use('/api/member', memberRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api', (req, res) => {
  res.status(404).json({ message: 'Endpoint not found' });
});
app.use(errorHandler);

const maintain = () => runMembershipMaintenance().catch((e) => console.error('membership maintenance failed', e));

if (require.main === module) {
  app.listen(PORT, () => {
    console.log('Server running on port ' + PORT);
    maintain();
    setInterval(maintain, 60 * 60 * 1000);
  });
}

export default app;
