export type MealCategory = "breakfast" | "lunch" | "dinner" | "snack";
export type Difficulty = "easy" | "medium" | "hard";
export type MealSlot = MealCategory;

export interface Ingredient {
  name: string;
  amount?: string;
  category?: string;
}

export interface Meal {
  id: string;
  household_id: string;
  name: string;
  description: string | null;
  category: MealCategory;
  prep_time: number | null;
  difficulty: Difficulty;
  is_favorite: boolean;
  ingredients: Ingredient[];
  instructions: string | null;
  notes: string | null;
  image_url: string | null;
  tags: string[];
  created_at: string;
  updated_at: string;
}

export interface PlannedMeal {
  id: string;
  household_id: string;
  weekly_plan_id: string;
  meal_id: string;
  planned_date: string;
  slot: MealSlot;
  created_at: string;
  meal?: Meal;
}

export interface CookingHistoryEntry {
  id: string;
  household_id: string;
  meal_id: string | null;
  cooked_on: string;
  slot: MealSlot | null;
  created_at: string;
}

export interface ShoppingItem {
  id: string;
  household_id: string;
  shopping_list_id: string;
  item_name: string;
  amount: string | null;
  category: string;
  checked: boolean;
  custom: boolean;
  removed: boolean;
  source_key: string | null;
  created_at: string;
}

export const MEAL_CATEGORIES: MealCategory[] = ["breakfast", "lunch", "dinner", "snack"];
export const DIFFICULTIES: Difficulty[] = ["easy", "medium", "hard"];
export const SLOTS: MealSlot[] = MEAL_CATEGORIES;

export function parseIngredientText(value: string): Ingredient[] {
  return value
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [amount, ...nameParts] = line.split(" — ");
      return nameParts.length > 0 ? { amount: amount.trim(), name: nameParts.join(" — ").trim() } : { name: line };
    });
}

export function formatIngredients(ingredients: Ingredient[] | null | undefined): string {
  return (ingredients ?? []).map(({ name, amount }) => (amount ? `${amount} — ${name}` : name)).join("\n");
}
