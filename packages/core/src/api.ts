import { z } from 'zod';
import {
  discountSchema,
  langSchema,
  offerStatusSchema,
  priceListSchema,
  windowConfigSchema,
} from './schemas';

/** Request and response shapes shared by the web app and the API. */

export const idParamSchema = z.object({ id: z.string().min(1).max(64) });

/* ---------- clients ---------- */

export const clientInputSchema = z.object({
  name: z.string().trim().min(1, 'Укажите имя клиента').max(160),
  phone: z.string().trim().max(40),
  address: z.string().trim().max(300),
  note: z.string().trim().max(2000),
  lang: langSchema,
});
export type ClientInput = z.infer<typeof clientInputSchema>;

export const clientSchema = clientInputSchema.extend({
  id: z.string(),
  createdAt: z.string(),
  deletedAt: z.string().nullable(),
  offersCount: z.number(),
});
export type Client = z.infer<typeof clientSchema>;

/* ---------- offers ---------- */

export const offerClientSchema = z.object({
  name: z.string(),
  phone: z.string(),
  address: z.string(),
});

const priceLineSchema = z.object({
  key: z.enum([
    'base',
    'frame',
    'impost',
    'sash',
    'doorFrame',
    'doorSash',
    'threshold',
    'bead',
    'glass',
    'sandwich',
    'fittings',
    'color',
    'mount',
    'demount',
    'sill',
    'drain',
    'slopes',
    'net',
    'work',
  ]),
  name: z.object({ ru: z.string(), ro: z.string() }).optional(),
  qty: z.number(),
  unit: z.enum(['m2', 'm', 'pcs', 'percent']),
  rate: z.number().nullable(),
  amount: z.int(),
});

export const offerItemSchema = z.object({
  id: z.string().min(1).max(64),
  config: windowConfigSchema,
  lines: z.array(priceLineSchema),
  unitPrice: z.int(),
  total: z.int(),
});

const itemInputsSchema = z
  .array(z.object({ id: z.string().min(1).max(64), config: windowConfigSchema }))
  .min(1)
  .max(100)
  .refine(
    (items) => new Set(items.map((item) => item.id)).size === items.length,
    'Позиции не должны повторяться',
  );

/** The browser sends what was chosen; the server counts the money itself. */
export const offerInputSchema = z.object({
  clientId: z.string().min(1).max(64),
  lang: langSchema,
  discountPct: discountSchema,
  items: itemInputsSchema,
  /** Total shown on the screen. If the server gets another one, nothing is saved. */
  expectedTotal: z.int(),
});
export type OfferInput = z.infer<typeof offerInputSchema>;

export const offerUpdateSchema = offerInputSchema.extend({
  /** Price everything again with the current price list. */
  reprice: z.boolean(),
});
export type OfferUpdate = z.infer<typeof offerUpdateSchema>;

export const offerPatchSchema = z
  .object({ status: offerStatusSchema, lang: langSchema })
  .partial()
  .refine((patch) => Object.keys(patch).length > 0, 'Нечего менять');
export type OfferPatch = z.infer<typeof offerPatchSchema>;

export const offerSummarySchema = z.object({
  id: z.string(),
  number: z.string(),
  date: z.string(),
  status: offerStatusSchema,
  lang: langSchema,
  clientId: z.string(),
  client: offerClientSchema,
  itemsCount: z.number(),
  discountPct: z.number(),
  subtotal: z.int(),
  discount: z.int(),
  total: z.int(),
  deletedAt: z.string().nullable(),
});
export type OfferSummary = z.infer<typeof offerSummarySchema>;

export const offerSchema = offerSummarySchema.extend({
  items: z.array(offerItemSchema),
  /** The price list this offer was counted with. */
  prices: priceListSchema,
});
export type Offer = z.infer<typeof offerSchema>;

/* ---------- prices and backup ---------- */

export const pricesResponseSchema = z.object({ prices: priceListSchema, updatedAt: z.string() });
export type PricesResponse = z.infer<typeof pricesResponseSchema>;

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const isoDateTime = z.iso.datetime();

export const backupSchema = z.object({
  version: z.literal(1),
  exportedAt: isoDateTime,
  prices: priceListSchema,
  clients: z.array(
    clientInputSchema.extend({
      id: z.string().min(1).max(64),
      createdAt: isoDateTime,
      deletedAt: isoDateTime.nullable(),
    }),
  ),
  offers: z.array(
    z.object({
      id: z.string().min(1).max(64),
      number: z.string().regex(/^\d{4}-\d{3,}$/),
      date: isoDate,
      status: offerStatusSchema,
      lang: langSchema,
      clientId: z.string().min(1).max(64),
      client: offerClientSchema,
      discountPct: discountSchema,
      subtotal: z.int(),
      discount: z.int(),
      total: z.int(),
      items: z.array(offerItemSchema),
      prices: priceListSchema,
      createdAt: isoDateTime,
      deletedAt: isoDateTime.nullable(),
    }),
  ),
});
export type Backup = z.infer<typeof backupSchema>;

export interface BackupStatus {
  /** Last good copy of the database, null if there has been none. */
  lastAt: string | null;
  /** No good copy for more than two days. */
  stale: boolean;
}

/* ---------- errors ---------- */

export const API_ERROR_CODES = [
  'validation',
  'not_found',
  'forbidden_origin',
  'price_changed',
  'unknown_price_item',
  'client_deleted',
  'too_expensive',
  'conflict',
  'internal',
] as const;
export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

export interface ApiErrorBody {
  error: { code: ApiErrorCode; message: string };
}
