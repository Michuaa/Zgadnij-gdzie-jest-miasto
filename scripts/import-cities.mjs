import { readFile } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error("Uzupełnij dane Supabase w pliku .env.local.");

const [cityText, adminText] = await Promise.all([
  readFile("data/cities15000.txt", "utf8"),
  readFile("data/admin1CodesASCII.txt", "utf8"),
]);
const adminNames = new Map(adminText.split(/\r?\n/).map((line) => line.split("\t")).filter((row) => row[0]?.startsWith("PL.")).map((row) => [row[0].slice(3), row[1]]));
const cities = cityText.split(/\r?\n/).flatMap((line) => {
  const row = line.split("\t");
  const population = Number(row[14]);
  if (row[8] !== "PL" || population < 40000 || row[7] === "PPLX") return [];
  return [{ name: row[1], voivodeship: adminNames.get(row[10]) ?? row[10], population, lat: Number(row[4]), lng: Number(row[5]) }];
});

if (cities.length < 5) throw new Error(`Znaleziono tylko ${cities.length} miast. Sprawdź pliki GeoNames w folderze data/.`);
const supabase = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
for (let offset = 0; offset < cities.length; offset += 500) {
  const { error } = await supabase.from("cities").upsert(cities.slice(offset, offset + 500), { onConflict: "name,lat,lng" });
  if (error) throw error;
  console.log(`Zaimportowano ${Math.min(offset + 500, cities.length)} / ${cities.length}`);
}
console.log(`Gotowe. W tabeli cities jest ${cities.length} miast.`);