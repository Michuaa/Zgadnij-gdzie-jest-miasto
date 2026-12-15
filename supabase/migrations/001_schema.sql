create table if not exists public.rundy (
  id bigint generated always as identity primary key,
  uzytkownik_id bigint not null references public.uzytkownicy(id) on delete cascade,
  numer_rundy smallint not null check (numer_rundy between 1 and 5),
  miasto_id bigint not null references public.miasta(id),
  guessed_lat double precision,
  guessed_lng double precision,
  distance_km double precision,
  points integer check (points between 0 and 5000),
  created_at timestamptz not null default now(),
  unique (uzytkownik_id, numer_rundy),
  unique (uzytkownik_id, miasto_id),
  check ((guessed_lat is null) = (guessed_lng is null))
);

create index if not exists rundy_user_idx on public.rundy (uzytkownik_id, numer_rundy);

alter table public.rundy enable row level security;

drop function if exists public.start_game(text);
drop function if exists public.start_game(text, bigint);
drop function if exists public.submit_guess(uuid, integer, double precision, double precision);
drop function if exists public.submit_guess(uuid, integer, double precision, double precision, bigint);
drop function if exists public.submit_guess(bigint, integer, double precision, double precision, bigint);
drop function if exists public.get_ranking();

create function public.start_game(p_nickname text, p_city_id bigint)
returns table (game_id text, round_number integer, city_name text)
language plpgsql
security definer
set search_path = public
as $$
declare
  selected_user bigint;
  selected_city public.miasta%rowtype;
begin
  if p_nickname is null or char_length(btrim(p_nickname)) not between 2 and 20 then
    raise exception 'Nick musi mieć od 2 do 20 znaków';
  end if;

  select * into selected_city from public.miasta where id = p_city_id and country = 'PL';
  if not found then
    raise exception 'Nie znaleziono wylosowanego polskiego miasta.';
  end if;

  insert into public.uzytkownicy (nazwa, wynik) values (btrim(p_nickname), 0) returning id into selected_user;
  insert into public.rundy (uzytkownik_id, numer_rundy, miasto_id) values (selected_user, 1, selected_city.id);
  return query select selected_user::text, 1, selected_city.name;
end;
$$;

create function public.submit_guess(p_user_id bigint, p_round_number integer, p_lat double precision, p_lng double precision, p_next_city_id bigint)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  active_round public.rundy%rowtype;
  target_city public.miasta%rowtype;
  distance double precision;
  earned integer;
  total bigint;
  next_city public.miasta%rowtype;
begin
  if p_lat is null or p_lng is null or p_lat not between 48.9 and 55.0 or p_lng not between 13.9 and 24.31 then
    raise exception 'Wskaż punkt w granicach Polski';
  end if;

  perform 1 from public.uzytkownicy where id = p_user_id for update;
  if not found then
    raise exception 'Gra nie istnieje albo jest zakończona';
  end if;

  select * into active_round from public.rundy
  where uzytkownik_id = p_user_id and numer_rundy = p_round_number for update;
  if not found or active_round.guessed_lat is not null then
    raise exception 'Ta runda jest nieaktywna lub została już zatwierdzona';
  end if;

  if p_round_number <> (select count(*) from public.rundy where uzytkownik_id = p_user_id and guessed_lat is not null) + 1 then
    raise exception 'Nie można pominąć rundy';
  end if;

  select * into target_city from public.miasta where id = active_round.miasto_id;
  distance := 6371 * 2 * asin(sqrt(
    power(sin(radians(target_city.lat - p_lat) / 2), 2) +
    cos(radians(p_lat)) * cos(radians(target_city.lat)) * power(sin(radians(target_city.lng - p_lng) / 2), 2)
  ));
  earned := round(5000 * exp(-distance / 150));

  update public.rundy set guessed_lat = p_lat, guessed_lng = p_lng, distance_km = distance, points = earned
  where id = active_round.id;
  update public.uzytkownicy set wynik = coalesce(wynik, 0) + earned where id = p_user_id returning wynik into total;

  if p_round_number = 5 then
    return jsonb_build_object('city_name', target_city.name, 'lat', target_city.lat, 'lng', target_city.lng,
      'distance_km', round(distance::numeric, 1), 'points', earned, 'total_score', total,
      'finished', true, 'next_round', null, 'next_city_name', null);
  end if;

  if p_next_city_id is null then
    raise exception 'Brak miasta dla następnej rundy';
  end if;

  select * into next_city from public.miasta where id = p_next_city_id and country = 'PL';
  if not found or exists (select 1 from public.rundy where uzytkownik_id = p_user_id and miasto_id = p_next_city_id) then
    raise exception 'Następne miasto jest nieprawidłowe lub już wykorzystane';
  end if;

  insert into public.rundy (uzytkownik_id, numer_rundy, miasto_id) values (p_user_id, p_round_number + 1, next_city.id);

  return jsonb_build_object('city_name', target_city.name, 'lat', target_city.lat, 'lng', target_city.lng,
    'distance_km', round(distance::numeric, 1), 'points', earned, 'total_score', total,
    'finished', false, 'next_round', p_round_number + 1, 'next_city_name', next_city.name);
end;
$$;

create function public.get_ranking()
returns table (nickname text, score bigint)
language sql
security definer
set search_path = public
as $$
  select u.nazwa::text, coalesce(u.wynik, 0)::bigint
  from public.uzytkownicy u
  where (select count(*) from public.rundy r where r.uzytkownik_id = u.id and r.guessed_lat is not null) = 5
  order by coalesce(u.wynik, 0) desc
  limit 20;
$$;

revoke all on function public.start_game(text, bigint) from public, anon, authenticated;
revoke all on function public.submit_guess(bigint, integer, double precision, double precision, bigint) from public, anon, authenticated;
revoke all on function public.get_ranking() from public, anon, authenticated;
grant execute on function public.start_game(text, bigint) to service_role;
grant execute on function public.submit_guess(bigint, integer, double precision, double precision, bigint) to service_role;
grant execute on function public.get_ranking() to service_role;
grant select on public.miasta to service_role;
grant all on public.uzytkownicy, public.rundy to service_role;
grant usage, select on all sequences in schema public to service_role;