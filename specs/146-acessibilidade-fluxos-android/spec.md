# Acessibilidade dos fluxos auditados no Android

A auditoria no Galaxy A16 registrou barreiras em Explorar, Estante e Anunciar. A nota do Obsidian Mind `work/active/2026-11-28-auditoria-de-acessibilidade-android-do-ipebook-no-galaxy-a16.md` fundamenta o escopo. A inspeção do código de entrega identificou ainda um contador anunciado a cada segundo.

## Critérios de aceite

- Em Explorar, os quatro filtros rápidos e a contagem permanecem legíveis com fonte a 200%. Cada cartão tem um único controle para abrir e um favorito identificado pelo título.
- A busca informa mudanças na contagem e oferece editar o termo ou preparar um alerta quando ele não tem resultados. Limpar filtros mantém o termo.
- O seletor explica o efeito do filtro no catálogo e distingue a escolha do local de retirada de um anúncio.
- Na Estante, o nome acessível inclui o texto visível Anunciar livro. Ao tentar avançar com dados inválidos, Anunciar move o foco ao primeiro campo com erro.
- A etapa de fotos indica que se pode avançar sem imagem. A ação de publicar aparece na etapa Detalhes. Descartar um rascunho pede confirmação e permite desfazer na mesma sessão de edição.
- A entrega mantém o contador visual e anuncia apenas a aproximação do vencimento e a expiração.
- No Android, Pausar anúncio permanece na barra fixa inferior e segue o estilo verde da ação Continuar em Anunciar livro. Só a barra reserva a área segura inferior.

## Verificação

Cobrir os comportamentos alterados com os testes de componentes e do ViewModel, checar tipos e repetir os cenários aplicáveis no Galaxy A16. A negociação entre duas contas requer dados de teste para validação de ponta a ponta.
