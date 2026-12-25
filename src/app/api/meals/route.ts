import { NextRequest, NextResponse } from "next/server";
import { getDefaultHouseholdId, getSupabase } from "@/lib/supabase";
import { requireApiSession } from "@/lib/session";
import { hydrateMeals, saveMeal } from "@/lib/meal-service";
import { mealSchema } from "@/lib/validation";

export async function GET(request: NextRequest) {
  const denied = await requireApiSession();
  if (denied) return denied;
  try {
    const params = request.nextUrl.searchParams;
    const householdId = await getDefaultHouseholdId();
    let query = getSupabase().from("meals").select("*").eq("household_id", householdId);
    const category = params.get("category");
    const difficulty = params.get("difficulty");
    const search = params.get("search")?.trim();
    if (category && category !== "all") query = query.eq("category", category as "breakfast" | "lunch" | "dinner" | "snack");
    if (difficulty && difficulty !== "all") query = query.eq("difficulty", difficulty as "easy" | "medium" | "hard");
    if (search) query = query.ilike("name", `%${search.replaceAll("%", "\\%").replaceAll("_", "\\_")}%`);
    const sort = params.get("sort") === "oldest" ? "created_at" : params.get("sort") === "name" ? "name" : "created_at";
    const meals = [];
    const pageSize = 1000;
    for (let offset = 0; offset < 50_000; offset += pageSize) {
      const { data, error } = await query.order(sort, { ascending: params.get("sort") === "oldest" || sort === "name" }).range(offset, offset + pageSize - 1);
      if (error) throw error;
      meals.push(...(data ?? []));
      if (!data || data.length < pageSize) break;
    }
    return NextResponse.json(await hydrateMeals(meals));
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not load meals." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const denied = await requireApiSession();
  if (denied) return denied;
  const parsed = mealSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Please check your meal details." }, { status: 400 });
  try {
    const householdId = await getDefaultHouseholdId();
    const meal = await saveMeal(householdId, parsed.data);
    return NextResponse.json(meal, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not save the meal." }, { status: 500 });
  }
}
