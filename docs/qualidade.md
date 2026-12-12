# Qualidade, Testes Automatizados e Norma ISO/IEC 25010

Este documento detalha a estratégia de engenharia da qualidade do Ipebook, a suíte de testes automatizados multinível e a comprovação das características da norma **ISO/IEC 25010**.

---

## 1. Comandos de Validação e Execução

Executar na raiz do projeto:

```bash
# Execução rápida de toda a suíte de testes (Jest)
npm test

# Execução com relatório e conferência de cobertura de código (V8, mínimo 80%)
npm run test:coverage

# Suíte E2E Web em navegador real via Chrome CDP (sem Playwright)
npm run test:e2e

# Análise estática com Biome (0 erros; avisos não bloqueiam)
npm run lint

# Validação unificada obrigatória (TypeScript + Lint + Arquitetura + Design System + Numeração + Build Config + SQL + Cobertura + Docs)
npm run validate

# Verificação do build estático web
npm run build:web
```

O comando `npm run validate` é rigoroso e composto: caso qualquer checagem estática, regra
arquitetural ou teste falhe, o processo é abortado imediatamente com código de saída diferente de
zero. O Biome é executado com o formatter desativado: ele aponta problemas de correção, segurança
e complexidade sem reformatar a base existente.

Desde a spec 007, `validate` também executa `npm run test:sql`, que aplica as migrações em
PostgreSQL local via PGlite e verifica cenários de acesso permitido e negado. Esse teste não
substitui a aplicação das migrações e a conferência de RLS no Supabase hospedado.

---

## 2. Fundamentação na Norma ISO/IEC 25010

A qualidade do software do Ipebook foi projetada com base no modelo de produto da norma internacional **ISO/IEC 25010**, priorizando três características fundamentais:

| Característica ISO/IEC 25010 | Subcaracterística | Como o Ipebook implementa e comprova | Suíte de Testes Associada |
| :--- | :--- | :--- | :--- |
| **Adequação Funcional** (*Functional Suitability*) | **Completude e Corretude** | Regras puras de domínio validam títulos, autores, sanitização de strings, limites mínimos/máximos e casos de borda; casos de uso orquestram e isolam dados sem mutações colaterais. | [`tests/unit/bookValidator.test.ts`](../tests/unit/bookValidator.test.ts)<br>[`tests/unit/bookUseCases.test.ts`](../tests/unit/bookUseCases.test.ts)<br>[`tests/integration/homeIntegration.test.tsx`](../tests/integration/homeIntegration.test.tsx) |
| **Confiabilidade** (*Reliability*) | **Tolerância a Falhas e Recuperabilidade** | A camada de ViewModel gerencia concorrência (descarte de requisições antigas em corridas assíncronas), intercepta falhas técnicas para nunca expor dados internos sensíveis ao usuário e fornece mecanismo determinístico de retry. | [`tests/hooks/useHomeViewModel.test.tsx`](../tests/hooks/useHomeViewModel.test.tsx)<br>[`tests/components-mocked/homeViewMocked.test.tsx`](../tests/components-mocked/homeViewMocked.test.tsx) |
| **Usabilidade** (*Usability*) | **Acessibilidade e Operabilidade** | A View expõe semântica nativa clara (`accessibilityRole` de `header`, `alert` e `button`), rótulos para leitores de tela (`accessibilityLabel`) e oculta elementos puramente decorativos (`accessible={false}`). | [`tests/components/homeView.test.tsx`](../tests/components/homeView.test.tsx) e inspeção manual com leitor de tela |

---

## 3. Arquitetura da Suíte de Testes (Pirâmide de Testes)

A suíte adota a pirâmide de testes para garantir velocidade, alta fidelidade e facilidade de manutenção:

```text
          /------------\  Integração (tests/integration/)
        /              \ View + ViewModel + UseCase + DataSource real
       /----------------\  Componentes com RNTL e Mocks (tests/components/ e tests/components-mocked/)
      /                  \ Renderização semântica, acessibilidade e isolamento de tela
     /--------------------\  Unitários e Hooks (tests/unit/ e tests/hooks/)
    /                      \ Regras puras, validadores e ciclo de vida de ViewModel
   /------------------------```

### 3.1. Testes Unitários de Domínio (`tests/unit/`)
- **`bookValidator.test.ts` (13 testes):** Validação de limites (2 a 150 caracteres para título, 2 a 100 caracteres para autor), casos de borda exatos, rejeição de tipos primitivos inválidos, múltiplos erros acumulados e formatação de exibição.
- **`bookUseCases.test.ts` (4 testes):** Validação das regras de negócio dos casos de uso, imutabilidade de entidades devolvidas pelo datasource e propagação tipada de erros de domínio.

### 3.2. Testes de Hooks (`tests/hooks/`)
- **`useHomeViewModel.test.tsx` (5 testes):** Testes executados com `renderHook`, validando transição de estados de carregamento, sucesso com catálogo populado, tratamento de `DomainError`, sanitização de exceções técnicas inesperadas e proteção contra *race conditions* assíncronas.

### 3.3. Testes de Componentes com RNTL (`tests/components/`)
- **`homeView.test.tsx` (4 testes):** Renderização da tela inicial com `@testing-library/react-native`, verificando semântica de cabeçalhos (`header`), mensagens contextuais e comportamento visual no catálogo vazio.

### 3.4. Testes de Componentes com Mock (`tests/components-mocked/`)
- **`homeViewMocked.test.tsx` (3 testes):** Mock explícito de `useHomeViewModel` para simular estados de carregamento forçado (`ActivityIndicator`), alerta de erro (`accessibilityRole="alert"`) e disparo de nova tentativa ao pressionar o botão "Tentar novamente".

### 3.5. Testes de Integração Real (`tests/integration/`)
- **`homeIntegration.test.tsx` (2 testes):** Exercita o fluxo completo de ponta a ponta sem nenhum mock de regra de negócio, ligando `MemoryBookDataSource` -> `BookUseCases` -> `useHomeViewModel` -> Renderização nativa da View.

### 3.6. Testes E2E Web (CDP) e validação em dispositivo

A suíte Web executa oito cenários no Chrome headless via Chrome DevTools Protocol (CDP) em Node.js 24, usando o backend em memória. Rode `npm run test:e2e` para testar a exportação existente ou `npm run test:e2e:build` para regenerá-la. [Cenários](../tests/e2e/run.mjs) · [ADR 0112](adr/0112-e2e-web-cdp.md)

A suíte Maestro cobre seis fluxos Android. Login nativo, QR Code em dois aparelhos, recebimento de push e leitores de tela exigem conferência em aparelho físico. As pré-condições para cada cenário estão no [guia da suíte Android](../.maestro/README.md).

---

## 4. Cobertura de Código

A verificação é realizada pelo Jest com provedor V8 (`coverageProvider: "v8"` em [`jest.config.cjs`](../jest.config.cjs)), exigindo o mínimo de 80% em todas as métricas.

A quantidade de testes, os percentuais medidos de cobertura e a data da execução ficam no [estado verificado](estado.md#1-estado-verificado-em-execução).

### 4.1. Lint e dependências

O `npm run lint` executa o Biome. O preset recomendado está em [biome.json](../biome.json), com o formatador desativado. A regra `useHookAtTopLevel` é tratada como erro.

Use `npm audit --omit=dev` para consultar o estado das dependências contra os avisos disponíveis na data da execução. Os overrides vigentes ficam em [package.json](../package.json).
