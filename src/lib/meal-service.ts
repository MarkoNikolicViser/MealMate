import "server-only";
import { getSupabase } from "@/lib/supabase";
import type { Database } from "@/lib/database.types";
import type { Ingredient, Meal } from "@/lib/types";
import type { MealInput } from "@/lib/validation";

type MealRow = Database["public"]["Tables"]["meals"]["Row"];
type IngredientRow = Database["public"]["Tables"]["meal_ingredients"]["Row"];

function parseAmount(amount?: string) {
  const value = amount?.trim();
  if (!value) return { quantity: null as number | null, unit: null as string | null };
  const match = value.match(/^(\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:\.\d+)?)(?:\s+(.+))?$/);
  if (!match) return { quantity: null, unit: value };
  const quantityText = match[1].trim();
  let quantity: number;
  if (quantityText.includes(" ")) {
    const [whole, fraction] = quantityText.split(/\s+/);
    const [numerator, denominator] = fraction.split("/").map(Number);
    quantity = Number(whole) + numerator / denominator;
  } else if (quantityText.includes("/")) {
    const [numerator, denominator] = quantityText.split("/").map(Number);
    quantity = numerator / denominator;
  } else quantity = Number(quantityText);
  if (!Number.isFinite(quantity)) return { quantity: null, unit: value };
  return { quantity, unit: match[2]?.trim() || null };
}

function toIngredient(row: IngredientRow): Ingredient {
  const amount = [row.quantity === null ? "" : String(Number(row.quantity)), row.unit ?? ""].filter(Boolean).join(" ");
  return { name: row.name, ...(amount ? { amount } : {}), ...(row.category ? { category: row.category } : {}) };
}

export async function hydrateMeals(rows: MealRow[]): Promise<Meal[]> {
  if (!rows.length) return [];
  const householdId = rows[0].household_id;
  const ids = rows.map((row) => row.id);
  const db = getSupabase();
  const [{ data: ingredients, error: ingredientError }, { data: tags, error: tagError }] = await Promise.all([
    db.from("meal_ingredients").select("*").eq("household_id", householdId).in("meal_id", ids).order("position"),
    db.from("meal_tags").select("*").eq("household_id", householdId).in("meal_id", ids).order("tag"),
  ]);
  if (ingredientError) throw ingredientError;
  if (tagError) throw tagError;
  const ingredientsByMeal = new Map<string, IngredientRow[]>();
  const tagsByMeal = new Map<string, string[]>();
  for (const ingredient of ingredients ?? []) ingredientsByMeal.set(ingredient.meal_id, [...(ingredientsByMeal.get(ingredient.meal_id) ?? []), ingredient]);
  for (const tag of tags ?? []) tagsByMeal.set(tag.meal_id, [...(tagsByMeal.get(tag.meal_id) ?? []), tag.tag]);
  return rows.map((row) => ({
    ...row,
    ingredients: (ingredientsByMeal.get(row.id) ?? []).map(toIngredient),
    tags: tagsByMeal.get(row.id) ?? [],
  }));
}

export async function saveMeal(householdId: string, input: MealInput, mealId: string | null = null) {
  const { ingredients, tags, ...mealFields } = input;
  const ingredientRows = ingredients.map((ingredient, position) => ({
    name: ingredient.name,
    ...parseAmount(ingredient.amount),
    category: ingredient.category ?? null,
    position,
  }));
  const { data: savedId, error } = await getSupabase().rpc("save_meal", {
    p_household_id: householdId,
    p_meal_id: mealId,
    p_meal: mealFields,
    p_ingredients: ingredientRows,
    p_tags: tags,
  });
  if (error) throw error;
  const { data: row, error: mealError } = await getSupabase().from("meals").select("*").eq("household_id", householdId).eq("id", savedId).single();
  if (mealError) throw mealError;
  const [meal] = await hydrateMeals([row]);
  return meal;
}
