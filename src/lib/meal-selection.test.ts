import assert from "node:assert/strict";
import test from "node:test";
import type { CookingHistoryEntry, Meal } from "@/lib/types";
import { filterMeals, selectWeightedMeals, suggestRelaxations } from "@/lib/meal-selection";

const meals: Meal[] = [
  { id: "fresh", household_id: "home", name: "Fresh bowl", description: null, category: "lunch", prep_time: 20, difficulty: "easy", is_favorite: false, ingredients: [], instructions: null, notes: null, image_url: null, tags: ["vegetarian", "quick"], created_at: "2026-01-01", updated_at: "2026-01-01" },
  { id: "recent", household_id: "home", name: "Recent pasta", description: null, category: "lunch", prep_time: 35, difficulty: "medium", is_favorite: false, ingredients: [], instructions: null, notes: null, image_url: null, tags: ["comfort"], created_at: "2026-01-01", updated_at: "2026-01-01" },
  { id: "breakfast", household_id: "home", name: "Oat bowl", description: null, category: "breakfast", prep_time: 10, difficulty: "easy", is_favorite: false, ingredients: [], instructions: null, notes: null, image_url: null, tags: ["vegetarian", "quick"], created_at: "2026-01-01", updated_at: "2026-01-01" },
  { id: "old", household_id: "home", name: "Old stew", description: null, category: "lunch", prep_time: 60, difficulty: "hard", is_favorite: false, ingredients: [], instructions: null, notes: null, image_url: null, tags: [], created_at: "2026-01-01", updated_at: "2026-01-01" },
];
const history: CookingHistoryEntry[] = [
  { id: "history-recent", household_id: "home", meal_id: "recent", cooked_on: "2026-12-20", slot: "lunch", created_at: "2026-12-20T12:00:00Z" },
  { id: "history-old", household_id: "home", meal_id: "old", cooked_on: "2026-10-01", slot: "lunch", created_at: "2026-10-01T12:00:00Z" },
];

const base = { count: 3, today: "2026-12-25", random: () => 0 };

test("applies category, difficulty, time, tag, and scheduled-meal filters", () => {
  const results = filterMeals(meals, history, {
    ...base,
    category: "lunch",
    difficulty: "easy",
    maxPrepTimeMinutes: 30,
    tags: ["quick"],
    excludeScheduledIds: new Set(["old"]),
  });
  assert.deepEqual(results.map((meal) => meal.id), ["fresh"]);
});

test("excludes recipes prepared within the requested window", () => {
  const results = filterMeals(meals, history, { ...base, excludeRecentlyPreparedDays: 14 });
  assert.equal(results.some((meal) => meal.id === "recent"), false);
  assert.equal(results.some((meal) => meal.id === "fresh"), true);
});

test("weights never-prepared meals ahead of recent repeats", () => {
  const selected = selectWeightedMeals(meals.slice(0, 2), history, { ...base, count: 1, random: () => 0.4 });
  assert.equal(selected[0]?.id, "fresh");
});

test("samples three distinct meals without replacement", () => {
  const selected = selectWeightedMeals(meals, history, { ...base, random: () => 0 });
  assert.equal(selected.length, 3);
  assert.equal(new Set(selected.map((meal) => meal.id)).size, 3);
});

test("reduces the weight of meals suggested earlier in the session", () => {
  const noSessionHistory = [] as CookingHistoryEntry[];
  const noRepeat = selectWeightedMeals(meals.slice(0, 2), noSessionHistory, { ...base, count: 1, random: () => 0.25 });
  const withSessionRepeat = selectWeightedMeals(meals.slice(0, 2), noSessionHistory, { ...base, count: 1, previouslySuggestedIds: new Set(["fresh"]), random: () => 0.25 });
  assert.equal(noRepeat[0]?.id, "fresh");
  assert.equal(withSessionRepeat[0]?.id, "recent");
});

test("explains which filters can be relaxed when no meals match", () => {
  const options = { ...base, category: "breakfast" as const, maxPrepTimeMinutes: 5 };
  const suggestions = suggestRelaxations(meals, history, options);
  assert.ok(suggestions.length > 0);
  assert.match(suggestions[0], /preparation-time limit/);
});
