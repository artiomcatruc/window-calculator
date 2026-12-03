import { z } from 'zod';
import { ru } from 'zod/locales';
import { LANGS } from './lang';
import { OPENINGS, WINDOW_TYPE_IDS, WINDOW_TYPES } from './window-types';

// Messages are shown to the user as they are.
z.config(ru());

export const SIZE_LIMITS = {
  width: { min: 300, max: 6000 },
  height: { min: 300, max: 3500 },
} as const;

/** Outside this range the price is still calculated, but the form asks to check the measurement. */
export const TYPICAL_SIZE = {
  width: { min: 400, max: 3000 },
  height: { min: 400, max: 2700 },
} as const;

export const EXTRAS = ['mount', 'demount', 'sill', 'drain', 'slopes', 'net'] as const;
export type Extra = (typeof EXTRAS)[number];

const idSchema = z.string().min(1).max(40);
const baniSchema = z.int().min(0).max(100_000_000);

export const langSchema = z.enum(LANGS);

const localizedName = z.object({
  ru: z.string().trim().min(1).max(120),
  ro: z.string().trim().max(120),
});
const localizedNote = z.object({
  ru: z.string().trim().max(2000),
  ro: z.string().trim().max(2000),
});

/* ---------- window ---------- */

export const windowConfigSchema = z
  .object({
    type: z.enum(WINDOW_TYPE_IDS),
    width: z.int().min(SIZE_LIMITS.width.min).max(SIZE_LIMITS.width.max),
    height: z.int().min(SIZE_LIMITS.height.min).max(SIZE_LIMITS.height.max),
    sashes: z.array(z.enum(OPENINGS)),
    hinge: z.enum(['left', 'right']),
    profileId: idSchema,
    glassId: idSchema,
    colorId: idSchema,
    extras: z.record(z.enum(EXTRAS), z.boolean()),
    qty: z.int().min(1).max(999),
    room: z.string().trim().max(120),
  })
  .superRefine((config, ctx) => {
    const defs = WINDOW_TYPES[config.type].sashes;
    if (config.sashes.length !== defs.length) {
      ctx.addIssue({
        code: 'custom',
        path: ['sashes'],
        message: `Створок должно быть ${defs.length}`,
      });
      return;
    }
    config.sashes.forEach((opening, i) => {
      if (!defs[i]?.openings.includes(opening)) {
        ctx.addIssue({
          code: 'custom',
          path: ['sashes', i],
          message: 'Такое открывание недоступно',
        });
      }
    });
  });
export type WindowConfig = z.infer<typeof windowConfigSchema>;

/* ---------- price list ---------- */

const priceItem = { id: idSchema, name: localizedName, active: z.boolean() };

export const profileSchema = z.object({
  ...priceItem,
  note: localizedNote,
  pricePerM2: baniSchema,
});
export const glassSchema = z.object({
  ...priceItem,
  /** Added to the profile price; negative for glass cheaper than the standard one. */
  pricePerM2: z.int().min(-100_000_000).max(100_000_000),
});
export const colorSchema = z.object({ ...priceItem, percent: z.number().min(0).max(500) });

const hasUniqueIds = (items: { id: string }[]) =>
  new Set(items.map((item) => item.id)).size === items.length;
const hasActive = (items: { active: boolean }[]) => items.some((item) => item.active);

const priceItems = <T extends z.ZodType<{ id: string; active: boolean }>>(item: T) =>
  z
    .array(item)
    .refine(hasUniqueIds, 'Коды не должны повторяться')
    .refine(hasActive, 'Нужна хотя бы одна включённая строка');

export const priceListSchema = z
  .object({
    profiles: priceItems(profileSchema),
    glass: priceItems(glassSchema),
    colors: priceItems(colorSchema),
    /** Per opening sash; `door` is the door part, per piece. */
    hardware: z.object({ turn: baniSchema, tiltTurn: baniSchema, door: baniSchema }),
    /** mount and demount per m², sill, drain and slopes per metre, net per opening sash. */
    extras: z.record(z.enum(EXTRAS), baniSchema),
    terms: z.object({ validDays: z.int().min(1).max(365), note: localizedNote }),
  })
  .superRefine((prices, ctx) => {
    const cheapestProfile = Math.min(...prices.profiles.map((p) => p.pricePerM2));
    prices.glass.forEach((glass, i) => {
      if (cheapestProfile + glass.pricePerM2 < 0) {
        ctx.addIssue({
          code: 'custom',
          path: ['glass', i, 'pricePerM2'],
          message: 'Цена за м² получается отрицательной',
        });
      }
    });
  });
export type PriceList = z.infer<typeof priceListSchema>;
export type Profile = z.infer<typeof profileSchema>;
export type Glass = z.infer<typeof glassSchema>;
export type Color = z.infer<typeof colorSchema>;

/* ---------- offer ---------- */

export const discountSchema = z.int().min(0).max(100);
export const DISCOUNT_PRESETS = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100] as const;

export const OFFER_STATUSES = ['draft', 'sent', 'accepted', 'declined'] as const;
export const offerStatusSchema = z.enum(OFFER_STATUSES);
export type OfferStatus = z.infer<typeof offerStatusSchema>;
