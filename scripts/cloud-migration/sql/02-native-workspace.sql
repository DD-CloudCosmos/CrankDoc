-- Native Cloud SQL workspace adapted from draft PR #39. Preserve all path, scope,
-- FK, identity, and revision constraints; replace Supabase auth.uid() with
-- server-verified Identity Platform subject mapped to internal UUID.
BEGIN;
DO $$ BEGIN
 IF COALESCE(current_setting('crankdoc.migration_target',true),'') NOT IN ('gcp-staging','gcp-production-approved')
   OR to_regnamespace('auth') IS NOT NULL OR to_regnamespace('storage') IS NOT NULL THEN
   RAISE EXCEPTION 'Not a verified new GCP target';
 END IF;
END $$;
create table public.garage_bikes (
  id uuid primary key,
  owner_id uuid not null references public.app_users(id) on delete cascade,
  motorcycle_id uuid references public.motorcycles(id) on delete set null,
  make text not null check (length(btrim(make)) between 1 and 120),
  model text not null check (length(btrim(model)) between 1 and 120),
  year integer check (year between 1885 and 2100),
  nickname text not null default '' check (length(nickname) <= 80),
  created_at timestamptz not null default now(),
  unique (owner_id,id)
);
create index garage_bikes_owner_created on public.garage_bikes (owner_id,created_at desc);
alter table public.garage_bikes enable row level security;
alter table public.garage_bikes force row level security;
revoke all on public.garage_bikes from public, crankdoc_catalogue, crankdoc_workspace, crankdoc_admin_read;
grant select,insert,delete on public.garage_bikes to crankdoc_workspace;
grant update (motorcycle_id,make,model,year,nickname) on public.garage_bikes to crankdoc_workspace;
create policy garage_bikes_owner on public.garage_bikes for all to crankdoc_workspace
  using (owner_id = (select public.crankdoc_current_owner()))
  with check (owner_id = (select public.crankdoc_current_owner()));

create table public.synced_diagnostic_jobs (
  id uuid primary key,
  owner_id uuid not null references public.app_users(id) on delete cascade,
  garage_bike_id uuid,
  -- Public identity snapshot: no FK restricting future catalogue/guide corrections or removals.
  catalogue_bike_id uuid,
  guide_id uuid not null,
  title text not null check (length(title) between 1 and 500),
  bike_name text check (length(bike_name) <= 500),
  guide_scope text not null check (guide_scope in ('general','model-specific')),
  progress jsonb not null check (jsonb_typeof(progress) = 'object' and octet_length(progress::text) <= 1600000),
  revision integer not null default 1 check (revision >= 1),
  started_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  outcome text generated always as (progress ->> 'outcome') stored not null check (outcome in ('unconfirmed','resolved','needs-mechanic')),
  steps integer generated always as (jsonb_array_length(progress -> 'history')) stored not null check (steps between 1 and 500),
  foreign key(owner_id,garage_bike_id) references public.garage_bikes(owner_id,id) on delete no action deferrable initially deferred
);
create index synced_diagnostic_jobs_owner_updated on public.synced_diagnostic_jobs (owner_id,updated_at desc);
create index synced_diagnostic_jobs_owner_bike on public.synced_diagnostic_jobs (owner_id,garage_bike_id);
alter table public.synced_diagnostic_jobs enable row level security;
alter table public.synced_diagnostic_jobs force row level security;
revoke all on public.synced_diagnostic_jobs from public, crankdoc_catalogue, crankdoc_workspace, crankdoc_admin_read;
grant select,insert,delete on public.synced_diagnostic_jobs to crankdoc_workspace;
-- Prevent workspace role from reassigning owner, guide or physical bike on update.
grant update (progress,revision,updated_at) on public.synced_diagnostic_jobs to crankdoc_workspace;
create policy synced_diagnostic_jobs_owner on public.synced_diagnostic_jobs for all to crankdoc_workspace
  using (owner_id = (select public.crankdoc_current_owner()))
  with check (owner_id = (select public.crankdoc_current_owner()));

-- Defence in depth for server role writes. These are rider-authored logs,
-- not independently verified diagnoses. The application additionally checks the deterministic guide fingerprint.
create function public.validate_synced_diagnostic_job() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare
  guide_model uuid;
  guide_title text;
  guide_nodes jsonb;
  physical_model uuid;
  history jsonb := new.progress -> 'history';
  notes jsonb := new.progress -> 'observations';
  id_text text;
  prev_node jsonb;
  curr_node jsonb;
  note_key text;
  note_val jsonb;
  i integer := 0;
begin
  if tg_op = 'UPDATE' then
    if new.revision <> old.revision + 1 or new.owner_id is distinct from old.owner_id
      or new.id is distinct from old.id or new.guide_id is distinct from old.guide_id
      or new.garage_bike_id is distinct from old.garage_bike_id or new.catalogue_bike_id is distinct from old.catalogue_bike_id
      or new.guide_scope is distinct from old.guide_scope or new.title is distinct from old.title
      or new.bike_name is distinct from old.bike_name or new.started_at is distinct from old.started_at
      or new.progress ->> 'revision' is distinct from old.progress ->> 'revision'
      or new.progress ->> 'startedAt' is distinct from old.progress ->> 'startedAt' then
      raise exception 'Invalid diagnostic revision or identity' using errcode = '23514';
    end if;
  elsif new.revision <> 1 then
    raise exception 'Invalid initial revision' using errcode = '23514';
  end if;

  select d.motorcycle_id,d.title,d.tree_data -> 'nodes' into guide_model,guide_title,guide_nodes
    from public.diagnostic_trees d where d.id = new.guide_id;
  if not found or jsonb_typeof(guide_nodes) is distinct from 'array' then
    raise exception 'Guide unavailable' using errcode = '23514';
  end if;
  if (guide_model is null and new.guide_scope <> 'general') or
     (guide_model is not null and (new.guide_scope <> 'model-specific' or new.catalogue_bike_id is distinct from guide_model)) then
    raise exception 'Guide scope mismatch' using errcode = '23514';
  end if;
  if tg_op = 'INSERT' then
    if new.title is distinct from guide_title then raise exception 'Guide title mismatch' using errcode = '23514'; end if;
    if new.garage_bike_id is not null then
      select motorcycle_id into physical_model from public.garage_bikes where owner_id = new.owner_id and id = new.garage_bike_id;
      if not found or physical_model is distinct from new.catalogue_bike_id then
        raise exception 'Physical bike unavailable or mismatched' using errcode = '23514';
      end if;
    elsif new.catalogue_bike_id is not null and not exists(select 1 from public.motorcycles where id = new.catalogue_bike_id) then
      raise exception 'Catalogue bike unavailable' using errcode = '23514';
    end if;
  end if;

  if jsonb_typeof(history) is distinct from 'array' or jsonb_typeof(notes) is distinct from 'object'
    or jsonb_typeof(new.progress -> 'outcomeNote') is distinct from 'string' or length(new.progress ->> 'outcomeNote') > 2000
    or jsonb_typeof(new.progress -> 'outcome') is distinct from 'string' or new.progress ->> 'outcome' not in ('unconfirmed','resolved','needs-mechanic')
    or jsonb_typeof(new.progress -> 'revision') is distinct from 'string' or (new.progress ->> 'revision') !~ '^[a-f0-9]{1,8}$'
    or jsonb_typeof(new.progress -> 'startedAt') is distinct from 'string' or jsonb_typeof(new.progress -> 'updatedAt') is distinct from 'string'
    or (new.progress ? 'photo' and (jsonb_typeof(new.progress -> 'photo') is distinct from 'string' or length(new.progress ->> 'photo') > 450000 or (new.progress ->> 'photo') !~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$')) then
    raise exception 'Malformed diagnostic progress' using errcode = '23514';
  end if;
  if jsonb_array_length(history) not between 1 and 500 or history ->> 0 is distinct from 'start' then
    raise exception 'Invalid diagnostic steps' using errcode = '23514';
  end if;
  -- Parse dates rather than trusting strings. They are rider-supplied, not proof of when repair work occurred.
  perform (new.progress ->> 'startedAt')::timestamptz, (new.progress ->> 'updatedAt')::timestamptz;
  if exists (select 1 from jsonb_array_elements(history) v where jsonb_typeof(v) <> 'string') then
    raise exception 'Invalid diagnostic steps' using errcode = '23514';
  end if;
  for id_text in select jsonb_array_elements_text(history) loop
    select n into curr_node from jsonb_array_elements(guide_nodes) n where n ->> 'id' = id_text limit 1;
    if not found then raise exception 'Unknown diagnostic step' using errcode = '23514'; end if;
    if i > 0 then
      if not coalesce(case prev_node ->> 'type'
          when 'question' then exists(select 1 from jsonb_array_elements(prev_node -> 'options') option where option ->> 'next' = id_text)
          when 'check' then prev_node ->> 'next' = id_text
          else false end,false) then
        raise exception 'Invalid diagnostic path' using errcode = '23514';
      end if;
    end if;
    prev_node := curr_node;
    i := i+1;
  end loop;
  for note_key,note_val in select * from jsonb_each(notes) loop
    if not (history ? note_key) or jsonb_typeof(note_val) <> 'string' or length(note_val #>> '{}') > 2000 then
      raise exception 'Invalid diagnostic observation' using errcode = '23514';
    end if;
  end loop;
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function public.validate_synced_diagnostic_job() from public,crankdoc_catalogue,crankdoc_workspace,crankdoc_admin_read;
create trigger validate_synced_diagnostic_job before insert or update on public.synced_diagnostic_jobs
  for each row execute function public.validate_synced_diagnostic_job();

COMMIT;
