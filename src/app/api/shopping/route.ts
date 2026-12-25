import { NextRequest, NextResponse } from "next/server";
import { getDefaultHouseholdId, getSupabase } from "@/lib/supabase";
import { requireApiSession } from "@/lib/session";
import { isoDateSchema, shoppingItemSchema } from "@/lib/validation";
import type { Ingredient, ShoppingItem } from "@/lib/types";

function categoryFor(ingredient: Pick<Ingredient, "name" | "category">) {
  if (ingredient.category?.trim()) return ingredient.category.trim();
  const name = ingredient.name.toLowerCase();
  if (/chicken|beef|pork|fish|salmon|shrimp|tofu|egg|turkey/.test(name)) return "Protein";
  if (/milk|cheese|yogurt|butter|cream/.test(name)) return "Dairy";
  if (/tomato|onion|pepper|lettuce|spinach|carrot|potato|garlic|avocado|lemon|lime|herb|broccoli|cucumber/.test(name)) return "Produce";
  if (/rice|pasta|bread|flour|oat|quinoa|tortilla|bean|lentil/.test(name)) return "Pantry";
  return "Other";
}

function validMonday(value: string | null): value is string {
  if (!isoDateSchema.safeParse(value).success) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.getUTCDay() === 1;
}

function sundayForMonday(value: string) {
  const date = new Date(`${value}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + 6);
  return date.toISOString().slice(0, 10);
}

function quantityFields(value: string | null | undefined) {
  const amount = value?.trim();
  if (!amount) return { quantity: null as number | null, unit: null as string | null };
  const match = amount.match(/^(\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:\.\d+)?)(?:\s+(.+))?$/);
  if (!match) return { quantity: null, unit: amount };
  const numeric = match[1];
  let quantity: number;
  if (numeric.includes(" ")) {
    const [whole, fraction] = numeric.split(/\s+/);
    const [numerator, denominator] = fraction.split("/").map(Number);
    quantity = Number(whole) + numerator / denominator;
  } else if (numeric.includes("/")) {
    const [numerator, denominator] = numeric.split("/").map(Number);
    quantity = numerator / denominator;
  } else quantity = Number(numeric);
  return Number.isFinite(quantity) ? { quantity, unit: match[2]?.trim() || null } : { quantity: null, unit: amount };
}

function amountText(quantity: number | null, unit: string | null) {
  return [quantity === null ? "" : String(Number(quantity)), unit ?? ""].filter(Boolean).join(" ") || null;
}

async function getOrCreateList(householdId: string, weekStart: string) {
  const db = getSupabase();
  const { data: plan, error: planError } = await db.from("weekly_plans").select("id").eq("household_id", householdId).eq("week_start", weekStart).maybeSingle();
  if (planError) throw planError;
  const { data: list, error } = await db.from("shopping_lists").upsert({
    household_id: householdId,
    week_start: weekStart,
    weekly_plan_id: plan?.id ?? null,
    name: "Weekly shopping list",
  }, { onConflict: "household_id,week_start" }).select("id,household_id,weekly_plan_id,week_start,name,created_at,updated_at").single();
  if (error) throw error;
  return list;
}

export async function GET(request: NextRequest) {
  const denied = await requireApiSession();
  if (denied) return denied;
  try {
    const householdId = await getDefaultHouseholdId();
    const weekStart = request.nextUrl.searchParams.get("from");
    const to = request.nextUrl.searchParams.get("to");
    if (!validMonday(weekStart) || !isoDateSchema.safeParse(to).success || to !== sundayForMonday(weekStart)) {
      return NextResponse.json({ error: "Choose a valid Monday-to-Sunday shopping week." }, { status: 400 });
    }
    const db = getSupabase();
    const list = await getOrCreateList(householdId, weekStart);
    const plannedRows: Array<{ id: string; meal_id: string }> = [];
    const pageSize = 1000;
    for (let offset = 0; offset < 50_000; offset += pageSize) {
      const { data, error } = await db.from("planned_meals").select("id,meal_id").eq("household_id", householdId).gte("planned_date", weekStart).lte("planned_date", to).order("planned_date").range(offset, offset + pageSize - 1);
      if (error) throw error;
      plannedRows.push(...(data ?? []));
      if (!data || data.length < pageSize) break;
    }
    const { data: savedItems, error: itemsError } = await db.from("shopping_list_items").select("*").eq("household_id", householdId).eq("shopping_list_id", list.id).range(0, 49999);
    if (itemsError) throw itemsError;
    const mealIds = [...new Set(plannedRows.map((plan) => plan.meal_id))];
    const ingredientResult = mealIds.length
      ? await db.from("meal_ingredients").select("*").eq("household_id", householdId).in("meal_id", mealIds).order("position")
      : { data: [], error: null };
    if (ingredientResult.error) throw ingredientResult.error;

    const grouped = new Map<string, { name: string; quantity: number | null; unit: string | null; category: string; source_key: string }>();
    for (const row of ingredientResult.data ?? []) {
      const name = row.name.trim();
      const normalizedName = name.toLocaleLowerCase();
      const normalizedUnit = row.unit?.trim().toLocaleLowerCase() ?? "";
      const key = `${normalizedName}|${normalizedUnit}`;
      const sourceKey = `ingredient:${normalizedName}:${normalizedUnit}`;
      const existing = grouped.get(key);
      if (existing) {
        if (row.quantity !== null) existing.quantity = (existing.quantity ?? 0) + Number(row.quantity);
      } else {
        grouped.set(key, { name, quantity: row.quantity === null ? null : Number(row.quantity), unit: row.unit, category: categoryFor({ name, category: row.category ?? undefined }), source_key: sourceKey });
      }
    }

    const generatedByKey = new Map((savedItems ?? []).filter((item) => !item.is_custom && item.source_key).map((item) => [item.source_key!, item]));
    const legacyGeneratedByName = new Map((savedItems ?? []).filter((item) => !item.is_custom && item.source_key?.startsWith("ingredient:")).map((item) => [item.item_name.toLocaleLowerCase(), item]));
    const generated: ShoppingItem[] = [...grouped.values()].map((item) => {
      const saved = generatedByKey.get(item.source_key) ?? legacyGeneratedByName.get(item.name.toLocaleLowerCase());
      return {
        id: saved?.id ?? item.source_key,
        household_id: householdId,
        shopping_list_id: list.id,
        item_name: item.name,
        amount: amountText(item.quantity, item.unit),
        category: item.category,
        checked: saved?.checked ?? false,
        custom: false,
        removed: saved?.removed ?? false,
        source_key: item.source_key,
        created_at: saved?.created_at ?? new Date().toISOString(),
      };
    }).filter((item) => !item.removed);
    const custom: ShoppingItem[] = (savedItems ?? []).filter((item) => item.is_custom && !item.removed).map((item) => ({
      id: item.id,
      household_id: item.household_id,
      shopping_list_id: item.shopping_list_id,
      item_name: item.item_name,
      amount: amountText(item.quantity, item.unit),
      category: item.category,
      checked: item.checked,
      custom: true,
      removed: item.removed,
      source_key: item.source_key,
      created_at: item.created_at,
    }));
    return NextResponse.json([...generated, ...custom].sort((a, b) => a.category.localeCompare(b.category) || a.item_name.localeCompare(b.item_name)));
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not generate the shopping list." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const denied = await requireApiSession();
  if (denied) return denied;
  const parsed = shoppingItemSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Please enter an item." }, { status: 400 });
  try {
    const householdId = await getDefaultHouseholdId();
    const weekStart = request.nextUrl.searchParams.get("from");
    if (!validMonday(weekStart)) return NextResponse.json({ error: "Choose a valid shopping week." }, { status: 400 });
    const list = await getOrCreateList(householdId, weekStart);
    const { quantity, unit } = quantityFields(parsed.data.amount);
    const { data, error } = await getSupabase().from("shopping_list_items").insert({
      household_id: householdId,
      shopping_list_id: list.id,
      item_name: parsed.data.item_name,
      quantity,
      unit,
      category: parsed.data.category || "Other",
      is_custom: true,
      checked: false,
      removed: false,
    }).select().single();
    if (error) throw error;
    return NextResponse.json(data, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not add the item." }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  const denied = await requireApiSession();
  if (denied) return denied;
  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || !("id" in body) || typeof body.id !== "string") return NextResponse.json({ error: "Shopping item identifier is required." }, { status: 400 });
  const patch: { checked?: boolean; removed?: boolean } = {};
  if ("checked" in body && typeof body.checked === "boolean") patch.checked = body.checked;
  if ("removed" in body && typeof body.removed === "boolean") patch.removed = body.removed;
  if (!Object.keys(patch).length) return NextResponse.json({ error: "Choose a valid shopping list update." }, { status: 400 });
  try {
    const householdId = await getDefaultHouseholdId();
    const db = getSupabase();
    if (body.id.startsWith("ingredient:")) {
      if (!("shopping_list_id" in body) || typeof body.shopping_list_id !== "string") return NextResponse.json({ error: "Shopping list identifier is required." }, { status: 400 });
      const sourceKey = body.id;
      const listId = body.shopping_list_id;
      const [{ data: list, error: listError }, { data: existing, error: existingError }] = await Promise.all([
        db.from("shopping_lists").select("id").eq("household_id", householdId).eq("id", listId).maybeSingle(),
        db.from("shopping_list_items").select("id").eq("household_id", householdId).eq("shopping_list_id", listId).eq("source_key", sourceKey).maybeSingle(),
      ]);
      if (listError) throw listError;
      if (existingError) throw existingError;
      if (!list) return NextResponse.json({ error: "That shopping list is not in your household." }, { status: 404 });
      const itemName = "item_name" in body && typeof body.item_name === "string" ? body.item_name.trim().slice(0, 160) : sourceKey.slice("ingredient:".length).slice(0, 160);
      const amount = "amount" in body && typeof body.amount === "string" ? body.amount : "";
      const { quantity, unit } = quantityFields(amount);
      const category = "category" in body && typeof body.category === "string" ? body.category.trim().slice(0, 80) || "Other" : "Other";
      const result = existing
        ? await db.from("shopping_list_items").update(patch).eq("household_id", householdId).eq("shopping_list_id", listId).eq("id", existing.id).select().single()
        : await db.from("shopping_list_items").insert({ household_id: householdId, shopping_list_id: listId, item_name: itemName, quantity, unit, category, is_custom: false, checked: patch.checked ?? false, removed: patch.removed ?? false, source_key: sourceKey }).select().single();
      if (result.error) throw result.error;
      return NextResponse.json(result.data);
    }
    const { data, error } = await db.from("shopping_list_items").update(patch).eq("household_id", householdId).eq("id", body.id).select().single();
    if (error) throw error;
    return NextResponse.json(data);
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not update the item." }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const denied = await requireApiSession();
  if (denied) return denied;
  const id = request.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Shopping item identifier is required." }, { status: 400 });
  try {
    const householdId = await getDefaultHouseholdId();
    const { error } = await getSupabase().from("shopping_list_items").delete().eq("household_id", householdId).eq("id", id).eq("is_custom", true);
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not remove the item." }, { status: 500 });
  }
}
