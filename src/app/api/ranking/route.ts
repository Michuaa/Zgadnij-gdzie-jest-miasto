import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase";

export async function GET() {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json([]);
  }
  try {
    const { data, error } = await getSupabase()
      .from("games")
      .select("nickname, score, finished_at")
      .eq("finished", true)
      .order("score", { ascending: false })
      .order("finished_at", { ascending: true })
      .limit(20);
    if (error) throw error;
    return NextResponse.json(data);
  } catch {
    return NextResponse.json({ error: "Nie udało się pobrać rankingu." }, { status: 500 });
  }
}