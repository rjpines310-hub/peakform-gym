import { Router } from 'express';
import prisma from '../config/database';
import { h } from '../lib/http';

/** Product catalogue for the website's Shop page (public, prices included). */
export const publicShopRouter = Router();

publicShopRouter.get(
  '/products',
  h(async (_req, res) => {
    const products = await prisma.product.findMany({
      where: { isActive: true },
      select: { id: true, name: true, description: true, category: true, price: true, image: true, stock: true },
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
    });
    // Expose availability, not exact stock counts.
    res.json(products.map(({ stock, ...p }) => ({ ...p, inStock: stock > 0 })));
  }),
);
