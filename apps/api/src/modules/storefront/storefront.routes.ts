import { Router } from 'express';
import { z } from 'zod';
import { PORTALS } from '@gso/shared';
import {
  cartItemInputSchema,
  comboBuilderInputSchema,
  confirmCustomQuoteOrderSchema,
  createCustomQuoteSchema,
  customerAddressInputSchema,
  giftFinderInputSchema,
  onlineCheckoutSchema,
  reminderEventInputSchema,
  updateCustomerProfileSchema,
  uploadCustomQuoteImageSchema,
  upsertProductReviewSchema,
  uuidSchema,
} from '@gso/validations';
import { authenticate, requirePortal } from '../../middleware/auth.js';
import { validateRequest } from '../../middleware/validate.js';
import { OrdersService } from '../orders/orders.service.js';
import { ComboBuilderService } from './combo-builder.service.js';
import { CustomQuotesService } from './custom-quotes.service.js';
import { GiftFinderService } from './gift-finder.service.js';
import { SamplesService } from './samples.service.js';
import { StorefrontService } from './storefront.service.js';

export const storefrontRouter: Router = Router();

// Public browsing & order tracking
storefrontRouter.post(
  '/availability',
  validateRequest({ body: z.object({ variantIds: z.array(uuidSchema).min(1).max(100) }) }),
  async (req, res, next) => {
    try {
      const data = await StorefrontService.checkAvailability(req.body.variantIds);
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

storefrontRouter.get('/products/:slug', async (req, res, next) => {
  try {
    const data = await StorefrontService.getProductBySlug(String(req.params.slug));
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

storefrontRouter.get('/samples', async (_req, res, next) => {
  try {
    const data = await SamplesService.listPublicSamples();
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

storefrontRouter.post(
  '/gift-finder',
  validateRequest({ body: giftFinderInputSchema }),
  async (req, res, next) => {
    try {
      const data = await GiftFinderService.recommend(req.body);
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

storefrontRouter.post(
  '/combo-builder',
  validateRequest({ body: comboBuilderInputSchema }),
  async (req, res, next) => {
    try {
      const data = await ComboBuilderService.buildCombo(req.body);
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

storefrontRouter.get('/track/:orderNumber', async (req, res, next) => {
  try {
    let viewerUserId: string | undefined;
    if (req.header('authorization')?.startsWith('Bearer ')) {
      await new Promise<void>((resolve) => {
        authenticate(req, res, () => {
          viewerUserId = req.auth?.sub;
          resolve();
        });
      });
    }
    const phone = typeof req.query.phone === 'string' ? req.query.phone : undefined;
    const data = await StorefrontService.trackOrder(String(req.params.orderNumber), phone, viewerUserId);
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

storefrontRouter.get('/track/:orderNumber/invoice.pdf', async (req, res, next) => {
  try {
    let viewerUserId: string | undefined;
    if (req.header('authorization')?.startsWith('Bearer ')) {
      await new Promise<void>((resolve) => {
        authenticate(req, res, () => {
          viewerUserId = req.auth?.sub;
          resolve();
        });
      });
    }
    const phone = typeof req.query.phone === 'string' ? req.query.phone : undefined;
    const order = await StorefrontService.trackOrder(String(req.params.orderNumber), phone, viewerUserId);
    const pdf = await OrdersService.getInvoicePdfBuffer(order.id);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `inline; filename="bill-${order.orderNumber}.pdf"`,
    );
    res.status(200).send(pdf);
  } catch (err) {
    next(err);
  }
});

storefrontRouter.post(
  '/cart/items',
  validateRequest({ body: cartItemInputSchema }),
  async (req, res, next) => {
    try {
      const guestToken = req.header('x-guest-token') ?? undefined;
      const data = await StorefrontService.addToCart({ guestToken }, req.body);
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

// Authenticated customer endpoints (Sign-in / Registration required before ordering)
storefrontRouter.use(authenticate, requirePortal(PORTALS.STOREFRONT));

storefrontRouter.post(
  '/checkout',
  validateRequest({ body: onlineCheckoutSchema }),
  async (req, res, next) => {
    try {
      const order = await StorefrontService.checkout(req.body, req.auth!.sub);
      res.status(201).json({ success: true, data: order });
    } catch (err) {
      next(err);
    }
  }
);

const listCustomerOrdersQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).optional(),
  page: z.coerce.number().int().min(1).optional(),
  cursor: uuidSchema.optional(),
});

storefrontRouter.get(
  '/orders',
  validateRequest({ query: listCustomerOrdersQuerySchema }),
  async (req, res, next) => {
    try {
      const q = req.query as unknown as z.infer<typeof listCustomerOrdersQuerySchema>;
      if (q.limit !== undefined || q.cursor !== undefined || q.page !== undefined) {
        const result = await StorefrontService.listCustomerOrdersPaginated(req.auth!.sub, {
          limit: q.limit,
          cursor: q.cursor,
          page: q.page,
        });
        res.status(200).json({ success: true, data: result.items, meta: result.meta });
        return;
      }
      const data = await StorefrontService.listCustomerOrders(req.auth!.sub);
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

storefrontRouter.get('/wishlist', async (req, res, next) => {
  try {
    const data = await StorefrontService.listWishlist(req.auth!.sub);
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

storefrontRouter.post(
  '/wishlist/:variantId',
  validateRequest({ params: z.object({ variantId: uuidSchema }) }),
  async (req, res, next) => {
    try {
      const data = await StorefrontService.toggleWishlist(req.auth!.sub, String(req.params.variantId));
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

storefrontRouter.get('/addresses', async (req, res, next) => {
  try {
    const data = await StorefrontService.listAddresses(req.auth!.sub);
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

storefrontRouter.post(
  '/addresses',
  validateRequest({ body: customerAddressInputSchema }),
  async (req, res, next) => {
    try {
      const data = await StorefrontService.createAddress(req.auth!.sub, req.body);
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

storefrontRouter.patch(
  '/addresses/:id/default',
  validateRequest({ params: z.object({ id: uuidSchema }) }),
  async (req, res, next) => {
    try {
      const data = await StorefrontService.setDefaultAddress(req.auth!.sub, String(req.params.id));
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

storefrontRouter.delete(
  '/addresses/:id',
  validateRequest({ params: z.object({ id: uuidSchema }) }),
  async (req, res, next) => {
    try {
      const data = await StorefrontService.deleteAddress(req.auth!.sub, String(req.params.id));
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

storefrontRouter.get('/profile', async (req, res, next) => {
  try {
    const data = await StorefrontService.getProfile(req.auth!.sub);
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

storefrontRouter.patch(
  '/profile',
  validateRequest({ body: updateCustomerProfileSchema }),
  async (req, res, next) => {
    try {
      const data = await StorefrontService.updateProfile(req.auth!.sub, req.body);
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

storefrontRouter.get('/reviews', async (req, res, next) => {
  try {
    const data = await StorefrontService.listCustomerReviews(req.auth!.sub);
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

storefrontRouter.post(
  '/reviews',
  validateRequest({ body: upsertProductReviewSchema }),
  async (req, res, next) => {
    try {
      const data = await StorefrontService.upsertReview(req.auth!.sub, req.body);
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

storefrontRouter.get('/reminders', async (req, res, next) => {
  try {
    const data = await StorefrontService.listReminders(req.auth!.sub);
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

storefrontRouter.post(
  '/reminders',
  validateRequest({ body: reminderEventInputSchema }),
  async (req, res, next) => {
    try {
      const data = await StorefrontService.createReminder(req.auth!.sub, req.body);
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

storefrontRouter.delete(
  '/reminders/:id',
  validateRequest({ params: z.object({ id: uuidSchema }) }),
  async (req, res, next) => {
    try {
      const data = await StorefrontService.deleteReminder(req.auth!.sub, String(req.params.id));
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

storefrontRouter.post(
  '/custom-quotes/upload',
  validateRequest({ body: uploadCustomQuoteImageSchema }),
  async (req, res, next) => {
    try {
      const originUrl = `${req.protocol}://${req.get('host') ?? 'localhost:4000'}`;
      const data = await CustomQuotesService.saveReferenceImage(req.body.dataUrl, originUrl);
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

storefrontRouter.get('/custom-quotes', async (req, res, next) => {
  try {
    const data = await CustomQuotesService.listCustomerQuotes(req.auth!.sub);
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

storefrontRouter.post(
  '/custom-quotes',
  validateRequest({ body: createCustomQuoteSchema }),
  async (req, res, next) => {
    try {
      const data = await CustomQuotesService.createQuoteRequest(req.auth!.sub, req.body);
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

storefrontRouter.post(
  '/custom-quotes/:id/confirm-order',
  validateRequest({ params: z.object({ id: uuidSchema }), body: confirmCustomQuoteOrderSchema }),
  async (req, res, next) => {
    try {
      const data = await CustomQuotesService.confirmApprovedQuoteOrder(
        req.auth!.sub,
        String(req.params.id),
        req.body
      );
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);
