import { z } from "zod";

const isSafeImageUrl = (value: string) => {
  try { return ["http:", "https:"].includes(new URL(value).protocol); }
  catch { return false; }
};
const safeImageUrl = z.string().url().refine(isSafeImageUrl, "Use an HTTP or HTTPS image URL.");
export const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}, "Enter a real calendar date.");

export const mealSchema = z.object({
  name: z.string().trim().min(1, "Give this meal a name.").max(120),
  description: z.string().trim().max(1000).optional().default(""),
  category: z.enum(["breakfast", "lunch", "dinner", "snack"]),
  prep_time: z.preprocess(
    (value) => value === "" || value === null || value === undefined ? null : value,
    z.coerce.number().int().min(0).max(1440).nullable(),
  ),
  difficulty: z.enum(["easy", "medium", "hard"]),
  ingredients: z.array(z.object({
    name: z.string().trim().min(1).max(160),
    amount: z.string().trim().max(80).optional(),
    category: z.string().trim().max(80).optional(),
  })).max(100).default([]),
  instructions: z.string().trim().max(8000).optional().default(""),
  notes: z.string().trim().max(2000).optional().default(""),
  image_url: z.union([safeImageUrl, z.literal("")]).optional().default(""),
  tags: z.array(z.string().trim().min(1).max(32)).max(20).default([]),
});

export const planEntrySchema = z.object({
  planned_date: isoDateSchema,
  slot: z.enum(["breakfast", "lunch", "dinner", "snack"]),
  meal_id: z.string().uuid().nullable(),
});

export const bulkPlanSchema = z.object({
  entries: z.array(z.object({
    planned_date: isoDateSchema,
    slot: z.enum(["breakfast", "lunch", "dinner", "snack"]),
    meal_id: z.string().uuid(),
  })).min(1).max(28),
  replaceExisting: z.boolean().optional().default(false),
});

export const shoppingItemSchema = z.object({
  item_name: z.string().trim().min(1).max(160),
  amount: z.string().trim().max(80).optional().default(""),
  category: z.string().trim().max(80).optional().default("Other"),
});

export const cookingHistorySchema = z.object({
  meal_id: z.string().uuid(),
  cooked_on: isoDateSchema.optional(),
  slot: z.enum(["breakfast", "lunch", "dinner", "snack"]).nullable().optional(),
  notes: z.string().trim().max(2000).optional().default(""),
});

export type MealInput = z.infer<typeof mealSchema>;
