import { z } from 'zod';
import { ru } from 'zod/locales';
import { LANGS } from './lang';
import { type Cell, designProblems, FILLS, SPLIT_DIRS } from './design';
import { OPENINGS, PARTS, partRange, WINDOW_TYPE_IDS, WINDOW_TYPES } from './window-types';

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

/** How a row of works and extras is counted: per metre, per m², per piece or a percent. */
export const WORK_UNITS = ['m', 'm2', 'pcs', 'percent'] as const;
export type WorkUnit = (typeof WORK_UNITS)[number];

export const HARDWARE = ['turn', 'tiltTurn', 'door'] as const;
export type Hardware = (typeof HARDWARE)[number];

/** Fittings and built-in works: rows that every price list has. */
export const BUILTIN_ROWS = [...HARDWARE, ...EXTRAS] as const;
export type BuiltinRow = (typeof BUILTIN_ROWS)[number];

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

export const DOOR_BOTTOMS = ['glass', 'sandwich'] as const;
export const THRESHOLDS = ['standard', 'aluminium'] as const;

/** Shown in the form and in its messages. */
export const PART_NAMES = {
  doorWidth: 'Ширина двери',
  transomHeight: 'Высота фрамуги',
  sideWidth: 'Ширина вставки',
  bottomHeight: 'Высота низа двери',
} as const;

const MAX_CELLS = 60;

const cellSchema: z.ZodType<Cell> = z.lazy(() =>
  z.object({
    opening: z.enum(OPENINGS),
    hinge: z.enum(['left', 'right']),
    door: z.boolean(),
    fill: z.enum(FILLS),
    split: z
      .object({
        dir: z.enum(SPLIT_DIRS),
        parts: z
          .array(
            z.object({
              size: z.int().min(1).max(SIZE_LIMITS.width.max).nullable(),
              cell: cellSchema,
            }),
          )
          .min(2)
          .max(12),
      })
      .nullable(),
  }),
);

const countCells = (cell: Cell): number =>
  1 + (cell.split?.parts.reduce((sum, part) => sum + countCells(part.cell), 0) ?? 0);

/** A product drawn in the constructor. */
export const designSchema = cellSchema.refine(
  (cell) => countCells(cell) <= MAX_CELLS,
  `Не больше ${MAX_CELLS} частей в одном изделии`,
);

const partSchema = z.int().min(0).max(SIZE_LIMITS.width.max).optional();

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
    /** Chosen own rows of the price list. Missing in positions made before they existed. */
    works: z.array(idSchema).max(100).optional(),
    /** Doors only; missing means a glass bottom and an ordinary threshold. */
    doorBottom: z.enum(DOOR_BOTTOMS).optional(),
    threshold: z.enum(THRESHOLDS).optional(),
    /** Sizes of parts entered by hand; a missing one takes the usual proportion. */
    doorWidth: partSchema,
    transomHeight: partSchema,
    sideWidth: partSchema,
    bottomHeight: partSchema,
    /** Only for a product drawn in the constructor. */
    design: designSchema.optional(),
    qty: z.int().min(1).max(999),
    room: z.string().trim().max(120),
  })
  .superRefine((config, ctx) => {
    if (config.type === 'custom') {
      const problems = config.design
        ? designProblems(config.design, config.width, config.height)
        : ['Нет эскиза изделия'];
      for (const message of problems) ctx.addIssue({ code: 'custom', path: ['design'], message });
    }
    for (const part of PARTS) {
      if (config[part] === undefined || !WINDOW_TYPES[config.type].parts.includes(part)) continue;
      const { min, max } = partRange(config, part);
      if (config[part] < min || config[part] > max) {
        ctx.addIssue({
          code: 'custom',
          path: [part],
          message: `${PART_NAMES[part]}: от ${min} до ${max} мм`,
        });
      }
    }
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

/**
 * Per running metre. An impost is priced as the frame it stands in, a threshold by the width
 * of the door. The sandwich panel of a door bottom is per m².
 */
export const profileSchema = z.object({
  ...priceItem,
  note: localizedNote,
  frame: baniSchema,
  sash: baniSchema,
  doorFrame: baniSchema,
  doorSash: baniSchema,
  bead: baniSchema,
  threshold: baniSchema,
  aluminiumThreshold: baniSchema,
  sandwich: baniSchema,
});
export const glassSchema = z.object({
  ...priceItem,
  /** Per m² of each glass unit; a smaller one than 0.3 m² is counted as 0.3 m². */
  pricePerM2: baniSchema,
});
export const colorSchema = z.object({
  ...priceItem,
  percent: z.number().min(0).max(500),
  /** Shade of the profile on the sketch, as #rrggbb. Price lists saved before it draw white. */
  hex: z
    .string()
    .regex(/^#[0-9a-f]{6}$/i, 'Оттенок в виде #rrggbb')
    .optional(),
});
export const workSchema = z.object({
  ...priceItem,
  unit: z.enum(WORK_UNITS),
  /** In hundredths: bani, or hundredths of a percent when the unit is a percent. */
  price: baniSchema,
});

const hasUniqueIds = (items: { id: string }[]) =>
  new Set(items.map((item) => item.id)).size === items.length;
const hasActive = (items: { active: boolean }[]) => items.some((item) => item.active);

const priceItems = <T extends z.ZodType<{ id: string; active: boolean }>>(item: T) =>
  z
    .array(item)
    .refine(hasUniqueIds, 'Коды не должны повторяться')
    .refine(hasActive, 'Нужна хотя бы одна включённая строка');

export const priceListSchema = z.object({
  profiles: priceItems(profileSchema),
  glass: priceItems(glassSchema),
  colors: priceItems(colorSchema),
  /** Per opening sash; `door` is the door part, per piece. */
  hardware: z.object({ turn: baniSchema, tiltTurn: baniSchema, door: baniSchema }),
  /** Built-in rows: price of one unit, or hundredths of a percent. */
  extras: z.record(z.enum(EXTRAS), baniSchema),
  /** Name, unit and visibility of fittings and built-in rows; a missing one is the usual one. */
  rows: z
    .partialRecord(
      z.enum(BUILTIN_ROWS),
      z.object({ name: localizedName, unit: z.enum(WORK_UNITS), active: z.boolean() }),
    )
    .optional(),
  /** Own rows of works and extras. Missing in price lists saved before they existed. */
  works: z.array(workSchema).refine(hasUniqueIds, 'Коды не должны повторяться').optional(),
  terms: z.object({ validDays: z.int().min(1).max(365), note: localizedNote }),
});
export type PriceList = z.infer<typeof priceListSchema>;
export type Profile = z.infer<typeof profileSchema>;
export type Glass = z.infer<typeof glassSchema>;
export type Color = z.infer<typeof colorSchema>;
export type Work = z.infer<typeof workSchema>;

/* ---------- offer ---------- */

export const discountSchema = z.int().min(0).max(100);
export const DISCOUNT_PRESETS = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100] as const;

export const OFFER_STATUSES = ['draft', 'sent', 'accepted', 'declined'] as const;
export const offerStatusSchema = z.enum(OFFER_STATUSES);
export type OfferStatus = z.infer<typeof offerStatusSchema>;
