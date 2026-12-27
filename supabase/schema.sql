-- Jalankan SQL ini di Supabase Dashboard -> SQL Editor (Region: Singapore / ap-southeast-1)

create table if not exists public.players (
  id text primary key,
  name text not null default 'Tamu',
  color integer not null default 0,
  hair integer not null default 0,
  acc integer not null default 0,
  tone integer not null default 0,
  score integer not null default 0,
  hits integer not null default 0,
  emotes integer not null default 0,
  sessions_count integer not null default 0,
  play_seconds integer not null default 0,
  last_room text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.sessions (
  id uuid primary key default gen_random_uuid(),
  player_id text not null references public.players(id) on delete cascade,
  room_code text not null,
  venue text not null default 'theater',
  score_delta integer not null default 0,
  hits integer not null default 0,
  emotes integer not null default 0,
  duration_sec integer not null default 0,
  started_at timestamptz not null default now(),
  ended_at timestamptz
);

-- Jika tabel sessions sudah terlanjur dibuat sebelumnya, tambahkan kolom venue:
alter table public.sessions add column if not exists venue text not null default 'theater';

create index if not exists idx_players_score on public.players (score desc);
create index if not exists idx_sessions_player on public.sessions (player_id, started_at desc);

-- Kunci akses anonim langsung; hanya Next.js API (service_role) yang baca/tulis.
alter table public.players enable row level security;
alter table public.sessions enable row level security;

-- Berikan izin eksplisit hanya ke role service_role (dipakai server Next.js via Secret Key).
grant usage on schema public to service_role;
grant select, insert, update, delete on table public.players to service_role;
grant select, insert, update, delete on table public.sessions to service_role;
