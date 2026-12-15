# Zgadnij, gdzie jest miasto

Gra geograficzna w Next.js, TypeScript, Leaflet i Supabase. W każdej z 5 rund gracz wskazuje na mapie położenie polskiego miasta losowanego przez istniejącą funkcję SQL `losowe_miasto()`. Serwer sprawdza odpowiedź, liczy odległość i punkty oraz zapisuje wynik. Gra nie pozwala pominąć rund ani powtórzyć miasta.

## Wymagania

- Node.js 20.6 lub nowszy i npm
- Konto Supabase oraz utworzony projekt
- Tabela `public.cities` z kolumnami `id`, `country`, `name`, `lat`, `lng`
- Funkcja `public.losowe_miasto()` zwracająca `name`, `lat` i `lng`

## Konfiguracja

1. Zainstaluj pakiety: `npm install`.
2. Skopiuj `.env.example` do `.env.local` i uzupełnij:

	```env
	NEXT_PUBLIC_SUPABASE_URL=https://twoj-projekt.supabase.co
	SUPABASE_SERVICE_ROLE_KEY=twoj_klucz_service_role
	```

	URL i klucz znajdziesz w ustawieniach projektu Supabase. Klucz `service_role` jest sekretem serwera: nie umieszczaj go w kodzie przeglądarki ani w repozytorium. Plik `.env.local` jest ignorowany przez Git.

3. W Supabase otwórz **SQL Editor**, wklej zawartość `supabase/migrations/001_schema.sql` i uruchom. Migracja tworzy tabele `games`, `rounds` oraz funkcje serwerowe. Korzysta z istniejącej tabeli `cities`, której nie zmienia.

Funkcja `losowe_miasto()` powinna zwracać nazwę miasta oraz współrzędne `lat`, `lng`; aplikacja dopasowuje wynik do wiersza w tabeli `cities`.

## Uruchomienie

```powershell
npm run dev
```

Otwórz `http://localhost:3000`. Produkcyjną wersję sprawdzisz przez `npm run build`, a uruchomisz przez `npm start`.

## Zasady punktacji

Odległość jest liczona wzorem haversine z promieniem Ziemi 6371 km. Punkty za rundę: `round(5000 × exp(-odległość_km / 150))`. Obliczenia, wywołanie `losowe_miasto()`, zapis rund i ranking są obsługiwane po stronie serwera. Mapa korzysta z kafelków Esri World Imagery bez etykiet i jest ograniczona do obszaru Polski. PDF wskazuje CARTO, ale publiczne kafelki CARTO wymagają obecnie klucza API, dlatego zastosowano działający podkład bez nazw miast.

## Tabele

- `cities`: istniejąca tabela z `id`, `country`, `name`, `lat`, `lng`.
- `games`: nick gracza, suma punktów i stan gry.
- `rounds`: numer rundy, wylosowane miasto, strzał, odległość i punkty.
