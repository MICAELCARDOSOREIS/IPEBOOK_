# Atualização do catálogo após publicação

O catálogo do IpêBook mantido em memória deve refletir a confirmação da publicação na sessão atual. A nota `work/active/IpeBook.md` do Obsidian Mind identifica o projeto e sua arquitetura. A conexão entre publicação e atualização foi verificada no código.

- Publicar um anúncio novo ou um rascunho deve atualizar as instâncias montadas do catálogo e invalidar a cópia em memória que uma nova tela poderia reutilizar.
- O livro deve aparecer em Recém-adicionados ao voltar para Início, quando passa pelos filtros ativos, sem reiniciar o app ou a sessão.
- Uma leitura anterior à atualização não pode gravar novamente a cópia antiga em memória.
- Verificar publicação direta e retomada de rascunho com o catálogo montado durante a ação.
