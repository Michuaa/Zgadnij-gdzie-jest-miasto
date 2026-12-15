import { NextResponse } from "next/server";
import { getRandomCity } from "@/lib/cities";
import { getSupabase } from "@/lib/supabase";

export async function POST(request: Request) {
  try {
    const { nickname } = await request.json();
    if (typeof nickname !== "string" || nickname.trim().length < 2 || nickname.trim().length > 20) {
      return NextResponse.json({ error: "Nick musi mieć od 2 do 20 znaków." }, { status: 400 });
    }
    const supabase = getSupabase();
    const city = await getRandomCity(supabase);
    const { data, error } = await supabase.rpc("start_game", { p_nickname: nickname.trim(), p_city_id: city.id }).single();
    if (error) throw error;
    return NextResponse.json(data);
  } catch (error) {
    const message = error instanceof Error ? error.message :
      typeof error === "object" && error !== null && "message" in error ? String(error.message) :
        "Nie udało się rozpocząć gry.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}