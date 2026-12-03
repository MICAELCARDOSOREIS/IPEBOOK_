-- Ponto de encontro comunitário em Batalha, PI (Praça da Matriz) na tabela v2_meetings

alter table public.v2_meetings
  drop constraint if exists v2_meetings_point_name_check;

alter table public.v2_meetings
  add constraint v2_meetings_point_name_check
  check (
    point_name in (
      'Campus IFPI Piripiri (Recepção ou Biblioteca)',
      'Praça da Bandeira (Centro)',
      'Museu de Piripiri',
      'Praça de Eventos',
      'Praça da Matriz (Batalha)'
    )
  );
