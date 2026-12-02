-- Página pública de Sebo Parceiro, proteção de status, contagem pública de negociações e cota diferenciada (Spec 146 / ADR 0125)

alter table public.v2_profiles
  add column if not exists account_type text not null default 'reader',
  add column if not exists verified_partner boolean not null default false,
  add column if not exists store_slug text,
  add column if not exists store_bio text,
  add column if not exists store_address text,
  add column if not exists store_hours text;

comment on column public.v2_profiles.account_type is 'Tipo de conta pública: reader (leitor comum) ou sebo (sebo parceiro).';
comment on column public.v2_profiles.verified_partner is 'Indica se o sebo foi verificado pela equipe do IpêBook (controlado fora do cliente).';
comment on column public.v2_profiles.store_slug is 'Identificador amigável da URL pública /sebo/<slug> (ex.: milenabookss).';
comment on column public.v2_profiles.store_bio is 'Apresentação curta opcional do sebo exibida na vitrine pública (até 280 caracteres).';
comment on column public.v2_profiles.store_address is 'Endereço, bairro ou ponto de referência de retirada do sebo em Piripiri (até 140 caracteres).';
comment on column public.v2_profiles.store_hours is 'Horário de atendimento do sebo parceiro (até 100 caracteres).';

alter table public.v2_profiles
  drop constraint if exists v2_profiles_account_type_check;
alter table public.v2_profiles
  add constraint v2_profiles_account_type_check
  check (account_type in ('reader', 'sebo'));

alter table public.v2_profiles
  drop constraint if exists v2_profiles_store_slug_format;
alter table public.v2_profiles
  add constraint v2_profiles_store_slug_format
  check (
    store_slug is null
    or (
      store_slug ~ '^[a-z0-9][a-z0-9-]{2,38}[a-z0-9]$'
      and store_slug not in (
        'admin', 'api', 'auth', 'perfil', 'sebo', 'livro',
        'pesquisa', 'entrar', 'criar-conta', 'beta', 'sobre', 'ajuda', 'termos'
      )
    )
  );

alter table public.v2_profiles
  drop constraint if exists v2_profiles_store_bio_len;
alter table public.v2_profiles
  add constraint v2_profiles_store_bio_len
  check (store_bio is null or char_length(store_bio) <= 280);

alter table public.v2_profiles
  drop constraint if exists v2_profiles_store_address_len;
alter table public.v2_profiles
  add constraint v2_profiles_store_address_len
  check (store_address is null or char_length(store_address) <= 140);

alter table public.v2_profiles
  drop constraint if exists v2_profiles_store_hours_len;
alter table public.v2_profiles
  add constraint v2_profiles_store_hours_len
  check (store_hours is null or char_length(store_hours) <= 100);

create unique index if not exists idx_v2_profiles_store_slug_unique
  on public.v2_profiles (lower(store_slug))
  where store_slug is not null;

-- Protege campos administrativos do sebo contra auto-promoção ou roubo de slug por usuários comuns.
create or replace function public.v2_protect_partner_profile_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  is_client_role boolean :=
    current_user in ('authenticated', 'anon')
    or current_setting('role', true) in ('authenticated', 'anon');
begin
  if not is_client_role then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.account_type <> 'reader'
      or new.verified_partner is true
      or new.store_slug is not null
      or new.store_bio is not null
      or new.store_address is not null
      or new.store_hours is not null
    then
      raise exception using
        errcode = '42501',
        message = 'Apenas a equipe do IpêBook pode configurar conta de sebo parceiro.';
    end if;
    return new;
  end if;

  if new.account_type is distinct from old.account_type
    or new.verified_partner is distinct from old.verified_partner
    or new.store_slug is distinct from old.store_slug
  then
    raise exception using
      errcode = '42501',
      message = 'Apenas a equipe do IpêBook pode alterar o status ou endereço de sebo parceiro.';
  end if;

  if (old.account_type <> 'sebo' or old.verified_partner is not true)
    and (
      new.store_bio is distinct from old.store_bio
      or new.store_address is distinct from old.store_address
      or new.store_hours is distinct from old.store_hours
    )
  then
    raise exception using
      errcode = '42501',
      message = 'Somente sebos parceiros verificados podem editar informações da vitrine.';
  end if;

  return new;
end;
$$;

drop trigger if exists v2_profiles_protect_partner_fields on public.v2_profiles;
create trigger v2_profiles_protect_partner_fields
before insert or update on public.v2_profiles
for each row execute function public.v2_protect_partner_profile_fields();

-- Contagem pública agregada de negociações concluídas/aceitas em 1 consulta, sem expor linhas de v2_book_requests nem gerar N+1.
create or replace function public.count_completed_negotiations(target_user_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer
  from public.v2_book_requests r
  join public.v2_books b on b.id = r.listing_id
  where r.status = 'accepted'
    and (r.requester_id = target_user_id or b.owner_id = target_user_id);
$$;

revoke all on function public.count_completed_negotiations(uuid) from public;
grant execute on function public.count_completed_negotiations(uuid) to anon, authenticated;

-- Preserva os limites anti-abuso (Spec 103 / Spec 143) e amplia a cota diária de anúncios apenas para sebos parceiros verificados.
create or replace function public.v2_enforce_rate_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  quem uuid := (select auth.uid());
  total int;
  eh_sebo boolean;
  limite_diario int;
begin
  if quem is null or current_setting('role', true) is distinct from 'authenticated' then
    return new;
  end if;

  if tg_table_name = 'v2_search_alerts' then
    if tg_op = 'INSERT' then
      select count(*) into total
        from public.v2_search_alerts
        where user_id = quem;
      if total >= 50 then
        raise exception using errcode = 'IBLIM', message = 'Limite de 50 alertas cadastrados atingido.';
      end if;

      if new.active then
        select count(*) into total
          from public.v2_search_alerts
          where user_id = quem and active;
        if total >= 20 then
          raise exception using errcode = 'IBLIM', message = 'Limite de 20 alertas ativos atingido.';
        end if;
      end if;
    elsif tg_op = 'UPDATE' then
      if new.active and not old.active then
        select count(*) into total
          from public.v2_search_alerts
          where user_id = quem and active and id <> old.id;
        if total >= 20 then
          raise exception using errcode = 'IBLIM', message = 'Limite de 20 alertas ativos atingido.';
        end if;
      end if;
    end if;
  elsif tg_table_name = 'v2_books' then
    select exists (
      select 1
      from public.v2_profiles p
      where p.id = quem
        and p.account_type = 'sebo'
        and p.verified_partner = true
    ) into eh_sebo;
    limite_diario := case when eh_sebo then 100 else 15 end;

    select count(*) into total from public.v2_books
      where owner_id = quem and created_at > now() - interval '24 hours';
    if total >= limite_diario then
      raise exception using errcode = 'IBLIM', message = 'Limite de ' || limite_diario || ' anúncios por dia atingido. Tente de novo amanhã.';
    end if;
  elsif tg_table_name = 'v2_book_requests' then
    select count(*) into total from public.v2_book_requests
      where requester_id = quem and created_at > now() - interval '24 hours';
    if total >= 10 then
      raise exception using errcode = 'IBLIM', message = 'Limite de 10 pedidos por dia atingido. Tente de novo amanhã.';
    end if;
  elsif tg_table_name = 'v2_negotiation_messages' then
    select count(*) into total from public.v2_negotiation_messages
      where sender_id = quem and created_at > now() - interval '5 minutes';
    if total >= 30 then
      raise exception using errcode = 'IBLIM', message = 'Muitas mensagens em pouco tempo. Espere alguns minutos.';
    end if;
  elsif tg_table_name in ('v2_reports', 'v2_user_reports') then
    select (select count(*) from public.v2_reports where reporter_id = quem and created_at > now() - interval '24 hours')
         + (select count(*) from public.v2_user_reports where reporter_id = quem and created_at > now() - interval '24 hours')
      into total;
    if total >= 10 then
      raise exception using errcode = 'IBLIM', message = 'Limite de 10 denúncias por dia atingido. Fale com a equipe se precisar.';
    end if;
  end if;
  return new;
end;
$$;
