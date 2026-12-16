create unique index if not exists business_single_owner on public.business_members(business_id) where role='owner';
create table public.business_invitations(id uuid primary key default gen_random_uuid(),business_id uuid not null references public.businesses on delete cascade,email text not null,role text not null check(role in ('manager','staff')),token_hash text not null unique,expires_at timestamptz not null default now()+interval '7 days',accepted_at timestamptz,created_by uuid not null references auth.users);
alter table public.business_invitations enable row level security;
revoke all on public.business_invitations,public.business_bank_accounts,public.business_legal_details,public.business_verification_history from anon,authenticated;
revoke all on function private.is_admin(uuid),private.is_member(uuid,uuid,text[]) from public,anon,authenticated;
grant execute on function private.is_admin(uuid),private.is_member(uuid,uuid,text[]) to service_role;
-- Membership changes remain service-only. Invitation acceptance is a later endpoint.
