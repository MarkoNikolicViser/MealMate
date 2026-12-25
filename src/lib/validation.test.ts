import assert from "node:assert/strict";
import test from "node:test";
import { isoDateSchema, mealSchema, planEntrySchema } from "@/lib/validation";

const validMeal = {
  name: "Bean bowl",
  category: "lunch",
  difficulty: "easy",
  prep_time: null,
  ingredients: [],
  tags: [],
};

test("keeps a blank preparation time optional instead of coercing it to zero", () => {
  const parsed = mealSchema.parse(validMeal);
  assert.equal(parsed.prep_time, null);
});

test("accepts valid ISO calendar dates and rejects impossible dates", () => {
  assert.equal(isoDateSchema.safeParse("2026-12-25").success, true);
  assert.equal(isoDateSchema.safeParse("2026-02-30").success, false);
  assert.equal(planEntrySchema.safeParse({ planned_date: "2026-02-30", slot: "lunch", meal_id: "00000000-0000-4000-8000-000000000001" }).success, false);
});

test("rejects ingredient rows that exceed the database limits", () => {
  assert.equal(mealSchema.safeParse({ ...validMeal, ingredients: Array.from({ length: 101 }, () => ({ name: "Rice" })) }).success, false);
  assert.equal(mealSchema.safeParse({ ...validMeal, ingredients: [{ name: "x".repeat(161) }] }).success, false);
});
