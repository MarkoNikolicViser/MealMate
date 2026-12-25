import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";

let client: ReturnType<typeof createClient<Database>> | null = null;

export function getSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) throw new Error("Supabase is not configured. Add the server environment variables before using MealMate.");
  client ??= createClient<Database>(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { "X-Client-Info": "mealmate-server" } },
  });
  return client;
}

export async function getDefaultHouseholdId() {
  const { data, error } = await getSupabase().from("households").select("id").eq("is_default", true).single();
  if (error) throw new Error(`Unable to load the household: ${error.message}`);
  return data.id;
}
