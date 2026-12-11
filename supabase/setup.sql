-- =============================================================
-- Mi Agenda: estructura de la base de datos (Supabase / Postgres)
-- Pegar todo en Supabase > SQL Editor > New query > Run.
-- Se puede ejecutar más de una vez sin perder datos.
-- =============================================================

-- 1) Tabla principal: cada tarea, evento, hábito, nota, movimiento, etc. es una fila.
create table if not exists public.items (
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id         text not null,
  col        text not null,                 -- tipo de dato (tasks, events, habits, ...)
  data       jsonb not null default '{}'::jsonb,
  updated_at bigint not null,               -- momento de la última edición (ms)
  deleted    boolean not null default false,-- papelera (nunca se borra de verdad)
  server_at  timestamptz not null default clock_timestamp(),
  primary key (user_id, id)
);
create index if not exists items_user_server_at on public.items (user_id, server_at);

-- 2) Historial: cada vez que algo cambia, se guarda la versión anterior (para recuperar).
create table if not exists public.items_history (
  hid        bigserial primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  id         text not null,
  col        text not null,
  data       jsonb not null,
  updated_at bigint not null,
  deleted    boolean not null,
  saved_at   timestamptz not null default now()
);
create index if not exists items_history_user on public.items_history (user_id, id, saved_at desc);

create or replace function public.items_keep_history() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.items_history (user_id, id, col, data, updated_at, deleted)
  values (old.user_id, old.id, old.col, old.data, old.updated_at, old.deleted);
  return new;
end $$;

drop trigger if exists items_history_trg on public.items;
create trigger items_history_trg before update on public.items
for each row execute function public.items_keep_history();

-- 3) Copias de seguridad completas (una automática por día + las manuales).
create table if not exists public.backups (
  id          bigserial primary key,
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at  timestamptz not null default now(),
  label       text,
  item_count  int,
  data        jsonb not null
);
create index if not exists backups_user on public.backups (user_id, created_at desc);

-- 4) Seguridad: cada persona solo ve y modifica SUS datos.
alter table public.items enable row level security;
alter table public.items_history enable row level security;
alter table public.backups enable row level security;

drop policy if exists items_select on public.items;
drop policy if exists items_insert on public.items;
drop policy if exists items_update on public.items;
create policy items_select on public.items for select using (auth.uid() = user_id);
create policy items_insert on public.items for insert with check (auth.uid() = user_id);
create policy items_update on public.items for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
-- (sin política de DELETE: desde la app no se puede borrar nada definitivamente)

drop policy if exists history_select on public.items_history;
create policy history_select on public.items_history for select using (auth.uid() = user_id);

drop policy if exists backups_select on public.backups;
drop policy if exists backups_insert on public.backups;
create policy backups_select on public.backups for select using (auth.uid() = user_id);
create policy backups_insert on public.backups for insert with check (auth.uid() = user_id);

-- 5) Guardar cambios: si dos dispositivos editan lo mismo, gana la edición más reciente.
create or replace function public.push_items(rows jsonb) returns integer
language plpgsql security invoker set search_path = public as $$
declare n integer;
begin
  if auth.uid() is null then raise exception 'No autenticado'; end if;
  insert into public.items as t (user_id, id, col, data, updated_at, deleted, server_at)
  select auth.uid(), r->>'id', r->>'col', coalesce(r->'data', '{}'::jsonb),
         (r->>'updated_at')::bigint, coalesce((r->>'deleted')::boolean, false), clock_timestamp()
  from jsonb_array_elements(rows) r
  on conflict (user_id, id) do update
    set col = excluded.col, data = excluded.data, updated_at = excluded.updated_at,
        deleted = excluded.deleted, server_at = clock_timestamp()
    where t.updated_at < excluded.updated_at;
  get diagnostics n = row_count;
  return n;
end $$;

-- Conservar solo las últimas 30 copias de seguridad de cada persona.
create or replace function public.backups_trim() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from public.backups b where b.user_id = new.user_id
    and b.id not in (select id from public.backups where user_id = new.user_id order by created_at desc limit 30);
  return null;
end $$;
drop trigger if exists backups_trim_trg on public.backups;
create trigger backups_trim_trg after insert on public.backups
for each row execute function public.backups_trim();

grant execute on function public.push_items(jsonb) to authenticated;

-- 6) Tiempo real: los cambios aparecen al instante en tus otros dispositivos.
do $$ begin
  alter publication supabase_realtime add table public.items;
exception when duplicate_object then null; when undefined_object then null; end $$;

-- 7) Permisos para usuarios con sesión iniciada (las reglas RLS de arriba siguen aplicando).
grant usage on schema public to authenticated;
grant select, insert, update on public.items to authenticated;
grant select on public.items_history to authenticated;
grant select, insert on public.backups to authenticated;
grant usage, select on sequence public.backups_id_seq to authenticated;
revoke all on public.items, public.items_history, public.backups from anon;
