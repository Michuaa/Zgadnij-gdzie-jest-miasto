import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase";

export async function POST(request: Request) {
  try {
    const { nickname } = await request.json();
    if (typeof nickname !== "string" || nickname.trim().length < 2 || nickname.trim().length > 20) {
      return NextResponse.json({ error: "Nick musi mieć od 2 do 20 znaków." }, { status: 400 });
    }
    const { data, error } = await getSupabase().rpc("start_game", { p_nickname: nickname.trim() }).single();
    if (error) throw error;
    return NextResponse.json(data);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Nie udało się rozpocząć gry.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}