# Correções observadas no localhost em 7 de dezembro de 2026

## Contexto e escopo

Corrigir os defeitos observados nas três rodadas de teste web em 1350 × 674, a partir da `develop`. O catálogo público deve refletir os dados persistidos no Supabase para Piripiri e Batalha. Não usar a branch `fix/correcoes-testes-localhost` como base nem publicar alterações remotas sem a autorização correspondente.

## Critérios de aceite

1. **Catálogo e dados:** cidade do anúncio deriva do perfil; ordenação é estável; seed é idempotente; cache offline expira em até 60 minutos; números de Início, Pesquisa, Perfil e Estante usam os mesmos conjuntos e estados; filtros de cidade excluem a outra cidade; recomendações não incluem o livro atual.
2. **Anúncios:** cidade do perfil não provoca laço de renderização; etapa 3 usa o nome “Revisão e publicação”; ações web permanecem visíveis; títulos genéricos de teste são rejeitados; a regra de fotos é explícita; toque durante recarga da Estante não gerencia outro livro; exclusão volta para `/meus-anuncios`.
3. **Comunicação e negociação:** preferências de notificações abrem em `/perfil/configuracoes`; selo do sino reage à leitura sem recarga; conversa com sebo explica a condição de abertura; entrega por QR mostra controle e erros aos participantes elegíveis; fluxo ativo é verificado quando houver negociação de teste adequada.
4. **Conteúdo:** Sobre, Ajuda e Termos descrevem Piripiri e Batalha; ponto de encontro, prévia de perfil, títulos e autores exibem nomes corretos; ISBN-10 é convertido quando necessário e o ISBN 9788535902778 identifica a obra correta; rodapé e aviso 18+ aparecem nas telas indicadas.
5. **Avaliações:** comentário e livro são persistidos e exibidos; a própria pessoa não aparece como avaliadora de si; migração e políticas preservam acesso autorizado.
6. **Dados e configuração:** remover apenas anúncios públicos com título de teste no Supabase, sem apagar contas; registrar a chave pública do Google Books na configuração de produção; localhost usa `EXPO_PUBLIC_BACKEND=supabase`.
7. **Verificação:** medir latência de conversas e sebo antes/depois; validar desktop, 390 px e 768 px, QR real, denúncia de anúncio alheio, rodapé e avisos no navegador; executar testes focados, SQL e validação do projeto.

## Referências do cofre

- `brain/Como Usar o Obsidian Mind.md`: consulta `search` → `expand` → `recall` e registro do trabalho.
- `brain/Regras de Engenharia.md`: português, testes reais, Spec Kit e controle de versão na `develop`.
- `brain/Gotchas.md`: cuidado com Expo, Supabase e ambiente local.
- `reference/Blueprint de Novo Projeto.md` e `reference/Guia de Stacks e Arquiteturas.md`: planejamento proporcional e validação por fluxo.
- `brain/Kit de Skills e Ferramentas.md`: usar ferramentas pertinentes sem instalar coleções inteiras.
- `reference/Ambiente e Ferramentas da Maquina.md` e `reference/Mapa de Projetos e Stack.md`: comandos e stack local.

## Limites de validação

Os dados das três rodadas são evidência inicial, não prova de reprodução no estado atual. Alterações no banco e configuração de produção são registradas separadamente das correções locais.
