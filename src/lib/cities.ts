import type { SupabaseClient } from "@supabase/supabase-js";

type City = { id: number; name: string; lat: number; lng: number };

function parseCity(value: unknown): Omit<City, "id"> | null {
  if (Array.isArray(value)) return parseCity(value[0]);
  if (typeof value === "string") {
    const match = value.match(/^\((.*),\s*(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)\)$/);
    if (!match) return null;
    return { name: match[1].replace(/^"|"$/g, "").replace(/""/g, '"'), lat: Number(match[2]), lng: Number(match[3]) };
  }
  if (!value || typeof value !== "object") return null;

  const row = value as Record<string, unknown>;
  if ("losowe_miasto" in row) return parseCity(row.losowe_miasto);
  if (typeof row.name === "string" && typeof row.lat === "number" && typeof row.lng === "number") {
    return { name: row.name, lat: row.lat, lng: row.lng };
  }
  return null;
}

export async function getRandomCity(supabase: SupabaseClient, gameId?: string): Promise<City> {
  const usedIds = new Set<number>();
  if (gameId) {
    const { data, error } = await supabase.from("rundy").select("miasto_id").eq("uzytkownik_id", gameId);
    if (error) throw error;
    for (const row of data ?? []) usedIds.add(Number(row.miasto_id));
  }

  for (let attempt = 0; attempt < 20; attempt++) {
    const { data, error } = await supabase.rpc("losowe_miasto");
    if (error) throw error;
    const selected = parseCity(data);
    if (!selected || !Number.isFinite(selected.lat) || !Number.isFinite(selected.lng)) {
      throw new Error("Funkcja losowe_miasto() powinna zwracać nazwę miasta oraz pola lat i lng.");
    }

    const { data: rows, error: lookupError } = await supabase
      .from("miasta")
      .select("id, name, lat, lng")
      .eq("country", "PL")
      .eq("name", selected.name);
    if (lookupError) throw lookupError;

    const city = rows?.find((row) => Math.abs(Number(row.lat) - selected.lat) < 0.000001 && Math.abs(Number(row.lng) - selected.lng) < 0.000001);
    if (!city) throw new Error(`Nie znaleziono miasta ${selected.name} w tabeli miasta.`);
    if (!usedIds.has(Number(city.id))) return { id: Number(city.id), name: city.name, lat: Number(city.lat), lng: Number(city.lng) };
  }

  throw new Error("Funkcja losuje ponownie wykorzystane miasta. Sprawdź funkcję losowe_miasto().");
}