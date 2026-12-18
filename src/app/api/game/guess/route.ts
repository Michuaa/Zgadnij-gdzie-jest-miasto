import { NextResponse } from "next/server";
import { getRandomCity } from "@/lib/cities";
import { isInsidePoland } from "@/lib/poland";
import { getSupabase } from "@/lib/supabase";

export async function POST(request: Request) {
  try {
    const { gameId, roundNumber, lat, lng, elapsedSeconds } = await request.json();
    if (typeof gameId !== "string" || !/^\d+$/.test(gameId) || !Number.isInteger(roundNumber) || roundNumber < 1 || roundNumber > 5 ||
      typeof lat !== "number" || typeof lng !== "number" || !Number.isFinite(lat) || !Number.isFinite(lng) || !isInsidePoland(lat, lng) ||
      !Number.isInteger(elapsedSeconds) || elapsedSeconds < 0 || elapsedSeconds > 60) {
      return NextResponse.json({ error: "Wskaż poprawny punkt na terenie Polski." }, { status: 400 });
    }
    const supabase = getSupabase();
    const nextCity = roundNumber < 5 ? await getRandomCity(supabase, gameId) : null;
    const { data, error } = await supabase.rpc("submit_guess", {
      p_user_id: gameId,
      p_round_number: roundNumber,
      p_lat: lat,
      p_lng: lng,
      p_next_city_id: nextCity?.id ?? null,
    });
    if (error) throw error;
    const result = data as { points: number; total_score: number };
    const timeMultiplier = (60 - elapsedSeconds) / 60;
    const points = Math.round(result.points * timeMultiplier);
    const totalScore = result.total_score - result.points + points;
    const { error: scoreError } = await supabase.from("uzytkownicy").update({ wynik: totalScore }).eq("id", gameId);
    if (scoreError) throw scoreError;
    return NextResponse.json({ ...result, points, total_score: totalScore });
  } catch (error) {
    const message = error instanceof Error ? error.message :
      typeof error === "object" && error !== null && "message" in error ? String(error.message) :
        "Nie udało się zatwierdzić strzału.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}