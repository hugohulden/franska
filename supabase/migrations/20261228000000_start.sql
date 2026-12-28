-- Franska för två: tabeller, säkerhetsregler och funktioner.
-- All ändring av en pågående lektion går genom funktionerna längre ner,
-- så att två tryck samtidigt aldrig kan hoppa över ett steg.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 30),
  form text not null check (form in ('m', 'f')),
  created_at timestamptz not null default now()
);

create table public.couples (
  id uuid primary key default gen_random_uuid(),
  code text unique,
  code_expires_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.couple_members (
  couple_id uuid not null references public.couples (id) on delete cascade,
  user_id uuid not null unique references auth.users (id) on delete cascade,
  seat text not null check (seat in ('a', 'b')),
  last_seen_at timestamptz not null default now(),
  primary key (couple_id, seat)
);

create table public.lesson_sessions (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples (id) on delete cascade,
  lesson_id text not null,
  run_number int not null,
  starter_seat text not null check (starter_seat in ('a', 'b')),
  warmup text[] not null default '{}',
  step int not null default 0,
  phase text not null default 'redo',
  phase_started_at timestamptz not null default now(),
  paused_at timestamptz,
  ready text[] not null default '{}',
  answers jsonb not null default '{}'::jsonb,
  version int not null default 1,
  status text not null default 'active' check (status in ('active', 'completed', 'abandoned')),
  created_at timestamptz not null default now(),
  completed_at timestamptz
);
create unique index one_active_session on public.lesson_sessions (couple_id) where status = 'active';
create index sessions_by_couple on public.lesson_sessions (couple_id, created_at desc);

create table public.phrase_ratings (
  session_id uuid not null references public.lesson_sessions (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  phrase_id text not null,
  rating text not null check (rating in ('satt', 'osaker', 'kunde_inte')),
  created_at timestamptz not null default now(),
  primary key (session_id, user_id, phrase_id)
);

create table public.practice_days (
  couple_id uuid not null references public.couples (id) on delete cascade,
  day date not null,
  primary key (couple_id, day)
);

-- Hjälpfunktioner -----------------------------------------------------------

create function public.my_couple_id() returns uuid
language sql stable security definer set search_path = ''
as $$ select couple_id from public.couple_members where user_id = (select auth.uid()) $$;

create function public.is_my_partner(p_user uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.couple_members m
    where m.user_id = p_user and m.couple_id = public.my_couple_id()
  )
$$;

-- Versionsnumret låter mobilerna känna igen och strunta i gamla svar som kommer sent.
create function public.bump_version() returns trigger
language plpgsql set search_path = ''
as $$ begin new.version := old.version + 1; return new; end $$;
create trigger bump_version before update on public.lesson_sessions
  for each row execute function public.bump_version();

-- Row Level Security --------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.couples enable row level security;
alter table public.couple_members enable row level security;
alter table public.lesson_sessions enable row level security;
alter table public.phrase_ratings enable row level security;
alter table public.practice_days enable row level security;

create policy "läs egen och partnerns profil" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or public.is_my_partner(id));
create policy "skapa egen profil" on public.profiles for insert to authenticated
  with check (id = (select auth.uid()));
create policy "ändra egen profil" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "läs eget par" on public.couples for select to authenticated
  using (id = (select public.my_couple_id()));
create policy "läs egna medlemmar" on public.couple_members for select to authenticated
  using (couple_id = (select public.my_couple_id()));
create policy "läs egna lektioner" on public.lesson_sessions for select to authenticated
  using (couple_id = (select public.my_couple_id()));
create policy "läs egna övningsdagar" on public.practice_days for select to authenticated
  using (couple_id = (select public.my_couple_id()));
create policy "läs parets svar" on public.phrase_ratings for select to authenticated
  using (user_id = (select auth.uid()) or public.is_my_partner(user_id));

revoke all on public.profiles, public.couples, public.couple_members, public.lesson_sessions,
  public.phrase_ratings, public.practice_days from anon, authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select on public.couples, public.couple_members, public.lesson_sessions,
  public.phrase_ratings, public.practice_days to authenticated;

-- Para ihop -----------------------------------------------------------------

create function public.create_couple() returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_couple uuid;
  v_code text;
  v_alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v_bytes bytea;
begin
  if v_user is null then raise exception 'inte_inloggad'; end if;
  perform pg_advisory_xact_lock(hashtext(v_user::text));
  select couple_id into v_couple from public.couple_members where user_id = v_user;
  if v_couple is not null and (select count(*) from public.couple_members where couple_id = v_couple) = 2 then
    raise exception 'redan_ihopkopplad';
  end if;
  loop
    v_bytes := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
    v_code := '';
    -- Byte 6 och 8 i ett uuid är delvis fasta och används därför inte.
    for i in 0..5 loop
      v_code := v_code || substr(v_alphabet, 1 + get_byte(v_bytes, i) % 31, 1);
    end loop;
    exit when not exists (select 1 from public.couples where code = v_code);
  end loop;
  if v_couple is null then
    insert into public.couples (code, code_expires_at) values (v_code, now() + interval '24 hours')
      returning id into v_couple;
    insert into public.couple_members (couple_id, user_id, seat) values (v_couple, v_user, 'a');
  else
    update public.couples set code = v_code, code_expires_at = now() + interval '24 hours' where id = v_couple;
  end if;
  return v_code;
end $$;

create function public.join_couple(p_code text) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_couple uuid;
  v_old uuid;
begin
  if v_user is null then raise exception 'inte_inloggad'; end if;
  perform pg_advisory_xact_lock(hashtext(v_user::text));
  select couple_id into v_old from public.couple_members where user_id = v_user;
  if v_old is not null and (select count(*) from public.couple_members where couple_id = v_old) = 2 then
    raise exception 'redan_ihopkopplad';
  end if;
  select id into v_couple from public.couples
    where code = upper(regexp_replace(p_code, '[^A-Za-z0-9]', '', 'g')) and code_expires_at > now()
    for update;
  if v_couple is null then raise exception 'fel_kod'; end if;
  if v_couple = v_old then raise exception 'egen_kod'; end if;
  -- Om båda råkade trycka på "Skapa kod" tas det tomma paret bort.
  if v_old is not null then delete from public.couples where id = v_old; end if;
  insert into public.couple_members (couple_id, user_id, seat) values (v_couple, v_user, 'b');
  update public.couples set code = null, code_expires_at = null where id = v_couple;
  return v_couple;
end $$;

-- Lektionen -----------------------------------------------------------------

create function public.start_lesson(p_lesson_id text, p_warmup text[]) returns public.lesson_sessions
language plpgsql security definer set search_path = ''
as $$
declare
  v_couple uuid := public.my_couple_id();
  v_row public.lesson_sessions;
  v_run int;
begin
  if v_couple is null or (select count(*) from public.couple_members where couple_id = v_couple) < 2 then
    raise exception 'inget_par';
  end if;
  perform 1 from public.couples where id = v_couple for update;
  select * into v_row from public.lesson_sessions where couple_id = v_couple and status = 'active';
  if found then return v_row; end if;
  select count(*) into v_run from public.lesson_sessions
    where couple_id = v_couple and lesson_id = p_lesson_id and status = 'completed';
  insert into public.lesson_sessions (couple_id, lesson_id, run_number, starter_seat, warmup)
    values (v_couple, p_lesson_id, v_run, case when v_run % 2 = 0 then 'a' else 'b' end, coalesce(p_warmup, '{}'))
    returning * into v_row;
  return v_row;
end $$;

-- Går till nästa (eller föregående) steg, men bara om mobilen som trycker
-- fortfarande ser rätt steg. Med p_need_both väntar vi in båda.
create function public.advance_step(
  p_session uuid, p_step int, p_target int, p_next_phase text,
  p_need_both boolean default false, p_answer jsonb default null, p_finish boolean default false
) returns public.lesson_sessions
language plpgsql security definer set search_path = ''
as $$
declare
  v_row public.lesson_sessions;
  v_seat text;
  v_ready text[];
  v_answers jsonb;
begin
  select * into v_row from public.lesson_sessions
    where id = p_session and couple_id = public.my_couple_id() for update;
  if not found then raise exception 'ingen_lektion'; end if;
  if v_row.status <> 'active' or v_row.step <> p_step or v_row.paused_at is not null then return v_row; end if;
  if p_target < 0 or abs(p_target - p_step) <> 1 then raise exception 'ogiltigt_steg'; end if;
  select seat into v_seat from public.couple_members where user_id = auth.uid();

  v_answers := v_row.answers;
  if p_answer is not null then
    if pg_column_size(p_answer) > 4000 then raise exception 'for_stort_svar'; end if;
    v_answers := jsonb_set(v_answers, array[p_step::text],
      coalesce(v_answers -> p_step::text, '{}'::jsonb) || jsonb_build_object(v_seat, p_answer));
  end if;

  if p_need_both and p_target > p_step then
    v_ready := case when v_seat = any (v_row.ready) then v_row.ready else v_row.ready || v_seat end;
    if cardinality(v_ready) < 2 then
      update public.lesson_sessions set ready = v_ready, answers = v_answers where id = p_session returning * into v_row;
      return v_row;
    end if;
  end if;

  if p_finish and p_target > p_step then
    update public.lesson_sessions
      set status = 'completed', completed_at = now(), ready = '{}', answers = v_answers, step = p_target
      where id = p_session returning * into v_row;
    insert into public.practice_days (couple_id, day)
      values (v_row.couple_id, (now() at time zone 'Europe/Stockholm')::date) on conflict do nothing;
    return v_row;
  end if;

  update public.lesson_sessions set
      step = p_target,
      ready = '{}',
      answers = case when p_target < p_step then v_answers - p_target::text else v_answers end,
      phase_started_at = case when phase is distinct from p_next_phase then now() else phase_started_at end,
      phase = p_next_phase
    where id = p_session returning * into v_row;
  return v_row;
end $$;

create function public.set_paused(p_session uuid, p_paused boolean) returns public.lesson_sessions
language plpgsql security definer set search_path = ''
as $$
declare v_row public.lesson_sessions;
begin
  select * into v_row from public.lesson_sessions
    where id = p_session and couple_id = public.my_couple_id() for update;
  if not found then raise exception 'ingen_lektion'; end if;
  if v_row.status <> 'active' or (v_row.paused_at is not null) = p_paused then return v_row; end if;
  update public.lesson_sessions set
      phase_started_at = case when p_paused then phase_started_at else phase_started_at + (now() - paused_at) end,
      paused_at = case when p_paused then now() else null end
    where id = p_session returning * into v_row;
  return v_row;
end $$;

create function public.abandon_lesson(p_session uuid) returns void
language sql security definer set search_path = ''
as $$
  update public.lesson_sessions set status = 'abandoned'
  where id = p_session and couple_id = public.my_couple_id() and status = 'active'
$$;

create function public.save_ratings(p_session uuid, p_ratings jsonb) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.lesson_sessions where id = p_session and couple_id = public.my_couple_id()) then
    raise exception 'ingen_lektion';
  end if;
  insert into public.phrase_ratings (session_id, user_id, phrase_id, rating)
    select p_session, auth.uid(), key, value from jsonb_each_text(p_ratings)
    on conflict (session_id, user_id, phrase_id) do update set rating = excluded.rating, created_at = now();
end $$;

-- Körs var femte sekund: säger att jag är här, och hämtar läget om realtid tappats.
create function public.sync_state() returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare v_couple uuid := public.my_couple_id();
begin
  update public.couple_members set last_seen_at = now() where user_id = auth.uid();
  return jsonb_build_object(
    'server_now', now(),
    'members', (select count(*) from public.couple_members where couple_id = v_couple),
    'partner_seen_at', (select last_seen_at from public.couple_members where couple_id = v_couple and user_id <> auth.uid()),
    'session', (select to_jsonb(s) from public.lesson_sessions s where couple_id = v_couple and status = 'active')
  );
end $$;

revoke execute on all functions in schema public from public, anon;
grant execute on function public.my_couple_id(), public.is_my_partner(uuid), public.create_couple(),
  public.join_couple(text), public.start_lesson(text, text[]),
  public.advance_step(uuid, int, int, text, boolean, jsonb, boolean), public.set_paused(uuid, boolean),
  public.abandon_lesson(uuid), public.save_ratings(uuid, jsonb), public.sync_state() to authenticated;

alter publication supabase_realtime add table public.lesson_sessions;
