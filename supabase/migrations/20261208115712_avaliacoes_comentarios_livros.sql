-- A avaliação registra a opinião e a obra da negociação, sem confiar no livro enviado pelo cliente.
alter table public.v2_ratings
  add column if not exists comment text,
  add column if not exists listing_id uuid references public.v2_books(id) on delete set null,
  add column if not exists listing_title text;

alter table public.v2_ratings
  add constraint v2_ratings_comment_length
  check (comment is null or (char_length(trim(comment)) between 1 and 1000));

alter table public.v2_ratings
  add constraint v2_ratings_no_self_review
  check (rater_id <> rated_user_id) not valid;

update public.v2_ratings rating
set listing_id = request.listing_id,
    listing_title = book.title
from public.v2_book_requests request
join public.v2_books book on book.id = request.listing_id
where rating.request_id = request.id;

create function public.v2_fill_rating_book()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  select request.listing_id, book.title
  into new.listing_id, new.listing_title
  from public.v2_book_requests request
  join public.v2_books book on book.id = request.listing_id
  where request.id = new.request_id;
  if not found then
    raise exception 'Negociação não encontrada';
  end if;
  return new;
end;
$$;

create trigger v2_ratings_fill_book
before insert or update of request_id on public.v2_ratings
for each row execute function public.v2_fill_rating_book();

comment on column public.v2_ratings.comment is 'Comentário opcional da avaliação, limitado a 1000 caracteres.';
comment on column public.v2_ratings.listing_id is 'Livro relacionado ao pedido avaliado.';
comment on column public.v2_ratings.listing_title is 'Título do livro no momento da avaliação.';
