-- Cardsenal member database. Applied on every server start, so every statement must be
-- safe to run again (create ... if not exists). Change existing tables with
-- "alter table ... add column if not exists" below, never by editing a create statement.

create table if not exists users (
  id           uuid primary key default gen_random_uuid(),
  email        text not null unique,
  display_name text not null,
  created_at   timestamptz not null default now()
);

-- One-time sign-in codes; only a hash of the code is stored.
create table if not exists login_codes (
  email       text primary key,
  code_hash   text not null,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null,
  attempts    int not null default 0
);

-- Sign-in sessions; only a hash of the token is stored.
create table if not exists sessions (
  token_hash  text primary key,
  user_id     uuid not null references users(id) on delete cascade,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null
);
create index if not exists sessions_user_id on sessions(user_id);

-- One row per card edition and finish (key = "slug:editionUuid", "…:foil", or "…:special" for special foils).
create table if not exists inventory_items (
  user_id       uuid not null references users(id) on delete cascade,
  key           text not null,
  slug          text not null,
  name          text not null,
  edition_uuid  text not null,
  edition_label text not null,
  rarity        text not null,
  image         text not null,
  foil          boolean not null default false,
  quantity      int  not null check (quantity > 0),
  added_at      bigint not null, -- epoch milliseconds, as the app sends it
  primary key (user_id, key)
);

create table if not exists wishlist_items (
  user_id       uuid not null references users(id) on delete cascade,
  key           text not null,
  slug          text not null,
  name          text not null,
  edition_uuid  text not null,
  edition_label text not null,
  rarity        text not null,
  image         text not null,
  foil          boolean not null default false,
  added_at      bigint not null,
  primary key (user_id, key)
);

-- Copies wanted (added after launch; rows from before mean 1).
alter table wishlist_items add column if not exists quantity int not null default 1 check (quantity > 0);

create table if not exists sync_state (
  user_id    uuid primary key references users(id) on delete cascade,
  synced_at  timestamptz not null
);

-- Cache of the official Grand Archive card data (api.gatcg.com), one row per card, the API's own
-- JSON. Filled by the daily sync and on demand (src/catalog.ts); safe to empty at any time.
create table if not exists cards (
  slug        text primary key,
  data        jsonb not null,
  fetched_at  timestamptz not null
);

-- TCGplayer prices for every card edition (src/prices.ts), the JSON the app reads from GET /prices.
-- One row, replaced when tcgcsv.com has new data; safe to empty at any time.
create table if not exists price_snapshot (
  id          smallint primary key check (id = 1),
  data        jsonb not null,
  updated_at  timestamptz not null, -- when tcgcsv refreshed the data
  checked_at  timestamptz not null  -- when we last asked tcgcsv
);
