create table if not exists viewer_place (
  viewer_id text not null,
  stage text not null default 'production',
  unit_id text,
  route jsonb not null default '{"name":"outline"}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (viewer_id, stage),
  check (stage in ('production', 'preview'))
);

create table if not exists unit_progress (
  viewer_id text not null,
  stage text not null default 'production',
  unit_id text not null,
  item_index integer not null default 0,
  attempted integer not null default 0,
  correct_on_first_submit integer not null default 0,
  revealed integer not null default 0,
  skipped integer not null default 0,
  session jsonb,
  primary key (viewer_id, stage, unit_id),
  check (stage in ('production', 'preview'))
);

create table if not exists item_progress (
  viewer_id text not null,
  stage text not null default 'production',
  unit_id text not null,
  item_id text not null,
  typed_words jsonb not null default '[]'::jsonb,
  revealed boolean not null default false,
  new_word boolean not null default false,
  primary key (viewer_id, stage, unit_id, item_id),
  check (stage in ('production', 'preview'))
);
