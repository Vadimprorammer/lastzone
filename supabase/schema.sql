-- =====================================================================
-- LAST ZONE Multiplayer — полная схема базы данных Supabase
-- Версия схемы: 1 (LAST ZONE Alpha 3.2 Multiplayer)
--
-- Как выполнить: Supabase → SQL Editor → New query → вставить ВЕСЬ файл → Run.
-- Скрипт можно запускать повторно: таблицы создаются через IF NOT EXISTS,
-- функции через CREATE OR REPLACE, политики и триггеры пересоздаются.
-- Данные при повторном запуске НЕ удаляются.
--
-- Что создаётся:
--   profiles        — игровые никнеймы (пароли здесь НЕ хранятся, ими управляет Supabase Auth)
--   worlds          — миры: seed, версия генерации, общий world_state, ревизия, код приглашения
--   world_members   — участники мира (owner / member)
--   player_saves    — личные сохранения игроков (одно на игрока в каждом мире)
--   join_attempts   — журнал попыток входа по коду (защита от перебора кодов)
--   RPC-функции     — все изменения идут через функции с проверкой auth.uid() и членства
--   RLS             — включён на всех таблицах
--   Realtime        — политики для приватных каналов "world:<uuid>" (Broadcast + Presence)
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. ТАБЛИЦЫ
-- ---------------------------------------------------------------------

create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  username    text not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint profiles_username_format
    check (username ~ '^[A-Za-z0-9_А-Яа-яЁёІіЇїЄєҐґ-]{3,20}$')
);
create unique index if not exists profiles_username_lower_uq on public.profiles (lower(username));

create table if not exists public.worlds (
  id              uuid primary key default gen_random_uuid(),
  owner_id        uuid not null references auth.users(id) on delete cascade,
  name            text not null,
  seed            bigint not null,
  world_version   integer not null default 2,
  save_version    integer not null default 1,
  invite_code     text not null,
  world_state     jsonb not null default '{}'::jsonb,
  revision        bigint not null default 0,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  last_played_at  timestamptz not null default now(),
  constraint worlds_name_len      check (char_length(btrim(name)) between 1 and 40),
  constraint worlds_seed_range    check (seed > 0 and seed < 4294967296),
  constraint worlds_version_range check (world_version between 1 and 1000),
  constraint worlds_save_version  check (save_version between 1 and 1000),
  constraint worlds_invite_format check (invite_code ~ '^LZ-[A-Z0-9]{6}$'),
  constraint worlds_state_object  check (jsonb_typeof(world_state) = 'object')
);
create unique index if not exists worlds_invite_code_uq on public.worlds (invite_code);
create index if not exists worlds_owner_idx on public.worlds (owner_id);

create table if not exists public.world_members (
  world_id   uuid not null references public.worlds(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  role       text not null default 'member',
  joined_at  timestamptz not null default now(),
  primary key (world_id, user_id),
  constraint world_members_role check (role in ('owner', 'member'))
);
create index if not exists world_members_user_idx on public.world_members (user_id);

create table if not exists public.player_saves (
  world_id      uuid not null,
  user_id       uuid not null,
  player_state  jsonb not null default '{}'::jsonb,
  revision      bigint not null default 0,
  updated_at    timestamptz not null default now(),
  primary key (world_id, user_id),
  -- личное сохранение существует только пока игрок является участником мира;
  -- удаление мира или участника каскадно удаляет сохранение
  constraint player_saves_member_fk foreign key (world_id, user_id)
    references public.world_members (world_id, user_id) on delete cascade,
  constraint player_saves_state_object check (jsonb_typeof(player_state) = 'object')
);
create index if not exists player_saves_user_idx on public.player_saves (user_id);

create table if not exists public.join_attempts (
  id            bigint generated always as identity primary key,
  user_id       uuid not null references auth.users(id) on delete cascade,
  attempted_at  timestamptz not null default now(),
  success       boolean not null default false
);
create index if not exists join_attempts_user_time_idx on public.join_attempts (user_id, attempted_at desc);

-- ---------------------------------------------------------------------
-- 2. ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ (security definer, фиксированный search_path)
-- ---------------------------------------------------------------------

create or replace function public.lz_is_world_member(p_world_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.world_members m
    where m.world_id = p_world_id and m.user_id = auth.uid()
  );
$$;

create or replace function public.lz_is_world_owner(p_world_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.worlds w
    where w.id = p_world_id and w.owner_id = auth.uid()
  );
$$;

create or replace function public.lz_shares_world_with(p_user_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.world_members a
    join public.world_members b on b.world_id = a.world_id
    where a.user_id = auth.uid() and b.user_id = p_user_id
  );
$$;

-- доступ к Realtime-каналу "world:<uuid>" только для участников этого мира
create or replace function public.lz_topic_member(p_topic text)
returns boolean
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or p_topic is null then
    return false;
  end if;
  if p_topic !~ '^world:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;
  return public.lz_is_world_member(substring(p_topic from 7)::uuid);
end;
$$;

-- криптостойкий код из 6 символов (алфавит без похожих символов 0/O, 1/I)
create or replace function public.lz_random_code(p_len integer)
returns text
language plpgsql volatile
set search_path = ''
as $$
declare
  v_alpha constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_out   text := '';
  v_bytes bytea;
  v_i     integer := 0;
begin
  if p_len is null or p_len < 1 or p_len > 12 then
    raise exception 'LZ_BAD_INPUT';
  end if;
  -- gen_random_uuid() использует криптографический генератор PostgreSQL.
  -- Берём только полностью случайные байты UUID v4 (0..5 и 10..15); 256 делится на 32 без остатка.
  v_bytes := uuid_send(gen_random_uuid());
  while char_length(v_out) < p_len loop
    if v_i > 11 then
      v_bytes := uuid_send(gen_random_uuid());
      v_i := 0;
    end if;
    v_out := v_out || substr(v_alpha, (get_byte(v_bytes, case when v_i < 6 then v_i else v_i + 4 end) % 32) + 1, 1);
    v_i := v_i + 1;
  end loop;
  return v_out;
end;
$$;

create or replace function public.lz_valid_username(p_name text)
returns boolean
language sql immutable
set search_path = ''
as $$
  select p_name is not null and p_name ~ '^[A-Za-z0-9_А-Яа-яЁёІіЇїЄєҐґ-]{3,20}$';
$$;

-- ---------------------------------------------------------------------
-- 3. ТРИГГЕРЫ
-- ---------------------------------------------------------------------

create or replace function public.lz_touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists lz_profiles_touch on public.profiles;
create trigger lz_profiles_touch before update on public.profiles
  for each row execute function public.lz_touch_updated_at();

-- защита: никто не может сменить владельца мира, seed или код приглашения прямым UPDATE
create or replace function public.lz_worlds_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.owner_id is distinct from old.owner_id then
    raise exception 'LZ_OWNER_IMMUTABLE';
  end if;
  if new.seed is distinct from old.seed or new.world_version is distinct from old.world_version then
    raise exception 'LZ_SEED_IMMUTABLE';
  end if;
  return new;
end;
$$;

drop trigger if exists lz_worlds_guard on public.worlds;
create trigger lz_worlds_guard before update on public.worlds
  for each row execute function public.lz_worlds_guard();

-- профиль создаётся автоматически при регистрации (никнейм берётся из метаданных регистрации)
create or replace function public.lz_handle_new_user()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_name text;
  v_try  text;
  v_n    integer := 0;
begin
  v_name := btrim(coalesce(new.raw_user_meta_data ->> 'username', ''));
  if not public.lz_valid_username(v_name) then
    v_name := 'player';
  end if;
  v_try := v_name;
  while exists (select 1 from public.profiles p where lower(p.username) = lower(v_try)) loop
    v_n := v_n + 1;
    v_try := left(v_name, 15) || '_' || (1000 + floor(random() * 9000))::integer::text;
    exit when v_n > 25;
  end loop;
  insert into public.profiles (id, username) values (new.id, v_try)
  on conflict (id) do nothing;
  return new;
exception when others then
  -- регистрация никогда не блокируется из-за профиля: игра создаст его при первом входе (lz_ensure_profile)
  return new;
end;
$$;

drop trigger if exists lz_on_auth_user_created on auth.users;
create trigger lz_on_auth_user_created after insert on auth.users
  for each row execute function public.lz_handle_new_user();

-- ---------------------------------------------------------------------
-- 4. RPC-ФУНКЦИИ (вызываются из браузера; каждая проверяет auth.uid())
-- ---------------------------------------------------------------------

-- свободен ли никнейм (проверка перед регистрацией)
create or replace function public.lz_username_available(p_name text)
returns boolean
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if not public.lz_valid_username(btrim(coalesce(p_name, ''))) then
    return false;
  end if;
  return not exists (select 1 from public.profiles p where lower(p.username) = lower(btrim(p_name)));
end;
$$;

-- создать профиль, если его нет (например, если почта подтверждалась позже)
create or replace function public.lz_ensure_profile(p_username text)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid  uuid := auth.uid();
  v_name text;
  v_try  text;
  v_n    integer := 0;
  v_row  public.profiles;
begin
  if v_uid is null then raise exception 'LZ_AUTH'; end if;
  select * into v_row from public.profiles where id = v_uid;
  if found then
    return jsonb_build_object('id', v_row.id, 'username', v_row.username);
  end if;
  v_name := btrim(coalesce(p_username, ''));
  if not public.lz_valid_username(v_name) then v_name := 'player'; end if;
  v_try := v_name;
  while exists (select 1 from public.profiles p where lower(p.username) = lower(v_try)) loop
    v_n := v_n + 1;
    v_try := left(v_name, 15) || '_' || (1000 + floor(random() * 9000))::integer::text;
    if v_n > 25 then raise exception 'LZ_USERNAME_TAKEN'; end if;
  end loop;
  insert into public.profiles (id, username) values (v_uid, v_try)
  on conflict (id) do nothing;
  select * into v_row from public.profiles where id = v_uid;
  return jsonb_build_object('id', v_row.id, 'username', v_row.username);
end;
$$;

-- создать мир: владелец = текущий пользователь, уникальный код приглашения
create or replace function public.lz_create_world(p_name text, p_seed bigint, p_world_version integer, p_save_version integer)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid   uuid := auth.uid();
  v_name  text := btrim(coalesce(p_name, ''));
  v_code  text;
  v_id    uuid;
  v_count integer;
  v_try   integer := 0;
begin
  if v_uid is null then raise exception 'LZ_AUTH'; end if;
  if char_length(v_name) < 1 or char_length(v_name) > 40 then raise exception 'LZ_BAD_NAME'; end if;
  if p_seed is null or p_seed <= 0 or p_seed >= 4294967296 then raise exception 'LZ_BAD_INPUT'; end if;
  if p_world_version is null or p_world_version < 1 or p_world_version > 1000 then raise exception 'LZ_BAD_INPUT'; end if;
  if p_save_version is null or p_save_version < 1 or p_save_version > 1000 then raise exception 'LZ_BAD_INPUT'; end if;
  if not exists (select 1 from public.profiles where id = v_uid) then raise exception 'LZ_NO_PROFILE'; end if;
  select count(*) into v_count from public.worlds where owner_id = v_uid;
  if v_count >= 20 then raise exception 'LZ_TOO_MANY_WORLDS'; end if;
  loop
    v_try := v_try + 1;
    v_code := 'LZ-' || public.lz_random_code(6);
    begin
      insert into public.worlds (owner_id, name, seed, world_version, save_version, invite_code, world_state)
      values (v_uid, v_name, p_seed, p_world_version, p_save_version, v_code, '{}'::jsonb)
      returning id into v_id;
      exit;
    exception when unique_violation then
      if v_try >= 10 then raise exception 'LZ_CODE_FAILED'; end if;
    end;
  end loop;
  insert into public.world_members (world_id, user_id, role) values (v_id, v_uid, 'owner');
  return (
    select jsonb_build_object('id', w.id, 'name', w.name, 'seed', w.seed, 'world_version', w.world_version,
      'save_version', w.save_version, 'invite_code', w.invite_code, 'revision', w.revision, 'created_at', w.created_at)
    from public.worlds w where w.id = v_id
  );
end;
$$;

-- список миров, где пользователь владелец или участник
create or replace function public.lz_list_my_worlds()
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'LZ_AUTH'; end if;
  return coalesce((
    select jsonb_agg(x order by x.sort_at desc)
    from (
      select w.id, w.name, w.created_at, w.updated_at, w.last_played_at,
             greatest(w.updated_at, coalesce(ps.updated_at, w.updated_at)) as sort_at,
             m.role, (w.owner_id = v_uid) as is_owner,
             coalesce(op.username, '???') as owner_name,
             (select count(*) from public.world_members mm where mm.world_id = w.id) as member_count,
             case when w.owner_id = v_uid then w.invite_code else null end as invite_code,
             ps.updated_at as my_save_at
      from public.world_members m
      join public.worlds w on w.id = m.world_id
      left join public.profiles op on op.id = w.owner_id
      left join public.player_saves ps on ps.world_id = w.id and ps.user_id = v_uid
      where m.user_id = v_uid
    ) x
  ), '[]'::jsonb);
end;
$$;

-- загрузить мир (только участник) + личное сохранение текущего игрока
create or replace function public.lz_get_world(p_world_id uuid)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid  uuid := auth.uid();
  v_w    public.worlds;
  v_role text;
  v_save jsonb;
begin
  if v_uid is null then raise exception 'LZ_AUTH'; end if;
  if p_world_id is null then raise exception 'LZ_BAD_INPUT'; end if;
  select role into v_role from public.world_members where world_id = p_world_id and user_id = v_uid;
  if not found then raise exception 'LZ_NO_ACCESS'; end if;
  select * into v_w from public.worlds where id = p_world_id;
  if not found then raise exception 'LZ_NOT_FOUND'; end if;
  update public.worlds set last_played_at = now() where id = p_world_id;
  select jsonb_build_object('player_state', ps.player_state, 'revision', ps.revision, 'updated_at', ps.updated_at)
    into v_save
    from public.player_saves ps where ps.world_id = p_world_id and ps.user_id = v_uid;
  return jsonb_build_object(
    'world', jsonb_build_object(
      'id', v_w.id, 'owner_id', v_w.owner_id, 'name', v_w.name, 'seed', v_w.seed,
      'world_version', v_w.world_version, 'save_version', v_w.save_version,
      'invite_code', case when v_w.owner_id = v_uid then v_w.invite_code else null end,
      'world_state', v_w.world_state, 'revision', v_w.revision,
      'created_at', v_w.created_at, 'updated_at', v_w.updated_at, 'last_played_at', v_w.last_played_at),
    'role', v_role,
    'save', v_save,
    'owner_name', (select username from public.profiles where id = v_w.owner_id)
  );
end;
$$;

-- участники мира (видят только участники)
create or replace function public.lz_list_world_members(p_world_id uuid)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'LZ_AUTH'; end if;
  if not public.lz_is_world_member(p_world_id) then raise exception 'LZ_NO_ACCESS'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'username', coalesce(p.username, '???'),
                                        'role', m.role, 'joined_at', m.joined_at) order by m.joined_at)
    from public.world_members m
    left join public.profiles p on p.id = m.user_id
    where m.world_id = p_world_id
  ), '[]'::jsonb);
end;
$$;

-- присоединиться по коду (с защитой от перебора: не более 20 неудачных попыток в час)
create or replace function public.lz_join_world_by_code(p_code text)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid   uuid := auth.uid();
  v_code  text;
  v_fail  integer;
  v_world public.worlds;
  v_count integer;
begin
  if v_uid is null then raise exception 'LZ_AUTH'; end if;
  if not exists (select 1 from public.profiles where id = v_uid) then
    return jsonb_build_object('status', 'no_profile');
  end if;
  select count(*) into v_fail from public.join_attempts
    where user_id = v_uid and success = false and attempted_at > now() - interval '1 hour';
  if v_fail >= 20 then
    return jsonb_build_object('status', 'rate_limited');
  end if;
  v_code := upper(regexp_replace(coalesce(p_code, ''), '\s', '', 'g'));
  if v_code !~ '^LZ-' then v_code := 'LZ-' || v_code; end if;
  if v_code !~ '^LZ-[A-Z0-9]{6}$' then
    insert into public.join_attempts (user_id, success) values (v_uid, false);
    return jsonb_build_object('status', 'bad_code');
  end if;
  select * into v_world from public.worlds where invite_code = v_code;
  if not found then
    insert into public.join_attempts (user_id, success) values (v_uid, false);
    return jsonb_build_object('status', 'not_found');
  end if;
  if exists (select 1 from public.world_members where world_id = v_world.id and user_id = v_uid) then
    return jsonb_build_object('status', 'already', 'world_id', v_world.id, 'name', v_world.name);
  end if;
  select count(*) into v_count from public.world_members where world_id = v_world.id;
  if v_count >= 8 then
    return jsonb_build_object('status', 'full');
  end if;
  insert into public.world_members (world_id, user_id, role) values (v_world.id, v_uid, 'member')
  on conflict (world_id, user_id) do nothing;
  insert into public.join_attempts (user_id, success) values (v_uid, true);
  return jsonb_build_object('status', 'joined', 'world_id', v_world.id, 'name', v_world.name);
end;
$$;

-- сохранить общее состояние мира с проверкой ревизии (optimistic concurrency)
create or replace function public.lz_save_world_state(p_world_id uuid, p_state jsonb, p_expected_revision bigint)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_rev   bigint;
  v_state jsonb;
begin
  if auth.uid() is null then raise exception 'LZ_AUTH'; end if;
  if p_world_id is null or p_expected_revision is null then raise exception 'LZ_BAD_INPUT'; end if;
  if not public.lz_is_world_member(p_world_id) then raise exception 'LZ_NO_ACCESS'; end if;
  if p_state is null or jsonb_typeof(p_state) <> 'object' then raise exception 'LZ_BAD_STATE'; end if;
  if octet_length(p_state::text) > 4000000 then raise exception 'LZ_TOO_LARGE'; end if;
  update public.worlds
     set world_state = p_state, revision = revision + 1, updated_at = now(), last_played_at = now()
   where id = p_world_id and revision = p_expected_revision
  returning revision into v_rev;
  if found then
    return jsonb_build_object('ok', true, 'revision', v_rev);
  end if;
  select revision, world_state into v_rev, v_state from public.worlds where id = p_world_id;
  if not found then raise exception 'LZ_NOT_FOUND'; end if;
  return jsonb_build_object('ok', false, 'conflict', true, 'revision', v_rev, 'world_state', v_state);
end;
$$;

-- сохранить личное состояние игрока (только своё) с проверкой ревизии
create or replace function public.lz_save_player_state(p_world_id uuid, p_state jsonb, p_expected_revision bigint)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid   uuid := auth.uid();
  v_rev   bigint;
  v_state jsonb;
  v_at    timestamptz;
begin
  if v_uid is null then raise exception 'LZ_AUTH'; end if;
  if p_world_id is null or p_expected_revision is null then raise exception 'LZ_BAD_INPUT'; end if;
  if not public.lz_is_world_member(p_world_id) then raise exception 'LZ_NO_ACCESS'; end if;
  if p_state is null or jsonb_typeof(p_state) <> 'object' then raise exception 'LZ_BAD_STATE'; end if;
  if octet_length(p_state::text) > 300000 then raise exception 'LZ_TOO_LARGE'; end if;
  if p_expected_revision = 0 then
    insert into public.player_saves (world_id, user_id, player_state, revision, updated_at)
    values (p_world_id, v_uid, p_state, 1, now())
    on conflict (world_id, user_id) do nothing
    returning revision into v_rev;
  else
    update public.player_saves
       set player_state = p_state, revision = revision + 1, updated_at = now()
     where world_id = p_world_id and user_id = v_uid and revision = p_expected_revision
    returning revision into v_rev;
  end if;
  if v_rev is not null then
    return jsonb_build_object('ok', true, 'revision', v_rev);
  end if;
  select revision, player_state, updated_at into v_rev, v_state, v_at
    from public.player_saves where world_id = p_world_id and user_id = v_uid;
  return jsonb_build_object('ok', false, 'conflict', true, 'revision', coalesce(v_rev, 0),
                            'player_state', v_state, 'updated_at', v_at);
end;
$$;

-- удалить мир (только владелец). Участники и сохранения удаляются каскадно.
create or replace function public.lz_delete_world(p_world_id uuid)
returns boolean
language plpgsql security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'LZ_AUTH'; end if;
  if not public.lz_is_world_owner(p_world_id) then raise exception 'LZ_NOT_OWNER'; end if;
  delete from public.worlds where id = p_world_id and owner_id = auth.uid();
  return found;
end;
$$;

-- покинуть мир (участник, не владелец). Личное сохранение удаляется каскадно.
create or replace function public.lz_leave_world(p_world_id uuid)
returns boolean
language plpgsql security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'LZ_AUTH'; end if;
  if public.lz_is_world_owner(p_world_id) then raise exception 'LZ_OWNER_CANNOT_LEAVE'; end if;
  delete from public.world_members where world_id = p_world_id and user_id = auth.uid() and role = 'member';
  return found;
end;
$$;

-- новый код приглашения (только владелец). Старый код перестаёт работать.
create or replace function public.lz_regenerate_invite(p_world_id uuid)
returns text
language plpgsql security definer
set search_path = ''
as $$
declare
  v_code text;
  v_try  integer := 0;
begin
  if auth.uid() is null then raise exception 'LZ_AUTH'; end if;
  if not public.lz_is_world_owner(p_world_id) then raise exception 'LZ_NOT_OWNER'; end if;
  loop
    v_try := v_try + 1;
    v_code := 'LZ-' || public.lz_random_code(6);
    begin
      update public.worlds set invite_code = v_code where id = p_world_id and owner_id = auth.uid();
      exit;
    exception when unique_violation then
      if v_try >= 10 then raise exception 'LZ_CODE_FAILED'; end if;
    end;
  end loop;
  return v_code;
end;
$$;

-- исключить участника (только владелец, себя исключить нельзя)
create or replace function public.lz_kick_member(p_world_id uuid, p_user_id uuid)
returns boolean
language plpgsql security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'LZ_AUTH'; end if;
  if p_user_id is null then raise exception 'LZ_BAD_INPUT'; end if;
  if not public.lz_is_world_owner(p_world_id) then raise exception 'LZ_NOT_OWNER'; end if;
  if p_user_id = auth.uid() then raise exception 'LZ_BAD_INPUT'; end if;
  delete from public.world_members where world_id = p_world_id and user_id = p_user_id and role = 'member';
  return found;
end;
$$;

-- ---------------------------------------------------------------------
-- 5. ROW LEVEL SECURITY
-- ---------------------------------------------------------------------

alter table public.profiles      enable row level security;
alter table public.worlds        enable row level security;
alter table public.world_members enable row level security;
alter table public.player_saves  enable row level security;
alter table public.join_attempts enable row level security;

-- profiles: свой профиль + никнеймы игроков, с которыми есть общий мир
drop policy if exists "lz profiles select" on public.profiles;
create policy "lz profiles select" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or public.lz_shares_world_with(id));

drop policy if exists "lz profiles insert own" on public.profiles;
create policy "lz profiles insert own" on public.profiles
  for insert to authenticated
  with check (id = (select auth.uid()));

drop policy if exists "lz profiles update own" on public.profiles;
create policy "lz profiles update own" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- worlds: читать может только участник; удалять только владелец; создание и изменение — только через RPC
drop policy if exists "lz worlds select member" on public.worlds;
create policy "lz worlds select member" on public.worlds
  for select to authenticated
  using (public.lz_is_world_member(id));

drop policy if exists "lz worlds delete owner" on public.worlds;
create policy "lz worlds delete owner" on public.worlds
  for delete to authenticated
  using (owner_id = (select auth.uid()));

-- world_members: участники видят состав мира; участник может выйти сам
drop policy if exists "lz members select" on public.world_members;
create policy "lz members select" on public.world_members
  for select to authenticated
  using (public.lz_is_world_member(world_id));

drop policy if exists "lz members leave" on public.world_members;
create policy "lz members leave" on public.world_members
  for delete to authenticated
  using (user_id = (select auth.uid()) and role = 'member');

-- player_saves: только своё сохранение (запись — через RPC с проверкой ревизии)
drop policy if exists "lz saves select own" on public.player_saves;
create policy "lz saves select own" on public.player_saves
  for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "lz saves delete own" on public.player_saves;
create policy "lz saves delete own" on public.player_saves
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- join_attempts: политик нет — доступ только из функций

-- ---------------------------------------------------------------------
-- 6. ПРАВА
-- ---------------------------------------------------------------------

revoke all on public.profiles, public.worlds, public.world_members, public.player_saves, public.join_attempts from anon;
revoke all on public.profiles, public.worlds, public.world_members, public.player_saves, public.join_attempts from public;
revoke all on public.profiles, public.worlds, public.world_members, public.player_saves, public.join_attempts from authenticated;

grant select, insert on public.profiles to authenticated;
grant update (username) on public.profiles to authenticated;
-- код приглашения не входит в список колонок: участник не видит его прямым запросом
grant select (id, owner_id, name, seed, world_version, save_version, world_state, revision, created_at, updated_at, last_played_at)
  on public.worlds to authenticated;
grant delete on public.worlds to authenticated;
grant select, delete on public.world_members to authenticated;
grant select, delete on public.player_saves to authenticated;

revoke execute on function public.lz_is_world_member(uuid)          from public, anon;
revoke execute on function public.lz_is_world_owner(uuid)           from public, anon;
revoke execute on function public.lz_shares_world_with(uuid)        from public, anon;
revoke execute on function public.lz_topic_member(text)             from public, anon;
revoke execute on function public.lz_random_code(integer)           from public, anon, authenticated;
revoke execute on function public.lz_handle_new_user()              from public, anon, authenticated;
revoke execute on function public.lz_ensure_profile(text)           from public, anon;
revoke execute on function public.lz_create_world(text, bigint, integer, integer) from public, anon;
revoke execute on function public.lz_list_my_worlds()               from public, anon;
revoke execute on function public.lz_get_world(uuid)                from public, anon;
revoke execute on function public.lz_list_world_members(uuid)       from public, anon;
revoke execute on function public.lz_join_world_by_code(text)       from public, anon;
revoke execute on function public.lz_save_world_state(uuid, jsonb, bigint)  from public, anon;
revoke execute on function public.lz_save_player_state(uuid, jsonb, bigint) from public, anon;
revoke execute on function public.lz_delete_world(uuid)             from public, anon;
revoke execute on function public.lz_leave_world(uuid)              from public, anon;
revoke execute on function public.lz_regenerate_invite(uuid)        from public, anon;
revoke execute on function public.lz_kick_member(uuid, uuid)        from public, anon;

grant execute on function public.lz_is_world_member(uuid)          to authenticated;
grant execute on function public.lz_is_world_owner(uuid)           to authenticated;
grant execute on function public.lz_shares_world_with(uuid)        to authenticated;
grant execute on function public.lz_topic_member(text)             to authenticated;
grant execute on function public.lz_username_available(text)      to anon, authenticated;
grant execute on function public.lz_valid_username(text)           to anon, authenticated;
grant execute on function public.lz_ensure_profile(text)           to authenticated;
grant execute on function public.lz_create_world(text, bigint, integer, integer) to authenticated;
grant execute on function public.lz_list_my_worlds()               to authenticated;
grant execute on function public.lz_get_world(uuid)                to authenticated;
grant execute on function public.lz_list_world_members(uuid)       to authenticated;
grant execute on function public.lz_join_world_by_code(text)       to authenticated;
grant execute on function public.lz_save_world_state(uuid, jsonb, bigint)  to authenticated;
grant execute on function public.lz_save_player_state(uuid, jsonb, bigint) to authenticated;
grant execute on function public.lz_delete_world(uuid)             to authenticated;
grant execute on function public.lz_leave_world(uuid)              to authenticated;
grant execute on function public.lz_regenerate_invite(uuid)        to authenticated;
grant execute on function public.lz_kick_member(uuid, uuid)        to authenticated;

-- ---------------------------------------------------------------------
-- 7. REALTIME: приватные каналы "world:<uuid>" только для участников мира
-- ---------------------------------------------------------------------
-- Игра подключается к каналу с параметром private: true. Supabase Realtime проверяет
-- эти политики на таблице realtime.messages при подписке (чтение) и отправке (запись).

drop policy if exists "lz world members receive" on realtime.messages;
create policy "lz world members receive" on realtime.messages
  for select to authenticated
  using (
    realtime.messages.extension in ('broadcast', 'presence')
    and public.lz_topic_member((select realtime.topic()))
  );

drop policy if exists "lz world members send" on realtime.messages;
create policy "lz world members send" on realtime.messages
  for insert to authenticated
  with check (
    realtime.messages.extension in ('broadcast', 'presence')
    and public.lz_topic_member((select realtime.topic()))
  );

-- ---------------------------------------------------------------------
-- 8. ПРОВЕРКА: после выполнения в Table Editor должны появиться 5 таблиц,
--    а в Database → Functions — функции lz_*.
-- ---------------------------------------------------------------------
