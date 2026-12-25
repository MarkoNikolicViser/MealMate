import { NextRequest, NextResponse } from "next/server";
import { getDefaultHouseholdId, getSupabase } from "@/lib/supabase";
import { requireApiSession } from "@/lib/session";
import { isoDateSchema, planEntrySchema } from "@/lib/validation";
import type { Database } from "@/lib/database.types";

type PlanRow = Database["public"]["Tables"]["planned_meals"]["Row"];

function mondayForDate(value: string) {
  const date = new Date(`${value}T00:00:00.000Z`);
  const daysSinceMonday = (date.getUTCDay() + 6) % 7;
  date.setUTCDate(date.getUTCDate() - daysSinceMonday);
  return date.toISOString().slice(0, 10);
}

export async function GET(request: NextRequest) {
  const denied = await requireApiSession();
  if (denied) return denied;
  try {
    const householdId = await getDefaultHouseholdId();
    const fromValue = request.nextUrl.searchParams.get("from") ?? new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
    const toValue = request.nextUrl.searchParams.get("to") ?? new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
    const fromResult = isoDateSchema.safeParse(fromValue);
    const toResult = isoDateSchema.safeParse(toValue);
    if (!fromResult.success || !toResult.success || fromValue > toValue || Date.parse(`${toValue}T00:00:00Z`) - Date.parse(`${fromValue}T00:00:00Z`) > 400 * 86400000) {
      return NextResponse.json({ error: "Choose a valid date range no longer than 400 days." }, { status: 400 });
    }
    const from = fromResult.data;
    const to = toResult.data;
    const rows: PlanRow[] = [];
    const pageSize = 1000;
    for (let offset = 0; offset < 50_000; offset += pageSize) {
      const { data, error } = await getSupabase().from("planned_meals").select("*").eq("household_id", householdId).gte("planned_date", from).lte("planned_date", to).order("planned_date").range(offset, offset + pageSize - 1);
      if (error) throw error;
      rows.push(...(data ?? []));
      if (!data || data.length < pageSize) break;
    }
    const mealIds = [...new Set(rows.map((row) => row.meal_id))];
    const mealResult = mealIds.length
      ? await getSupabase().from("meals").select("*").eq("household_id", householdId).in("id", mealIds)
      : { data: [], error: null };
    if (mealResult.error) throw mealResult.error;
    const mealsById = new Map((mealResult.data ?? []).map((meal) => [meal.id, meal]));
    return NextResponse.json(rows.map((row) => ({ ...row, meal: mealsById.get(row.meal_id) ?? null })));
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not load the weekly plan." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const denied = await requireApiSession();
  if (denied) return denied;
  const parsed = planEntrySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Please check the planned meal." }, { status: 400 });
  try {
    const householdId = await getDefaultHouseholdId();
    const { planned_date, slot, meal_id } = parsed.data;
    const db = getSupabase();
    if (meal_id === null) {
      const { error } = await db.from("planned_meals").delete().eq("household_id", householdId).eq("planned_date", planned_date).eq("slot", slot);
      if (error) throw error;
      return NextResponse.json({ ok: true, removed: true });
    }
    const { data: meal, error: mealError } = await db.from("meals").select("id").eq("household_id", householdId).eq("id", meal_id).single();
    if (mealError || !meal) return NextResponse.json({ error: "That meal is not in your collection." }, { status: 400 });
    const week_start = mondayForDate(planned_date);
    const { data: weeklyPlan, error: planError } = await db.from("weekly_plans").upsert({ household_id: householdId, week_start }, { onConflict: "household_id,week_start" }).select("id").single();
    if (planError) throw planError;
    const { data, error } = await db.from("planned_meals").upsert({ household_id: householdId, weekly_plan_id: weeklyPlan.id, planned_date, slot, meal_id }, { onConflict: "household_id,planned_date,slot" }).select().single();
    if (error) throw error;
    return NextResponse.json(data);
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not update the plan." }, { status: 500 });
  }
}
