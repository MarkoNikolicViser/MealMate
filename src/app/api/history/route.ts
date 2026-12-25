import { NextRequest, NextResponse } from "next/server";
import { getDefaultHouseholdId, getSupabase } from "@/lib/supabase";
import { requireApiSession } from "@/lib/session";
import { cookingHistorySchema } from "@/lib/validation";
import type { CookingHistoryEntry } from "@/lib/types";

export async function GET() {
  const denied = await requireApiSession();
  if (denied) return denied;
  try {
    const householdId = await getDefaultHouseholdId();
    const db = getSupabase();
    const records: CookingHistoryEntry[] = [];
    const pageSize = 1000;
    for (let offset = 0; offset < 50_000; offset += pageSize) {
      const { data, error } = await db.from("cooking_history").select("id,household_id,meal_id,cooked_on,slot,created_at")
        .eq("household_id", householdId).order("cooked_on", { ascending: false }).range(offset, offset + pageSize - 1);
      if (error) throw error;
      records.push(...(data ?? []));
      if (!data || data.length < pageSize) break;
    }
    return NextResponse.json(records);
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not load cooking history." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const denied = await requireApiSession();
  if (denied) return denied;
  const parsed = cookingHistorySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Check the prepared meal details." }, { status: 400 });
  try {
    const householdId = await getDefaultHouseholdId();
    const db = getSupabase();
    const { data: meal, error: mealError } = await db.from("meals").select("id,category").eq("household_id", householdId).eq("id", parsed.data.meal_id).single();
    if (mealError || !meal) return NextResponse.json({ error: "That meal is not in your collection." }, { status: 404 });
    const { data, error } = await db.from("cooking_history").insert({
      household_id: householdId,
      meal_id: meal.id,
      cooked_on: parsed.data.cooked_on ?? new Date().toISOString().slice(0, 10),
      slot: parsed.data.slot ?? meal.category,
      meal_snapshot: {},
      notes: parsed.data.notes || null,
    }).select("id,household_id,meal_id,cooked_on,slot,created_at").single();
    if (error) throw error;
    return NextResponse.json(data, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not mark this meal as prepared." }, { status: 500 });
  }
}
