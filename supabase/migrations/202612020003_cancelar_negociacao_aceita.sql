-- Permite que tanto quem pediu quanto quem anunciou cancele uma negociação (pendente ou aceita antes da entrega),
-- devolvendo o livro reservado para 'available', cancelando encontros ativos e notificando a outra parte.

create or replace function public.guard_v2_book_request_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.listing_id <> old.listing_id or new.requester_id <> old.requester_id then
    raise exception 'Participantes do pedido não podem ser alterados';
  end if;
  if old.status = 'pending' and new.status in ('accepted', 'rejected', 'cancelled') then
    return new;
  end if;
  if old.status = 'accepted' and new.status = 'cancelled' then
    return new;
  end if;
  raise exception 'Transição inválida do pedido';
end;
$$;

create or replace function public.cancel_book_request(target_request_id uuid)
returns public.v2_book_requests
language plpgsql
security definer
set search_path = ''
as $$
declare
  usuario uuid := (select auth.uid());
  pedido public.v2_book_requests%rowtype;
  livro public.v2_books%rowtype;
begin
  if usuario is null then
    raise exception 'Autenticação obrigatória';
  end if;

  select b.* into livro
  from public.v2_books b
  join public.v2_book_requests r on r.listing_id = b.id
  where r.id = target_request_id
  for update of b;

  if not found then
    raise exception 'Pedido não encontrado';
  end if;

  select * into pedido
  from public.v2_book_requests
  where id = target_request_id
  for update;

  if pedido.requester_id <> usuario and livro.owner_id <> usuario then
    raise exception 'Somente os participantes da negociação podem cancelá-la';
  end if;

  if pedido.status not in ('pending', 'accepted') then
    raise exception 'Esta negociação já foi encerrada';
  end if;

  if livro.status = 'delivered' or exists (
    select 1 from public.v2_deliveries d where d.request_id = target_request_id
  ) then
    raise exception 'Não é possível cancelar após a entrega do livro';
  end if;

  update public.v2_book_requests
     set status = 'cancelled'
   where id = target_request_id
  returning * into pedido;

  if livro.status = 'reserved' then
    update public.v2_books
       set status = 'available'
     where id = livro.id;
  end if;

  update public.v2_meetings
     set status = 'cancelled'
   where request_id = target_request_id
     and status in ('proposed', 'confirmed');

  return pedido;
end;
$$;

revoke all on function public.cancel_book_request(uuid) from public, anon;
grant execute on function public.cancel_book_request(uuid) to authenticated;

create or replace function public.v2_notify_request_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  livro public.v2_books%rowtype;
  autor_acao uuid := (select auth.uid());
begin
  select * into livro from public.v2_books where id = new.listing_id;
  if not found then return new; end if;

  if tg_op = 'INSERT' then
    insert into public.v2_notifications (user_id, title, message, type, action_url)
    values (
      livro.owner_id,
      'Novo pedido para o seu livro',
      'Alguém tem interesse em "' || left(livro.title, 80) || '". Veja o pedido e responda.',
      'request_received',
      '/pedidos-recebidos'
    );
  elsif new.status = 'accepted' and old.status is distinct from 'accepted' then
    insert into public.v2_notifications (user_id, title, message, type, action_url)
    values (
      new.requester_id,
      'Seu pedido foi aceito',
      'Combine a entrega de "' || left(livro.title, 80) || '" pelo chat e escolha o local e o horário do encontro.',
      'request_accepted',
      '/negociacao/' || new.id::text
    );
  elsif new.status = 'rejected' and old.status is distinct from 'rejected' then
    insert into public.v2_notifications (user_id, title, message, type, action_url)
    values (
      new.requester_id,
      'Seu pedido não foi aceito',
      'O pedido de "' || left(livro.title, 80) || '" não seguiu adiante. Que tal procurar outros livros?',
      'request_rejected',
      '/meus-pedidos'
    );
  elsif new.status = 'cancelled' and old.status is distinct from 'cancelled' then
    if autor_acao = livro.owner_id then
      insert into public.v2_notifications (user_id, title, message, type, action_url)
      values (
        new.requester_id,
        'Negociação cancelada',
        'Quem anunciou "' || left(livro.title, 80) || '" cancelou a negociação.',
        'request_cancelled',
        '/meus-pedidos'
      );
    else
      insert into public.v2_notifications (user_id, title, message, type, action_url)
      values (
        livro.owner_id,
        'Pedido cancelado',
        'Quem pediu "' || left(livro.title, 80) || '" desistiu da negociação.',
        'request_cancelled',
        '/pedidos-recebidos'
      );
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.v2_notify_request_change() from public, anon, authenticated;
