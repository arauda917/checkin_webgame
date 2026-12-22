-- Check-In Arena: Tabellen, Zugriffsregeln (RLS) und Spiellogik als Funktionen.
-- Im Supabase-Dashboard unter "SQL Editor" einfügen und ausführen.
-- Voraussetzung: Authentication > Sign In / Providers > "Allow anonymous sign-ins" ist aktiv.

-- ---------------------------------------------------------------- Tabellen

create table public.rooms (
  id          text primary key check (id ~ '^[A-Z0-9]{4,8}$'),
  created_by  uuid not null,
  status      text not null default 'running' check (status in ('running', 'finished')),
  current_id  uuid,                              -- aktuell sprechende Person (players.id)
  turn_no     int  not null default 0,           -- schützt vor Doppelklicks
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null default now() + interval '24 hours'
);

create table public.players (
  id          uuid primary key default gen_random_uuid(),
  room_id     text not null references public.rooms (id) on delete cascade,
  user_id     uuid,                              -- Gerät der Person; NULL = Gast
  added_by    uuid not null,
  name        text not null check (char_length(name) between 1 and 24),
  animal      text not null,
  state       text not null default 'waiting'
              check (state in ('waiting', 'speaking', 'done', 'absent', 'removed')),
  energy      smallint check (energy between 1 and 5),
  spoke_order int,
  joined_at   timestamptz not null default now()
);

create unique index players_room_name_uq   on public.players (room_id, lower(name)) where state <> 'removed';
create unique index players_room_animal_uq on public.players (room_id, animal)      where state <> 'removed';
create unique index players_room_user_uq   on public.players (room_id, user_id)     where user_id is not null and state <> 'removed';
create index players_room_idx on public.players (room_id);

-- ---------------------------------------------------------------- Zugriff

create or replace function public.is_member(p_room text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.players
    where room_id = p_room and state <> 'removed' and (user_id = auth.uid() or added_by = auth.uid())
  ) or exists (select 1 from public.rooms where id = p_room and created_by = auth.uid());
$$;

alter table public.rooms   enable row level security;
alter table public.players enable row level security;

-- Clients dürfen nur lesen, und nur in Räumen, in denen sie Mitglied sind.
-- Alle Änderungen laufen über die Funktionen weiter unten.
create policy rooms_select   on public.rooms   for select to authenticated using (public.is_member(id));
create policy players_select on public.players for select to authenticated using (public.is_member(room_id));

revoke all on public.rooms, public.players from anon, authenticated;
grant select on public.rooms, public.players to authenticated;

-- ---------------------------------------------------------------- Hilfsfunktionen (intern)

create or replace function public._animals() returns text[] language sql immutable as $$
  select array['🦊','🐼','🐨','🐸','🦉','🐙','🐧','🐯','🦁','🐮','🐷','🐵',
               '🐰','🐻','🐹','🦄','🐢','🦔','🦦','🐥','🐳','🦒','🦋','🐝'];
$$;

create or replace function public._clean_name(p_name text) returns text language plpgsql immutable as $$
declare n text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
begin
  if char_length(n) < 1 or char_length(n) > 24 then
    raise exception 'invalid_name' using errcode = 'P0001';
  end if;
  return n;
end $$;

create or replace function public._insert_player(p_room text, p_name text, p_user uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  n text := public._clean_name(p_name);
  free text[];
  pid uuid;
begin
  select coalesce(array_agg(a), '{}') into free
    from unnest(public._animals()) a
   where a not in (select animal from players where room_id = p_room and state <> 'removed');
  if array_length(free, 1) is null then raise exception 'room_full' using errcode = 'P0001'; end if;
  if exists (select 1 from players where room_id = p_room and state <> 'removed' and lower(name) = lower(n)) then
    raise exception 'name_taken' using errcode = 'P0001';
  end if;
  insert into players (room_id, user_id, added_by, name, animal)
  values (p_room, p_user, auth.uid(), n, free[1 + floor(random() * array_length(free, 1))::int])
  returning id into pid;
  return pid;
end $$;

-- Wählt zufällig die nächste wartende Person (außer p_exclude, falls es Alternativen gibt) oder beendet den Check-in.
create or replace function public._pick(p_room text, p_exclude uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare chosen uuid;
begin
  select id into chosen from players
   where room_id = p_room and state = 'waiting' and id is distinct from p_exclude
   order by random() limit 1;
  if chosen is null then
    select id into chosen from players where room_id = p_room and state = 'waiting' order by random() limit 1;
  end if;
  if chosen is null then
    update rooms set status = 'finished', current_id = null, turn_no = turn_no + 1 where id = p_room;
    return null;
  end if;
  update players set state = 'speaking',
         spoke_order = (select coalesce(max(spoke_order), 0) + 1 from players where room_id = p_room)
   where id = chosen;
  update rooms set current_id = chosen, turn_no = turn_no + 1 where id = p_room;
  return chosen;
end $$;

-- Sperrt den Raum, prüft Mitgliedschaft, Laufzeit und Zugnummer.
create or replace function public._lock_room(p_code text, p_expected int)
returns public.rooms language plpgsql security definer set search_path = public as $$
declare r rooms;
begin
  select * into r from rooms where id = upper(btrim(p_code)) for update;
  if not found or r.expires_at < now() then raise exception 'room_not_found' using errcode = 'P0001'; end if;
  if not public.is_member(r.id) then raise exception 'not_member' using errcode = 'P0001'; end if;
  if p_expected is not null and r.turn_no <> p_expected then raise exception 'stale_turn' using errcode = 'P0001'; end if;
  return r;
end $$;

-- ---------------------------------------------------------------- Öffentliche Funktionen

create or replace function public.create_room(p_name text)
returns text language plpgsql security definer set search_path = public as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  code text; tries int := 0;
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = 'P0001'; end if;
  perform public._clean_name(p_name);
  loop
    code := '';
    for i in 1..5 loop code := code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1); end loop;
    begin
      insert into rooms (id, created_by) values (code, auth.uid());
      exit;
    exception when unique_violation then
      tries := tries + 1;
      if tries > 20 then raise; end if;
    end;
  end loop;
  perform public._insert_player(code, p_name, auth.uid());
  return code;
end $$;

create or replace function public.join_room(p_code text, p_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare r rooms; pid uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = 'P0001'; end if;
  select * into r from rooms where id = upper(btrim(p_code)) for update;
  if not found or r.expires_at < now() then raise exception 'room_not_found' using errcode = 'P0001'; end if;
  select id into pid from players where room_id = r.id and user_id = auth.uid() and state <> 'removed';
  if pid is not null then return pid; end if;                  -- erneuter Beitritt nach Reload
  if r.status = 'finished' then raise exception 'room_finished' using errcode = 'P0001'; end if;
  return public._insert_player(r.id, p_name, auth.uid());
end $$;

create or replace function public.add_guest(p_code text, p_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare r rooms;
begin
  r := public._lock_room(p_code, null);
  if r.status = 'finished' then raise exception 'room_finished' using errcode = 'P0001'; end if;
  return public._insert_player(r.id, p_name, null);
end $$;

create or replace function public.remove_player(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare p players; r rooms;
begin
  select * into p from players where id = p_id;
  if not found then return; end if;
  r := public._lock_room(p.room_id, null);
  if not (r.created_by = auth.uid() or p.added_by = auth.uid() or p.user_id = auth.uid()) then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  if p.state = 'speaking' then raise exception 'is_speaking' using errcode = 'P0001'; end if;
  update players set state = 'removed' where id = p_id;
  -- War die entfernte Person die letzte wartende und niemand spricht, ist der Check-in vorbei.
  if r.status = 'running' and r.current_id is null
     and not exists (select 1 from players where room_id = r.id and state = 'waiting')
     and exists (select 1 from players where room_id = r.id and state = 'done') then
    update rooms set status = 'finished', turn_no = turn_no + 1 where id = r.id;
  end if;
end $$;

-- Großer Knopf: beendet den aktuellen Zug und wählt zufällig die nächste Person.
create or replace function public.pick_next(p_code text, p_expected_turn int)
returns uuid language plpgsql security definer set search_path = public as $$
declare r rooms;
begin
  r := public._lock_room(p_code, p_expected_turn);
  if r.status <> 'running' then raise exception 'room_finished' using errcode = 'P0001'; end if;
  if r.current_id is not null then
    update players set state = 'done' where id = r.current_id and state = 'speaking';
  end if;
  return public._pick(r.id, null);
end $$;

-- "Nicht da? Nochmal drehen": die Person geht zurück in den Topf (nur solange sie noch keine Energie gesetzt hat).
create or replace function public.reroll(p_code text, p_expected_turn int)
returns uuid language plpgsql security definer set search_path = public as $$
declare r rooms; cur uuid;
begin
  r := public._lock_room(p_code, p_expected_turn);
  cur := r.current_id;
  if cur is null then raise exception 'no_speaker' using errcode = 'P0001'; end if;
  if exists (select 1 from players where id = cur and energy is not null) then
    raise exception 'already_answered' using errcode = 'P0001';
  end if;
  update players set state = 'waiting', spoke_order = null where id = cur;
  return public._pick(r.id, cur);
end $$;

-- Letzte übrig gebliebene Person ist nicht da: überspringen.
create or replace function public.skip_current(p_code text, p_expected_turn int)
returns uuid language plpgsql security definer set search_path = public as $$
declare r rooms; cur uuid;
begin
  r := public._lock_room(p_code, p_expected_turn);
  cur := r.current_id;
  if cur is null then raise exception 'no_speaker' using errcode = 'P0001'; end if;
  update players set state = 'absent', spoke_order = null, energy = null where id = cur;
  return public._pick(r.id, null);
end $$;

-- Energie setzen. Nur die sprechende Person selbst (oder irgendwer für einen Gast).
-- Haben danach alle ihre Batterie angegeben, ist der Check-in vorbei.
create or replace function public.set_energy(p_id uuid, p_level int)
returns void language plpgsql security definer set search_path = public as $$
declare p players; r rooms;
begin
  select * into p from players where id = p_id;
  if not found then raise exception 'player_not_found' using errcode = 'P0001'; end if;
  r := public._lock_room(p.room_id, null);
  if p.state <> 'speaking' or r.current_id <> p.id then raise exception 'not_your_turn' using errcode = 'P0001'; end if;
  if not (p.user_id = auth.uid() or (p.user_id is null and public.is_member(p.room_id))) then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  if p_level is null or p_level < 1 or p_level > 5 then raise exception 'invalid_level' using errcode = 'P0001'; end if;
  update players set energy = p_level where id = p.id;
  if not exists (select 1 from players where room_id = r.id and state = 'waiting') then
    update players set state = 'done' where id = p.id;
    update rooms set status = 'finished', current_id = null, turn_no = turn_no + 1 where id = r.id;
  end if;
end $$;

-- Nochmal spielen (nur die Person, die den Raum erstellt hat).
create or replace function public.restart_room(p_code text)
returns void language plpgsql security definer set search_path = public as $$
declare r rooms;
begin
  r := public._lock_room(p_code, null);
  if r.created_by <> auth.uid() then raise exception 'forbidden' using errcode = 'P0001'; end if;
  update players set state = 'waiting', energy = null, spoke_order = null
   where room_id = r.id and state <> 'removed';
  update rooms set status = 'running', current_id = null, turn_no = turn_no + 1,
                   expires_at = now() + interval '24 hours'
   where id = r.id;
end $$;

-- Aufräumen abgelaufener Räume (Spieler werden per Cascade mitgelöscht).
create or replace function public.cleanup_rooms() returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  delete from rooms where expires_at < now();
  get diagnostics n = row_count;
  return n;
end $$;

-- Funktionen nur für angemeldete Personen freigeben (interne mit "_" bleiben gesperrt).
revoke all on function
  public.create_room(text), public.join_room(text, text), public.add_guest(text, text),
  public.remove_player(uuid), public.pick_next(text, int), public.reroll(text, int),
  public.skip_current(text, int), public.set_energy(uuid, int), public.restart_room(text),
  public.cleanup_rooms(), public._insert_player(text, text, uuid), public._pick(text, uuid),
  public._lock_room(text, int), public._clean_name(text), public._animals(), public.is_member(text)
  from public, anon, authenticated;
grant execute on function
  public.create_room(text), public.join_room(text, text), public.add_guest(text, text),
  public.remove_player(uuid), public.pick_next(text, int), public.reroll(text, int),
  public.skip_current(text, int), public.set_energy(uuid, int), public.restart_room(text)
  to authenticated;
-- is_member wird von den RLS-Regeln im Namen der anfragenden Person aufgerufen.
grant execute on function public.is_member(text) to authenticated;

-- ---------------------------------------------------------------- Realtime

alter table public.rooms   replica identity full;
alter table public.players replica identity full;
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.rooms, public.players;
  end if;
end $$;

-- Optional (Dashboard > Database > Extensions > pg_cron aktivieren), dann einmal ausführen:
--   select cron.schedule('checkin-cleanup', '17 * * * *', 'select public.cleanup_rooms()');
