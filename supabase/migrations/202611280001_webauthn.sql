-- WebAuthn credentials and short-lived, single-use ceremonies.
-- Raw biometric information is never sent to or stored by the application.
create table if not exists public.webauthn_credentials (
  credential_id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  public_key text not null,
  signature_counter bigint not null default 0 check (signature_counter >= 0),
  transports text[] not null default '{}',
  device_name text not null default 'Passkey' check (char_length(device_name) between 1 and 80),
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);

create index if not exists webauthn_credentials_user_id_idx
  on public.webauthn_credentials (user_id);

create table if not exists public.webauthn_challenges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  challenge text not null,
  ceremony text not null check (ceremony in ('registration', 'authentication')),
  credential_ids text[] not null default '{}',
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  consumed_at timestamptz,
  check (expires_at > created_at)
);

create index if not exists webauthn_challenges_expiry_idx
  on public.webauthn_challenges (expires_at);
create index if not exists webauthn_challenges_owner_idx
  on public.webauthn_challenges (user_id, ceremony, created_at desc);
create index if not exists webauthn_challenges_rate_limit_idx
  on public.webauthn_challenges (user_id, created_at desc);

alter table public.webauthn_credentials enable row level security;
alter table public.webauthn_credentials force row level security;
alter table public.webauthn_challenges enable row level security;
alter table public.webauthn_challenges force row level security;

revoke all on public.webauthn_credentials from public, anon, authenticated;
revoke all on public.webauthn_challenges from public, anon, authenticated;
grant select, insert, update, delete on public.webauthn_credentials to service_role;
grant select, insert, update, delete on public.webauthn_challenges to service_role;

comment on table public.webauthn_credentials is
  'WebAuthn public credentials only; contains no biometric templates or raw biometric data.';
comment on table public.webauthn_challenges is
  'Short-lived per-user WebAuthn challenges. Edge Functions consume each challenge atomically before verification.';
