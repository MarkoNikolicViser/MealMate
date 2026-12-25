import type { CookingHistoryEntry, Difficulty, Meal, MealCategory } from "@/lib/types";

export interface MealSelectionOptions {
  category?: MealCategory | "all";
  difficulty?: Difficulty | "all";
  maxPrepTimeMinutes?: number | null;
  tags?: readonly string[];
  excludeRecentlyPreparedDays?: number | null;
  excludeScheduledIds?: ReadonlySet<string>;
  excludeMealIds?: ReadonlySet<string>;
  previouslySuggestedIds?: ReadonlySet<string>;
  count: number;
  today?: string;
  random?: () => number;
}

function utcDay(date: string) {
  const milliseconds = Date.parse(`${date}T00:00:00.000Z`);
  return Number.isNaN(milliseconds) ? null : Math.floor(milliseconds / 86_400_000);
}

function preparationAges(history: readonly Pick<CookingHistoryEntry, "meal_id" | "cooked_on">[]) {
  const latestByMeal = new Map<string, number>();
  for (const entry of history) {
    if (!entry.meal_id) continue;
    const cookedDay = utcDay(entry.cooked_on);
    if (cookedDay === null) continue;
    const latest = latestByMeal.get(entry.meal_id);
    if (latest === undefined || cookedDay > latest) latestByMeal.set(entry.meal_id, cookedDay);
  }
  return latestByMeal;
}

export function filterMeals(
  meals: readonly Meal[],
  history: readonly Pick<CookingHistoryEntry, "meal_id" | "cooked_on">[],
  options: Pick<MealSelectionOptions, "category" | "difficulty" | "maxPrepTimeMinutes" | "tags" | "excludeRecentlyPreparedDays" | "excludeScheduledIds" | "excludeMealIds" | "today">,
): Meal[] {
  const today = utcDay(options.today ?? new Date().toISOString().slice(0, 10));
  const latestByMeal = preparationAges(history);
  const recentDays = options.excludeRecentlyPreparedDays ?? null;
  const selectedTags = new Set((options.tags ?? []).map((tag) => tag.trim().toLocaleLowerCase()).filter(Boolean));
  return meals.filter((meal) => {
    if (options.category && options.category !== "all" && meal.category !== options.category) return false;
    if (options.difficulty && options.difficulty !== "all" && meal.difficulty !== options.difficulty) return false;
    if (options.maxPrepTimeMinutes !== undefined && options.maxPrepTimeMinutes !== null && (meal.prep_time === null || meal.prep_time > options.maxPrepTimeMinutes)) return false;
    if (options.excludeScheduledIds?.has(meal.id) || options.excludeMealIds?.has(meal.id)) return false;
    const mealTags = new Set(meal.tags.map((tag) => tag.trim().toLocaleLowerCase()));
    if ([...selectedTags].some((tag) => !mealTags.has(tag))) return false;
    if (recentDays !== null && recentDays > 0 && today !== null) {
      const lastCooked = latestByMeal.get(meal.id);
      if (lastCooked !== undefined && today - lastCooked < recentDays) return false;
    }
    return true;
  });
}

function weightForMeal(
  meal: Meal,
  latestCooked: ReadonlyMap<string, number>,
  options: MealSelectionOptions,
  today: number,
) {
  const lastCooked = latestCooked.get(meal.id);
  let weight = lastCooked === undefined ? 4 : 1 + Math.min(2.5, Math.max(0, today - lastCooked) / 45);
  if (options.maxPrepTimeMinutes && meal.prep_time !== null) {
    const remainingTime = Math.max(0, options.maxPrepTimeMinutes - meal.prep_time);
    weight *= 1 + 0.5 * (remainingTime / options.maxPrepTimeMinutes);
  }
  if (options.previouslySuggestedIds?.has(meal.id)) weight *= 0.18;
  return Math.max(weight, 0.01);
}

export function selectWeightedMeals(
  meals: readonly Meal[],
  history: readonly Pick<CookingHistoryEntry, "meal_id" | "cooked_on">[],
  options: MealSelectionOptions,
): Meal[] {
  const candidates = filterMeals(meals, history, options);
  const count = Math.max(0, Math.floor(options.count));
  const today = utcDay(options.today ?? new Date().toISOString().slice(0, 10)) ?? 0;
  const latestByMeal = preparationAges(history);
  const random = options.random ?? Math.random;
  const remaining = [...candidates];
  const selected: Meal[] = [];
  while (remaining.length > 0 && selected.length < count) {
    const weights = remaining.map((meal) => weightForMeal(meal, latestByMeal, options, today));
    const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
    const randomValue = Math.min(Math.max(random(), 0), 1 - Number.EPSILON);
    let threshold = randomValue * totalWeight;
    let pickedIndex = weights.findIndex((weight) => (threshold -= weight) < 0);
    if (pickedIndex < 0) pickedIndex = remaining.length - 1;
    selected.push(remaining[pickedIndex]);
    remaining.splice(pickedIndex, 1);
  }
  return selected;
}

export function suggestRelaxations(
  meals: readonly Meal[],
  history: readonly Pick<CookingHistoryEntry, "meal_id" | "cooked_on">[],
  options: MealSelectionOptions,
): string[] {
  if (filterMeals(meals, history, options).length >= Math.max(1, options.count)) return [];
  const trials: Array<{ label: string; apply: (current: MealSelectionOptions) => MealSelectionOptions }> = [];
  if (options.excludeRecentlyPreparedDays) trials.push({ label: "increase the recent-meal window or turn it off", apply: (current) => ({ ...current, excludeRecentlyPreparedDays: null }) });
  if (options.tags?.length) trials.push({ label: "remove one or more tag filters", apply: (current) => ({ ...current, tags: [] }) });
  if (options.maxPrepTimeMinutes !== undefined && options.maxPrepTimeMinutes !== null) trials.push({ label: "raise the preparation-time limit", apply: (current) => ({ ...current, maxPrepTimeMinutes: null }) });
  if (options.difficulty && options.difficulty !== "all") trials.push({ label: "choose any difficulty", apply: (current) => ({ ...current, difficulty: "all" }) });
  if (options.category && options.category !== "all") trials.push({ label: "choose any category", apply: (current) => ({ ...current, category: "all" }) });
  if (options.excludeScheduledIds?.size) trials.push({ label: "include meals already on the planner", apply: (current) => ({ ...current, excludeScheduledIds: new Set<string>() }) });
  if (options.excludeMealIds?.size) trials.push({ label: "clear the meals already used in this generation", apply: (current) => ({ ...current, excludeMealIds: new Set<string>() }) });
  let relaxed = options;
  const suggestions: string[] = [];
  const needed = Math.max(1, options.count);
  for (const trial of trials) {
    relaxed = trial.apply(relaxed);
    if (filterMeals(meals, history, relaxed).length >= needed) {
      suggestions.push(`Try ${trial.label}.`);
      break;
    }
    suggestions.push(`You can also ${trial.label}.`);
  }
  return suggestions.length ? suggestions : ["Add more meals to your collection or loosen a few filters."];
}
