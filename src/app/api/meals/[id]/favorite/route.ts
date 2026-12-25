import { NextRequest, NextResponse } from "next/server";
import { getDefaultHouseholdId, getSupabase } from "@/lib/supabase";
import { requireApiSession } from "@/lib/session";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, context: RouteContext) {
  const denied = await requireApiSession();
  if (denied) return denied;
  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || !("is_favorite" in body) || typeof body.is_favorite !== "boolean") {
    return NextResponse.json({ error: "Choose whether this recipe is a favorite." }, { status: 400 });
  }
  try {
    const { id } = await context.params;
    const householdId = await getDefaultHouseholdId();
    const { data, error } = await getSupabase().from("meals").update({ is_favorite: body.is_favorite }).eq("household_id", householdId).eq("id", id).select("id,is_favorite").single();
    if (error) throw error;
    return NextResponse.json(data);
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not update this favorite." }, { status: 500 });
  }
}
