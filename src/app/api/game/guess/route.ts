import { NextResponse } from "next/server";
import { isInsidePoland } from "@/lib/poland";
import { getSupabase } from "@/lib/supabase";

export async function POST(request: Request) {
  try {
    const { gameId, roundNumber, lat, lng } = await request.json();
    if (typeof gameId !== "string" || !Number.isInteger(roundNumber) || roundNumber < 1 || roundNumber > 5 ||
      typeof lat !== "number" || typeof lng !== "number" || !Number.isFinite(lat) || !Number.isFinite(lng) || !isInsidePoland(lat, lng)) {
      return NextResponse.json({ error: "Wskaż poprawny punkt na terenie Polski." }, { status: 400 });
    }
    const { data, error } = await getSupabase().rpc("submit_guess", {
      p_game_id: gameId,
      p_round_number: roundNumber,
      p_lat: lat,
      p_lng: lng,
    });
    if (error) throw error;
    return NextResponse.json(data);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Nie udało się zatwierdzić strzału.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}