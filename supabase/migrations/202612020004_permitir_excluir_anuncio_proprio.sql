-- Permite que o dono exclua o próprio anúncio quando estiver em rascunho, disponível ou pausado
-- (mantendo proteção contra exclusão física em negociação reservada, entregue ou em moderação).

drop policy if exists "Dono descarta o próprio rascunho nesta versão" on public.v2_books;
drop policy if exists "Dono exclui o próprio anúncio disponível, pausado ou rascunho" on public.v2_books;

create policy "Dono exclui o próprio anúncio disponível, pausado ou rascunho"
  on public.v2_books
  for delete
  to authenticated
  using (
    owner_id = (select auth.uid())
    and status in ('draft', 'available', 'paused')
  );
