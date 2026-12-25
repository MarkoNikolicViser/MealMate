import { NextRequest, NextResponse } from "next/server";
import { getDefaultHouseholdId, getSupabase } from "@/lib/supabase";
import { requireApiSession } from "@/lib/session";
import { saveMeal } from "@/lib/meal-service";
import { mealSchema } from "@/lib/validation";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, context: RouteContext) {
  const denied = await requireApiSession();
  if (denied) return denied;
  const parsed = mealSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Please check your meal details." }, { status: 400 });
  try {
    const { id } = await context.params;
    const householdId = await getDefaultHouseholdId();
    const meal = await saveMeal(householdId, parsed.data, id);
    return NextResponse.json(meal);
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not update the meal." }, { status: 500 });
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  const denied = await requireApiSession();
  if (denied) return denied;
  try {
    const { id } = await context.params;
    const householdId = await getDefaultHouseholdId();
    const { error } = await getSupabase().from("meals").delete().eq("id", id).eq("household_id", householdId);
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not delete the meal." }, { status: 500 });
  }
}
