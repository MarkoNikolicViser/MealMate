import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/session";
import { getSupabase } from "@/lib/supabase";

export async function GET() {
  const denied = await requireApiSession();
  if (denied) return denied;
  const configured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
  let database = false;
  if (configured) {
    try {
      const { error } = await getSupabase().from("households").select("id").limit(1);
      database = !error;
    } catch { database = false; }
  }
  return NextResponse.json({ configured, database, passwordProtection: Boolean(process.env.APP_PASSWORD && process.env.SESSION_SECRET) });
}
