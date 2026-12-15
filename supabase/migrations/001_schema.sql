create extension if not exists pgcrypto;

create table if not exists public.games (
  id uuid primary key default gen_random_uuid(),
  nickname text not null check (char_length(btrim(nickname)) between 2 and 20),
  score integer not null default 0 check (score >= 0),
  finished boolean not null default false,
  started_at timestamptz not null default now(),
  finished_at timestamptz
);

create table if not exists public.rounds (
  id bigint generated always as identity primary key,
  game_id uuid not null references public.games(id) on delete cascade,
  round_number smallint not null check (round_number between 1 and 5),
  city_id bigint not null references public.cities(id),
  guessed_lat double precision,
  guessed_lng double precision,
  distance_km double precision,
  points integer check (points between 0 and 5000),
  created_at timestamptz not null default now(),
  unique (game_id, round_number),
  unique (game_id, city_id),
  check ((guessed_lat is null) = (guessed_lng is null))
);

create index if not exists games_ranking_idx on public.games (score desc, finished_at asc) where finished;
create index if not exists rounds_game_idx on public.rounds (game_id, round_number);

alter table public.games enable row level security;
alter table public.rounds enable row level security;

drop function if exists public.start_game(text);
drop function if exists public.start_game(text, bigint);
drop function if exists public.submit_guess(uuid, integer, double precision, double precision);
drop function if exists public.submit_guess(uuid, integer, double precision, double precision, bigint);

create function public.start_game(p_nickname text, p_city_id bigint)
returns table (game_id uuid, round_number integer, city_name text)
language plpgsql
security definer
set search_path = public
as $$
declare
  selected_game uuid;
  selected_city public.cities%rowtype;
begin
  if p_nickname is null or char_length(btrim(p_nickname)) not between 2 and 20 then
    raise exception 'Nick musi mieć od 2 do 20 znaków';
  end if;

  select * into selected_city from public.cities where id = p_city_id and country = 'PL';
  if not found then
    raise exception 'Nie znaleziono wylosowanego polskiego miasta.';
  end if;

  insert into public.games (nickname) values (btrim(p_nickname)) returning id into selected_game;
  insert into public.rounds (game_id, round_number, city_id) values (selected_game, 1, selected_city.id);
  return query select selected_game, 1, selected_city.name;
end;
$$;

create function public.submit_guess(p_game_id uuid, p_round_number integer, p_lat double precision, p_lng double precision, p_next_city_id bigint)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  active_round public.rounds%rowtype;
  target_city public.cities%rowtype;
  distance double precision;
  earned integer;
  total integer;
  next_city public.cities%rowtype;
begin
  if p_lat is null or p_lng is null or p_lat not between 48.9 and 55.0 or p_lng not between 13.9 and 24.31 then
    raise exception 'Wskaż punkt w granicach Polski';
  end if;

  perform 1 from public.games where id = p_game_id and not finished for update;
  if not found then
    raise exception 'Gra nie istnieje albo jest zakończona';
  end if;

  select * into active_round from public.rounds
  where game_id = p_game_id and round_number = p_round_number for update;
  if not found or active_round.guessed_lat is not null then
    raise exception 'Ta runda jest nieaktywna lub została już zatwierdzona';
  end if;

  if p_round_number <> (select count(*) from public.rounds where game_id = p_game_id and guessed_lat is not null) + 1 then
    raise exception 'Nie można pominąć rundy';
  end if;

  select * into target_city from public.cities where id = active_round.city_id;
  distance := 6371 * 2 * asin(sqrt(
    power(sin(radians(target_city.lat - p_lat) / 2), 2) +
    cos(radians(p_lat)) * cos(radians(target_city.lat)) * power(sin(radians(target_city.lng - p_lng) / 2), 2)
  ));
  earned := round(5000 * exp(-distance / 150));

  update public.rounds set guessed_lat = p_lat, guessed_lng = p_lng, distance_km = distance, points = earned
  where id = active_round.id;
  update public.games set score = score + earned where id = p_game_id returning score into total;

  if p_round_number = 5 then
    update public.games set finished = true, finished_at = now() where id = p_game_id;
    return jsonb_build_object('city_name', target_city.name, 'lat', target_city.lat, 'lng', target_city.lng,
      'distance_km', round(distance::numeric, 1), 'points', earned, 'total_score', total,
      'finished', true, 'next_round', null, 'next_city_name', null);
  end if;

  if p_next_city_id is null then
    raise exception 'Brak miasta dla następnej rundy';
  end if;

  select * into next_city from public.cities where id = p_next_city_id and country = 'PL';
  if not found or exists (select 1 from public.rounds where game_id = p_game_id and city_id = p_next_city_id) then
    raise exception 'Następne miasto jest nieprawidłowe lub już wykorzystane';
  end if;

  insert into public.rounds (game_id, round_number, city_id) values (p_game_id, p_round_number + 1, next_city.id);

  return jsonb_build_object('city_name', target_city.name, 'lat', target_city.lat, 'lng', target_city.lng,
    'distance_km', round(distance::numeric, 1), 'points', earned, 'total_score', total,
    'finished', false, 'next_round', p_round_number + 1, 'next_city_name', next_city.name);
end;
$$;

revoke all on function public.start_game(text, bigint) from public, anon, authenticated;
revoke all on function public.submit_guess(uuid, integer, double precision, double precision, bigint) from public, anon, authenticated;
grant execute on function public.start_game(text, bigint) to service_role;
grant execute on function public.submit_guess(uuid, integer, double precision, double precision, bigint) to service_role;
grant select on public.cities to service_role;
grant all on public.games, public.rounds to service_role;
grant usage, select on all sequences in schema public to service_role;