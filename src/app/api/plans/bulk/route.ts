import { NextRequest, NextResponse } from "next/server";
import { getDefaultHouseholdId, getSupabase } from "@/lib/supabase";
import { requireApiSession } from "@/lib/session";
import { bulkPlanSchema } from "@/lib/validation";

function mondayForDate(value: string) {
  const date = new Date(`${value}T00:00:00.000Z`);
  const daysSinceMonday = (date.getUTCDay() + 6) % 7;
  date.setUTCDate(date.getUTCDate() - daysSinceMonday);
  return date.toISOString().slice(0, 10);
}

export async function POST(request: NextRequest) {
  const denied = await requireApiSession();
  if (denied) return denied;
  const parsed = bulkPlanSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Check the generated plan." }, { status: 400 });
  try {
    const householdId = await getDefaultHouseholdId();
    const db = getSupabase();
    const weekStart = mondayForDate(parsed.data.entries[0].planned_date);
    if (parsed.data.entries.some((entry) => mondayForDate(entry.planned_date) !== weekStart)) {
      return NextResponse.json({ error: "A generated batch must contain meals from one calendar week." }, { status: 400 });
    }
    const slotKeys = parsed.data.entries.map((entry) => `${entry.planned_date}:${entry.slot}`);
    if (new Set(slotKeys).size !== slotKeys.length) return NextResponse.json({ error: "The generated plan contains a duplicate planner slot." }, { status: 400 });
    const mealIds = [...new Set(parsed.data.entries.map((entry) => entry.meal_id))];
    const { data: meals, error: mealsError } = await db.from("meals").select("id").eq("household_id", householdId).in("id", mealIds);
    if (mealsError) throw mealsError;
    if ((meals ?? []).length !== mealIds.length) return NextResponse.json({ error: "Every generated meal must belong to this household." }, { status: 400 });

    const dates = parsed.data.entries.map((entry) => entry.planned_date).sort();
    const { data: existing, error: existingError } = await db.from("planned_meals").select("planned_date,slot,meal_id").eq("household_id", householdId).gte("planned_date", dates[0]).lte("planned_date", dates[dates.length - 1]);
    if (existingError) throw existingError;
    if ((existing ?? []).length >= 1000) return NextResponse.json({ error: "This week has too many planner records to safely save a generated batch." }, { status: 409 });
    if (!parsed.data.replaceExisting && parsed.data.entries.some((entry) => (existing ?? []).some((row) => row.planned_date === entry.planned_date && row.slot === entry.slot))) {
      return NextResponse.json({ error: "Some slots were filled while you were previewing. Refresh the planner; existing meals were not replaced." }, { status: 409 });
    }

    const { data: weeklyPlan, error: planError } = await db.from("weekly_plans").upsert({ household_id: householdId, week_start: weekStart }, { onConflict: "household_id,week_start" }).select("id").single();
    if (planError) throw planError;
    const rows = parsed.data.entries.map((entry) => ({ household_id: householdId, weekly_plan_id: weeklyPlan.id, ...entry }));
    const result = parsed.data.replaceExisting
      ? await db.from("planned_meals").upsert(rows, { onConflict: "household_id,planned_date,slot" }).select()
      : await db.from("planned_meals").insert(rows).select();
    if (result.error) throw result.error;
    return NextResponse.json(result.data, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not save the generated plan." }, { status: 500 });
  }
}
