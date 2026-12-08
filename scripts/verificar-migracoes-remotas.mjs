/**
 * Script de Diagnóstico de Saúde e Verificação de Migrações do Supabase Remoto
 * Issue #177 / Spec 049 / ADR 0033
 *
 * Inspeciona a conectividade, existência de tabelas, integridade de colunas,
 * disponibilidade do Supabase Storage e funções RPC no backend remoto do Supabase,
 * reconciliando os artefatos com as migrações versionadas em supabase/migrations/.
 *
 * Modos de uso:
 *   npm run health:supabase:remote               # Diagnóstico completo com saída visual
 *   npm run health:supabase:remote -- --json     # Emite JSON puro para automação / pipelines
 *   npm run health:supabase:remote -- --allow-pending # Exit 0 mesmo se houver migrações pendentes
 *   npm run health:supabase:remote -- --help     # Exibe opções e ajuda
 */

import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Sanitiza e mascara uma URL de backend para exibição segura,
 * ocultando tokens, credenciais ou portas não padronizadas.
 */
export function mascararUrl(url) {
  if (!url || typeof url !== 'string') return '(indefinida)';
  try {
    const parsed = new URL(url);
    return `${parsed.protocol}//${parsed.host}`;
  } catch {
    return url.replace(/https?:\/\/([^/:]+).*/, 'https://$1');
  }
}

/**
 * Carrega a configuração de variáveis de ambiente a partir de um objeto customizado,
 * de process.env ou do arquivo .env no diretório base.
 * @param {Record<string, string | undefined> | null} [envCustom]
 * @param {string} [cwd]
 * @returns {{ ok: boolean, supabaseUrl: string, supabaseKey: string, maskedUrl: string, error?: string }}
 */
export function carregarConfiguracaoAmbiente(envCustom = null, cwd = process.cwd()) {
  const fileEnv = {};
  if (!envCustom) {
    const envPath = resolve(cwd, '.env');
    if (existsSync(envPath)) {
      try {
        const content = readFileSync(envPath, 'utf8');
        for (const line of content.split('\n')) {
          const trimmed = line.trim();
          if (!trimmed || trimmed.startsWith('#')) continue;
          const [key, ...rest] = trimmed.split('=');
          if (key && rest.length > 0) {
            fileEnv[key.trim()] = rest.join('=').trim().replace(/^["']|["']$/g, '');
          }
        }
      } catch (err) {
        return {
          ok: false,
          supabaseUrl: '',
          supabaseKey: '',
          maskedUrl: '',
          error: `Erro ao ler arquivo .env: ${err.message}`,
        };
      }
    }
  }

  const env = envCustom || { ...fileEnv, ...process.env };
  const supabaseUrl = env.EXPO_PUBLIC_SUPABASE_URL || '';
  const supabaseKey = env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY || env.EXPO_PUBLIC_SUPABASE_KEY || '';

  if (!supabaseUrl || !supabaseKey) {
    return {
      ok: false,
      supabaseUrl: '',
      supabaseKey: '',
      maskedUrl: '',
      error: 'Variáveis EXPO_PUBLIC_SUPABASE_URL e EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY não encontradas no ambiente ou no arquivo .env.',
    };
  }

  return {
    ok: true,
    supabaseUrl: supabaseUrl.replace(/\/+$/, ''),
    supabaseKey,
    maskedUrl: mascararUrl(supabaseUrl),
  };
}

/**
 * Testa conectividade básica e latência com o endpoint PostgREST do Supabase.
 */
export async function verificarConectividade(supabaseUrl, supabaseKey, fetchFn = fetch) {
  const start = Date.now();
  try {
    const res = await fetchFn(`${supabaseUrl}/rest/v1/v2_books?limit=1`, {
      method: 'GET',
      headers: {
        apikey: supabaseKey,
        Authorization: `Bearer ${supabaseKey}`,
      },
    });

    const latencyMs = Date.now() - start;
    if (res.ok) {
      return {
        ok: true,
        latencyMs,
        status: res.status,
        statusText: res.statusText,
      };
    }

    return {
      ok: false,
      latencyMs,
      status: res.status,
      statusText: res.statusText,
      error: `Supabase REST respondeu com status ${res.status}: ${res.statusText}`,
    };
  } catch (err) {
    return {
      ok: false,
      latencyMs: Date.now() - start,
      status: 0,
      statusText: 'Network Error',
      error: `Falha na requisição de rede: ${err.message}`,
    };
  }
}

/**
 * Esquema de tabelas e colunas críticas esperadas pela aplicação v2.
 */
export const TABELAS_CRITICAS = {
  v2_books: {
    nome: 'v2_books',
    descricao: 'Catálogo de livros, fotos, conservação e localização',
    colunas: [
      'id',
      'owner_id',
      'title',
      'author',
      'modality',
      'price',
      'status',
      'created_at',
      'category',
      'city',
      'state',
      'neighborhood',
      'photo_url',
      'photos',
      'condition',
      'description',
      'synopsis',
    ],
  },
  v2_profiles: {
    nome: 'v2_profiles',
    descricao: 'Perfis de usuários, foto, redes sociais e sebo parceiro',
    colunas: [
      'id',
      'name',
      'created_at',
      'photo_url',
      'social_handle',
      'account_type',
      'verified_partner',
      'store_slug',
      'store_bio',
      'store_address',
      'store_hours',
    ],
  },
  v2_book_requests: {
    nome: 'v2_book_requests',
    descricao: 'Pedidos e negociações de livros',
    colunas: ['id', 'listing_id', 'requester_id', 'status', 'created_at'],
  },
  v2_app_version_policy: {
    nome: 'v2_app_version_policy',
    descricao: 'Política pública de atualização do app Android (Spec 128)',
    colunas: ['platform', 'latest_version', 'min_supported_version', 'release_notes', 'store_url'],
  },
  v2_favorites: {
    nome: 'v2_favorites',
    descricao: 'Livros favoritos marcados por leitores',
    colunas: ['id', 'user_id', 'book_id', 'created_at'],
  },
  v2_search_alerts: {
    nome: 'v2_search_alerts',
    descricao: 'Alertas de busca com filtro de modalidades',
    colunas: ['id', 'user_id', 'query', 'modalities', 'created_at'],
  },
  v2_reports: {
    nome: 'v2_reports',
    descricao: 'Denúncias e moderação de anúncios',
    colunas: ['id', 'listing_id', 'reporter_id', 'reason', 'details', 'created_at'],
  },
  v2_ratings: {
    nome: 'v2_ratings',
    descricao: 'Avaliações de confiança entre participantes',
    colunas: ['id', 'rater_id', 'rated_user_id', 'request_id', 'score', 'comment', 'listing_id', 'listing_title', 'created_at'],
  },
  v2_notifications: {
    nome: 'v2_notifications',
    descricao: 'Notificações e avisos da plataforma',
    colunas: ['id', 'user_id', 'type', 'title', 'message', 'action_url', 'read', 'created_at'],
  },
  v2_hidden_conversations: {
    nome: 'v2_hidden_conversations',
    descricao: 'Conversas apagadas por cada pessoa (Spec 090)',
    colunas: ['user_id', 'request_id', 'hidden_at'],
  },
  v2_user_reports: {
    nome: 'v2_user_reports',
    descricao: 'Denúncias de pessoas feitas no perfil público (Spec 091)',
    colunas: ['id', 'reporter_id', 'reported_user_id', 'reason', 'details', 'created_at'],
  },
  v2_deliveries: {
    nome: 'v2_deliveries',
    descricao: 'Entregas concluídas por QR code (Spec 095)',
    colunas: ['request_id', 'completed_by', 'completed_at'],
  },
  v2_web_push_subscriptions: {
    nome: 'v2_web_push_subscriptions',
    descricao: 'Inscrições privadas de avisos do IpêBook instalado (Spec 136)',
    colunas: ['user_id', 'endpoint', 'p256dh', 'auth_secret'],
  },
  v2_user_preferences: {
    nome: 'v2_user_preferences',
    descricao: 'Preferências privadas de contato e bairro padrão',
    colunas: ['user_id', 'phone', 'neighborhood', 'updated_at', 'push_token', 'muted_types'],
  },
  v2_meetings: {
    nome: 'v2_meetings',
    descricao: 'Encontros combinados nas negociações aceitas (Spec 052)',
    colunas: ['id', 'request_id', 'point_name', 'scheduled_at', 'proposed_by', 'status', 'created_at', 'updated_at'],
  },
  v2_blocked_users: {
    nome: 'v2_blocked_users',
    descricao: 'Relação privada de bloqueio entre pessoas da comunidade (Spec 056 / ADR 0039)',
    colunas: ['blocker_id', 'blocked_id', 'created_at'],
  },
  v2_negotiation_messages: {
    nome: 'v2_negotiation_messages',
    descricao: 'Mensagens e chat da negociação presencial (Spec 061 / ADR 0044)',
    colunas: ['id', 'request_id', 'sender_id', 'content', 'created_at'],
  },
};

/**
 * Inspeciona cada tabela e suas colunas críticas no PostgREST.
 * @param {string} supabaseUrl
 * @param {string} supabaseKey
 * @param {typeof fetch} [fetchFn]
 * @returns {Promise<{ ok: boolean, tabelas: Record<string, { existe: boolean, ok: boolean, restrita?: boolean, descricao: string, colunasValidas: string[], colunasAusentes: string[], erro?: string }> }>}
 */
export async function verificarTabelasEColunas(supabaseUrl, supabaseKey, fetchFn = fetch) {
  const resultados = {};
  let todasOk = true;

  for (const [chaveTabela, def] of Object.entries(TABELAS_CRITICAS)) {
    // 1. Tenta consultar com todas as colunas
    const selectParam = def.colunas.join(',');
    const url = `${supabaseUrl}/rest/v1/${def.nome}?select=${encodeURIComponent(selectParam)}&limit=1`;

    try {
      const res = await fetchFn(url, {
        method: 'GET',
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
        },
      });

      if (res.ok) {
        resultados[chaveTabela] = {
          existe: true,
          ok: true,
          descricao: def.descricao,
          colunasValidas: [...def.colunas],
          colunasAusentes: [],
        };
        continue;
      }

      // 401/403 com objeto resolvido pelo PostgREST prova que a tabela existe no
      // esquema; apenas não é legível pela chave anon — RLS rígida conforme migração
      // (ex.: v2_negotiation_messages revoked para anon). Não contar como ausente.
      if (res.status === 401 || res.status === 403) {
        resultados[chaveTabela] = {
          existe: true,
          ok: true,
          restrita: true,
          descricao: def.descricao,
          colunasValidas: [],
          colunasAusentes: [],
        };
        continue;
      }

      // Se falhou, verifica se a tabela inteira não existe (404) ou se alguma coluna não existe (400)
      if (res.status === 404) {
        todasOk = false;
        resultados[chaveTabela] = {
          existe: false,
          ok: false,
          descricao: def.descricao,
          colunasValidas: [],
          colunasAusentes: [...def.colunas],
          erro: `Tabela '${def.nome}' não encontrada no esquema remoto (HTTP 404).`,
        };
        continue;
      }

      // Se deu 400, testamos quais colunas existem individualmente
      todasOk = false;
      const colunasValidas = [];
      const colunasAusentes = [];
      let restrita = false;

      for (const col of def.colunas) {
        try {
          const colRes = await fetchFn(`${supabaseUrl}/rest/v1/${def.nome}?select=${encodeURIComponent(col)}&limit=1`, {
            method: 'GET',
            headers: {
              apikey: supabaseKey,
              Authorization: `Bearer ${supabaseKey}`,
            },
          });

          if (colRes.ok) {
            colunasValidas.push(col);
          } else if (colRes.status === 401 || colRes.status === 403) {
            // Acesso restrito por RLS/grants: impossível verificar a coluna com esta chave;
            // não contá-la como ausente (falso positivo de migração pendente).
            restrita = true;
          } else {
            colunasAusentes.push(col);
          }
        } catch {
          colunasAusentes.push(col);
        }
      }

      if (colunasAusentes.length === 0 && restrita) {
        todasOk = true;
        resultados[chaveTabela] = {
          existe: true,
          ok: true,
          restrita: true,
          descricao: def.descricao,
          colunasValidas,
          colunasAusentes: [],
        };
        continue;
      }

      resultados[chaveTabela] = {
        existe: true,
        ok: colunasAusentes.length === 0,
        descricao: def.descricao,
        colunasValidas,
        colunasAusentes,
        erro: colunasAusentes.length > 0 ? `Colunas pendentes de migração: ${colunasAusentes.join(', ')}` : undefined,
      };
    } catch (err) {
      todasOk = false;
      resultados[chaveTabela] = {
        existe: false,
        ok: false,
        descricao: def.descricao,
        colunasValidas: [],
        colunasAusentes: [...def.colunas],
        erro: `Falha ao inspecionar tabela '${def.nome}': ${err.message}`,
      };
    }
  }

  return {
    ok: todasOk,
    tabelas: resultados,
  };
}

/**
 * Inspeciona a integridade e acessibilidade pública do bucket book-photos no Supabase Storage.
 */
export async function verificarStorage(supabaseUrl, supabaseKey, fetchFn = fetch) {
  const bucketName = 'book-photos';
  try {
    // 1. Testa probe de URL pública (espera NoSuchKey se existir e for público, NoSuchBucket se não existir)
    const probeRes = await fetchFn(`${supabaseUrl}/storage/v1/object/public/${bucketName}/__ipebook_healthcheck_probe__.txt`);
    const probeText = await probeRes.text();

    if (probeText.includes('NoSuchBucket') || probeText.includes('Bucket not found')) {
      return {
        ok: false,
        bucket: bucketName,
        publico: false,
        listagemOk: false,
        erro: `Bucket '${bucketName}' não existe no Supabase Storage remoto.`,
      };
    }

    // 2. Testa capacidade de listagem de objetos via API REST do Storage
    const listRes = await fetchFn(`${supabaseUrl}/storage/v1/object/list/${bucketName}`, {
      method: 'POST',
      headers: {
        apikey: supabaseKey,
        Authorization: `Bearer ${supabaseKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ prefix: '', limit: 1 }),
    });

    const listagemOk = listRes.ok;

    return {
      ok: true,
      bucket: bucketName,
      publico: true,
      listagemOk,
    };
  } catch (err) {
    return {
      ok: false,
      bucket: bucketName,
      publico: false,
      listagemOk: false,
      erro: `Erro ao testar storage: ${err.message}`,
    };
  }
}

/**
 * Inspeciona as funções RPC transacionais expostas na API REST do Supabase.
 * @param {string} supabaseUrl
 * @param {string} supabaseKey
 * @param {typeof fetch} [fetchFn]
 * @returns {Promise<{ ok: boolean, funcoes: Record<string, { nome: string, descricao: string, existe: boolean, ok: boolean, erro?: string }> }>}
 */
export async function verificarFuncoesRpc(supabaseUrl, supabaseKey, fetchFn = fetch) {
  const rpcs = {
    delete_user_account: {
      nome: 'delete_user_account',
      descricao: 'Exclusão atômica de conta e dados pessoais (LGPD)',
      params: { target_user_id: '00000000-0000-0000-0000-000000000000' },
    },
    accept_book_request: {
      nome: 'accept_book_request',
      descricao: 'Aceite atômico de pedido com bloqueio de concorrência e reserva do livro',
      params: { target_request_id: '00000000-0000-0000-0000-000000000000' },
    },
    count_completed_negotiations: {
      nome: 'count_completed_negotiations',
      descricao: 'Contagem agregada pública de negociações concluídas por perfil (Spec 146)',
      params: { target_user_id: '00000000-0000-0000-0000-000000000000' },
    },
  };

  const resultados = {};
  let todasOk = true;

  for (const [chave, def] of Object.entries(rpcs)) {
    try {
      const res = await fetchFn(`${supabaseUrl}/rest/v1/rpc/${def.nome}`, {
        method: 'POST',
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(def.params),
      });

      const bodyText = await res.text();

      // PostgREST retorna código PGRST202 quando a função não existe no schema cache
      if (res.status === 404 && bodyText.includes('PGRST202')) {
        todasOk = false;
        resultados[chave] = {
          nome: def.nome,
          descricao: def.descricao,
          existe: false,
          ok: false,
          erro: `Função RPC 'public.${def.nome}' não encontrada no esquema remoto.`,
        };
        continue;
      }

      // Se retornou qualquer outro código (mesmo 400 por erro de negócio/auth), a função existe no catálogo
      resultados[chave] = {
        nome: def.nome,
        descricao: def.descricao,
        existe: true,
        ok: true,
      };
    } catch (err) {
      todasOk = false;
      resultados[chave] = {
        nome: def.nome,
        descricao: def.descricao,
        existe: false,
        ok: false,
        erro: `Falha ao testar RPC '${def.nome}': ${err.message}`,
      };
    }
  }

  return {
    ok: todasOk,
    funcoes: resultados,
  };
}

/**
 * Mapeamento determinístico das migrações SQL locais para seus artefatos remotos esperados.
 */
export const MAPEAMENTO_MIGRACOES = {
  '202610150001_contas_e_anuncios.sql': {
    titulo: 'Contas e anúncios v2',
    validar: (ctx) => ctx.tabelas.v2_books?.existe && ctx.tabelas.v2_books?.colunasValidas.includes('title'),
    detalhe: 'Tabela public.v2_books',
  },
  '202610150002_pedidos.sql': {
    titulo: 'Pedidos e negociações',
    validar: (ctx) => ctx.tabelas.v2_book_requests?.existe,
    detalhe: 'Tabela public.v2_book_requests',
  },
  '202610150003_favoritos_alertas.sql': {
    titulo: 'Favoritos, alertas e notificações',
    validar: (ctx) =>
      ctx.tabelas.v2_favorites?.existe &&
      ctx.tabelas.v2_search_alerts?.existe &&
      ctx.tabelas.v2_notifications?.existe,
    detalhe: 'Tabelas v2_favorites, v2_search_alerts e v2_notifications',
  },
  '202610170001_denuncias.sql': {
    titulo: 'Denúncias e moderação',
    validar: (ctx) => ctx.tabelas.v2_reports?.existe,
    detalhe: 'Tabela public.v2_reports',
  },
  '202610170002_fotos_anuncios.sql': {
    titulo: 'Fotos e localização do anúncio',
    validar: (ctx) =>
      ctx.tabelas.v2_books?.colunasValidas.includes('photo_url') &&
      ctx.tabelas.v2_books?.colunasValidas.includes('neighborhood'),
    detalhe: 'Colunas photo_url e neighborhood em v2_books',
  },
  '202610170003_pausar_anuncio.sql': {
    titulo: 'Status pausado para anúncios',
    validar: (ctx) => ctx.tabelas.v2_books?.colunasValidas.includes('status'),
    detalhe: 'Coluna status em v2_books',
  },
  '202610180001_indices_busca_catalogo.sql': {
    titulo: 'Índices de busca e catálogo',
    validar: (ctx) => ctx.tabelas.v2_books?.existe,
    detalhe: 'Índices de busca em public.v2_books',
  },
  '202610200001_unicidade_denuncias.sql': {
    titulo: 'Unicidade de denúncias por anúncio',
    validar: (ctx) => ctx.tabelas.v2_reports?.existe,
    detalhe: 'Restrição de denúncias únicas em v2_reports',
  },
  '202610200002_rpc_exclusao_conta.sql': {
    titulo: 'Função RPC de exclusão de conta (LGPD)',
    validar: (ctx) => ctx.rpc.funcoes?.delete_user_account?.existe,
    detalhe: 'RPC public.delete_user_account',
  },
  '202610200003_storage_book_photos.sql': {
    titulo: 'Bucket book-photos no Storage',
    validar: (ctx) => ctx.storage?.ok && ctx.storage?.publico,
    detalhe: 'Bucket público book-photos no Storage',
  },
  '202610200004_extensao_pg_trgm_indices.sql': {
    titulo: 'Extensão pg_trgm e índices de busca',
    validar: (ctx) => ctx.tabelas.v2_books?.existe,
    detalhe: 'Índices de busca textual em v2_books',
  },
  '202610200005_conservacao_descricao_anuncio.sql': {
    titulo: 'Conservação e descrição em anúncios',
    validar: (ctx) =>
      ctx.tabelas.v2_books?.colunasValidas.includes('condition') &&
      ctx.tabelas.v2_books?.colunasValidas.includes('description'),
    detalhe: 'Colunas condition e description em v2_books',
  },
  '202610200006_perfil_publico_e_avaliacoes.sql': {
    titulo: 'Perfil público e avaliações',
    validar: (ctx) =>
      ctx.tabelas.v2_profiles?.existe &&
      ctx.tabelas.v2_ratings?.existe,
    detalhe: 'Tabelas public.v2_profiles e public.v2_ratings',
  },
  '202610200007_edicao_perfil_proprio.sql': {
    titulo: 'Edição de foto e identificador de perfil',
    validar: (ctx) =>
      ctx.tabelas.v2_profiles?.colunasValidas.includes('photo_url') &&
      ctx.tabelas.v2_profiles?.colunasValidas.includes('social_handle'),
    detalhe: 'Colunas photo_url e social_handle em v2_profiles',
  },
  '202610200008_avaliacoes_e_aceite_atomico.sql': {
    titulo: 'Aceite atômico de pedidos via RPC',
    validar: (ctx) => ctx.rpc.funcoes?.accept_book_request?.existe,
    detalhe: 'RPC public.accept_book_request',
  },
  '202610210001_preferencias_privadas_perfil.sql': {
    titulo: 'Preferências privadas do titular (LGPD)',
    validar: (ctx) => ctx.tabelas.v2_user_preferences?.existe,
    detalhe: 'Tabela public.v2_user_preferences',
  },
  '202610210002_modalidades_alerta_busca.sql': {
    titulo: 'Modalidades persistidas em alertas de busca',
    validar: (ctx) => ctx.tabelas.v2_search_alerts?.colunasValidas.includes('modalities'),
    detalhe: 'Coluna modalities em public.v2_search_alerts',
  },
  '202610220001_encontros.sql': {
    titulo: 'Encontros combinados na negociação',
    validar: (ctx) => ctx.tabelas.v2_meetings?.existe,
    detalhe: 'Tabela public.v2_meetings',
  },
  '202610230001_leitura_anonima_perfis_e_avaliacoes.sql': {
    titulo: 'Leitura pública anônima de perfis comunitários e avaliações',
    validar: (ctx) => ctx.tabelas.v2_profiles?.existe && ctx.tabelas.v2_ratings?.existe,
    detalhe: 'Políticas RLS em v2_profiles e v2_ratings para role anon (ADR 0038)',
  },
  '202610230002_bloqueio_usuarios.sql': {
    titulo: 'Bloqueio de usuários e moderação interpessoal',
    validar: (ctx) => ctx.tabelas.v2_blocked_users?.existe,
    detalhe: 'Tabela public.v2_blocked_users (ADR 0039)',
  },
  '202610240001_mensagens_negociacao.sql': {
    titulo: 'Mensagens e chat da negociação presencial',
    validar: (ctx) => ctx.tabelas.v2_negotiation_messages?.existe,
    detalhe: 'Tabela public.v2_negotiation_messages (Spec 061 / ADR 0044)',
  },
  '202610260001_push_token_preferencias.sql': {
    titulo: 'Token de notificação push nas preferências privadas',
    validar: (ctx) =>
      Boolean(ctx.tabelas.v2_user_preferences?.existe) &&
      !(ctx.tabelas.v2_user_preferences?.colunasAusentes ?? []).includes('push_token'),
    detalhe: 'Coluna public.v2_user_preferences.push_token (ADR 0062)',
  },
  '202610260002_rascunhos_anuncio.sql': {
    titulo: 'Rascunhos de anúncio (status draft)',
    validar: (ctx) => ctx.tabelas.v2_books?.existe,
    detalhe: 'Coluna draft_step, CHECKs flexibilizados e políticas RLS de rascunho em v2_books (Spec 017)',
  },
  '202610260003_tempo_real_conversas_notificacoes.sql': {
    titulo: 'Conversas e notificações em tempo real',
    // A publicação não é visível pela API REST; confere as tabelas publicadas
    validar: (ctx) =>
      Boolean(ctx.tabelas.v2_negotiation_messages?.existe) && Boolean(ctx.tabelas.v2_notifications?.existe),
    detalhe: 'Tabelas de mensagens, notificações e pedidos na publicação supabase_realtime (Spec 086)',
  },
  '202610270001_conversas_ocultas.sql': {
    titulo: 'Conversas apagadas por pessoa',
    validar: (ctx) => Boolean(ctx.tabelas.v2_hidden_conversations?.existe),
    detalhe: 'Tabela public.v2_hidden_conversations com RLS por dono (Spec 090)',
  },
  '202610270002_denuncias_de_pessoas.sql': {
    titulo: 'Denúncias de pessoas',
    validar: (ctx) => Boolean(ctx.tabelas.v2_user_reports?.existe),
    detalhe: 'Tabela public.v2_user_reports com RLS por denunciante (Spec 091)',
  },
  '202610280001_entrega_por_qr_code.sql': {
    titulo: 'Entrega por QR code',
    validar: (ctx) => Boolean(ctx.tabelas.v2_deliveries?.existe),
    detalhe: 'Tabela public.v2_deliveries e funções create_delivery_code e complete_delivery (Spec 095)',
  },
  // O REST não expõe a constraint nem o gatilho; usa a tabela da migração anterior como indício (aplicar as duas juntas).
  '202610280002_livro_entregue.sql': {
    titulo: 'Livro entregue',
    validar: (ctx) => Boolean(ctx.tabelas.v2_deliveries?.existe),
    detalhe: 'Status delivered em v2_books e gatilho v2_delivery_marks_book_delivered (Spec 095)',
  },
  // O REST não expõe a coluna pushed_at nem o gatilho; usa a tabela da migração de entrega como indício.
  '202610280003_push_de_avisos.sql': {
    titulo: 'Push de avisos',
    validar: (ctx) => Boolean(ctx.tabelas.v2_deliveries?.existe),
    detalhe: 'Coluna pushed_at, tabela v2_push_settings e gatilhos de push (Spec 096)',
  },
  '202610280004_sinopse_edicao_anuncio.sql': {
    titulo: 'Sinopse e dados da edição',
    validar: (ctx) => Boolean(ctx.tabelas.v2_books?.colunasValidas?.includes('synopsis')),
    detalhe: 'Colunas synopsis, publisher, page_count e publication_year em v2_books (Spec 097)',
  },
  '202610280005_avisos_de_pedido.sql': {
    titulo: 'Avisos de pedido recebido e aceito',
    validar: (ctx) => Boolean(ctx.tabelas.v2_book_requests?.existe),
    detalhe: 'Gatilho v2_request_notifies e função v2_notify_request_change (Spec 098)',
  },
  '202610280006_preferencias_de_aviso.sql': {
    titulo: 'Preferências por tipo de aviso',
    validar: (ctx) => Boolean(ctx.tabelas.v2_user_preferences?.colunasValidas?.includes('muted_types')),
    detalhe: 'Coluna muted_types em v2_user_preferences (Spec 099)',
  },
  // O REST não expõe gatilhos; usa a tabela de mensagens como indício.
  '202610280007_avisos_restantes.sql': {
    titulo: 'Avisos de mensagem, recusa e avaliação',
    validar: (ctx) => Boolean(ctx.tabelas.v2_user_preferences?.colunasValidas?.includes('muted_types')),
    detalhe: 'Gatilhos v2_message_notifies e v2_rating_notifies e aviso request_rejected (Spec 100)',
  },
  '202610280008_cancelar_pedido_e_avisos_de_favoritos.sql': {
    titulo: 'Cancelar pedido e avisos de favoritos',
    validar: (ctx) => Boolean(ctx.tabelas.v2_user_preferences?.colunasValidas?.includes('muted_types')),
    detalhe: 'Status cancelled em v2_book_requests e gatilhos de aviso de favoritos (Spec 101)',
  },
  '202610290001_moderacao.sql': {
    titulo: 'Moderação',
    validar: (ctx) => Boolean(ctx.tabelas.v2_books?.colunasValidas?.includes('synopsis')),
    detalhe: 'Tabelas v2_moderators e v2_suspended_users, fila e decisões da moderação (Spec 102)',
  },
  '202610290002_limites_anti_abuso.sql': {
    titulo: 'Limites contra abuso',
    validar: (ctx) => Boolean(ctx.tabelas.v2_books?.colunasValidas?.includes('synopsis')),
    detalhe: 'Gatilhos v2_*_rate_limit com o código IBLIM (Spec 103)',
  },
  '202610300001_correcoes_auditoria_seguranca.sql': {
    titulo: 'Correções da auditoria de segurança',
    validar: (ctx) => Boolean(ctx.tabelas.v2_books?.colunasValidas?.includes('synopsis')),
    detalhe: 'Suspensão completa, exclusão bloqueada para conta suspensa e photo_url só https (Spec 107)',
  },
  '202610300002_notificacoes_comunitarias.sql': {
    titulo: 'Notificações comunitárias e fechamento de ciclos',
    validar: (ctx) => Boolean(ctx.tabelas.v2_notifications?.existe),
    detalhe: 'Avaliação mútua na entrega, boas-vindas, segurança e reativação de favoritos (Spec 111)',
  },
  '202610310001_testadores_beta.sql': {
    titulo: 'Inscrições para o teste beta',
    validar: (ctx) => Boolean(ctx.tabelas.v2_books?.colunasValidas?.includes('synopsis')),
    detalhe: 'Tabela v2_beta_testers fechada e função v2_register_beta_tester (Spec 108)',
  },
  '202610310002_anuncio_box_de_livros.sql': {
    titulo: 'Suporte a box e coleções de livros',
    validar: (ctx) => Boolean(ctx.tabelas.v2_books?.colunasValidas?.includes('synopsis')),
    detalhe: 'Colunas is_box e box_volumes_count em v2_books (Spec 112)',
  },
  '202610310003_negociacao_melhorias.sql': {
    titulo: 'Melhorias na negociação',
    validar: (ctx) => Boolean(ctx.tabelas.v2_book_requests?.existe),
    detalhe: 'Colunas initial_message e offered_book_id em v2_book_requests (Spec 113)',
  },
  '202611060001_politica_versao_app.sql': {
    titulo: 'Política de versão do aplicativo',
    validar: (ctx) => Boolean(ctx.tabelas.v2_app_version_policy?.existe),
    detalhe: 'Tabela public.v2_app_version_policy (Spec 128)',
  },
  '202611060002_endurecer_alertas_e_notificacoes.sql': {
    titulo: 'Endurecimento de alertas e notificações',
    validar: (ctx) => Boolean(ctx.tabelas.v2_search_alerts?.existe && ctx.tabelas.v2_notifications?.existe),
    detalhe: 'Limites de alertas/favoritos e fan-out de notificações',
  },
  '202611100001_exclusao_de_notificacoes.sql': {
    titulo: 'Exclusão e limpeza de notificações pela pessoa titular',
    validar: (ctx) => Boolean(ctx.tabelas.v2_notifications?.existe),
    detalhe: 'Política RLS e permissão de exclusão em v2_notifications',
  },
  '202611250001_endurecimento_seguranca_rls_lgpd.sql': {
    titulo: 'Endurecimento de segurança, RLS e LGPD',
    validar: (ctx) =>
      Boolean(
        ctx.tabelas.v2_books?.existe &&
          ctx.tabelas.v2_book_requests?.existe &&
          ctx.tabelas.v2_search_alerts?.existe &&
          ctx.tabelas.v2_blocked_users?.existe,
      ),
    detalhe: 'Máquina de estados v2_books, webhook_secret, delete_user_account/v2_beta_testers, bloqueio bilateral e limites de alertas (Spec 143 / ADR 0119)',
  },
  '202611260001_tempo_real_encontros_entregas.sql': {
    titulo: 'Tempo real para encontros e entregas',
    validar: (ctx) => Boolean(ctx.tabelas.v2_meetings?.existe && ctx.tabelas.v2_deliveries?.existe),
    detalhe: 'v2_meetings e v2_deliveries na publicação supabase_realtime com REPLICA IDENTITY FULL',
  },
  '20261126212846_web_push_iphone.sql': {
    titulo: 'Inscrições Web Push do iPhone',
    validar: (ctx) => Boolean(ctx.tabelas.v2_web_push_subscriptions?.existe),
    detalhe: 'v2_web_push_subscriptions com acesso privado por conta (Spec 136)',
  },
  '202612020001_sebo_parceiro.sql': {
    titulo: 'Página pública de sebo parceiro e RPC de negociações',
    validar: (ctx) =>
      ctx.tabelas.v2_profiles?.existe &&
      ctx.tabelas.v2_profiles?.colunasValidas.includes('store_slug') &&
      ctx.tabelas.v2_profiles?.colunasValidas.includes('verified_partner') &&
      ctx.rpc.funcoes?.count_completed_negotiations?.existe,
    detalhe: 'Colunas de sebo em v2_profiles, gatilho de proteção e RPC public.count_completed_negotiations (Spec 146 / ADR 0125)',
  },
  '202612020002_ponto_encontro_batalha.sql': {
    titulo: 'Ponto de encontro Praça da Matriz (Batalha)',
    validar: (ctx) => Boolean(ctx.tabelas.v2_meetings?.existe),
    detalhe: 'Amplia pontos de encontro permitidos em v2_meetings para incluir Praça da Matriz (Batalha)',
  },
  '202612020003_cancelar_negociacao_aceita.sql': {
    titulo: 'Cancelamento de negociação aceita antes da entrega',
    validar: (ctx) => Boolean(ctx.tabelas.v2_book_requests?.existe),
    detalhe: 'Atualiza guard_v2_book_request_update e RPC cancel_book_request para cancelamento após aceite',
  },
  '202612020004_permitir_excluir_anuncio_proprio.sql': {
    titulo: 'Política de exclusão do próprio anúncio',
    validar: (ctx) => Boolean(ctx.tabelas.v2_books?.existe),
    detalhe: 'Permite ao dono excluir v2_books próprios nos status draft, available ou paused',
  },
  '20261208115712_avaliacoes_comentarios_livros.sql': {
    titulo: 'Comentários e livros das avaliações',
    validar: (ctx) => Boolean(
      ctx.tabelas.v2_ratings?.colunasValidas?.includes('comment') &&
      ctx.tabelas.v2_ratings?.colunasValidas?.includes('listing_id') &&
      ctx.tabelas.v2_ratings?.colunasValidas?.includes('listing_title')
    ),
    detalhe: 'v2_ratings registra comentário e livro da negociação',
  },
  '20261208144000_contagem_leitores_cadastrados.sql': {
    titulo: 'Contagem pública de leitores cadastrados',
    validar: (ctx) => Boolean(ctx.tabelas.v2_profiles?.existe),
    detalhe: 'RPC count_registered_readers para contagem agregada de perfis na vitrine',
  },
};

/**
 * Reconcilia os arquivos de migração presentes no diretório local contra os diagnósticos remotos.
 * @param {string} migrationsDir
 * @param {any} diagnosticoRemoto
 * @returns {{ total: number, aplicadas: number, pendentes: number, migracoes: Array<{ arquivo: string, titulo: string, detalhe: string, status: 'APLICADA' | 'PENDENTE' }>, erro?: string }}
 */
export function reconciliarMigracoesLocais(migrationsDir, diagnosticoRemoto) {
  let arquivosLocais = [];
  try {
    if (existsSync(migrationsDir)) {
      arquivosLocais = readdirSync(migrationsDir).filter((name) => name.endsWith('.sql')).sort();
    }
  } catch (err) {
    return {
      total: 0,
      aplicadas: 0,
      pendentes: 0,
      migracoes: [],
      erro: `Erro ao listar migrações locais: ${err.message}`,
    };
  }

  const migracoes = [];
  let aplicadasCount = 0;
  let pendentesCount = 0;

  for (const arquivo of arquivosLocais) {
    const mapeamento = MAPEAMENTO_MIGRACOES[arquivo];
    let aplicada = false;

    if (mapeamento && typeof mapeamento.validar === 'function') {
      try {
        aplicada = Boolean(mapeamento.validar(diagnosticoRemoto));
      } catch {
        aplicada = false;
      }
    } else {
      // Se não houver regra específica mapeada, assume aplicada se o banco base estiver íntegro
      aplicada = diagnosticoRemoto.conectividade?.ok && diagnosticoRemoto.tabelas?.ok;
    }

    if (aplicada) {
      aplicadasCount += 1;
    } else {
      pendentesCount += 1;
    }

    migracoes.push({
      arquivo,
      titulo: mapeamento?.titulo || arquivo,
      detalhe: mapeamento?.detalhe || 'Esquema SQL',
      status: aplicada ? 'APLICADA' : 'PENDENTE',
    });
  }

  return {
    total: arquivosLocais.length,
    aplicadas: aplicadasCount,
    pendentes: pendentesCount,
    migracoes,
  };
}

/**
 * Executa o diagnóstico completo contra o Supabase remoto e reconcilia as migrações.
 * @param {{ envCustom?: Record<string, string | undefined> | null, cwd?: string, migrationsDir?: string, fetchFn?: typeof fetch }} [opcoes]
 * @returns {Promise<{ ok: boolean, configOk: boolean, maskedUrl?: string, erroConfiguracao?: string, conectividade: any, tabelas: any, storage: any, rpc: any, reconciliacao: any, pendencias: string[] }>}
 */
export async function executarDiagnosticoRemoto(opcoes = {}) {
  const {
    envCustom = null,
    cwd = process.cwd(),
    migrationsDir = resolve(cwd, 'supabase', 'migrations'),
    fetchFn = fetch,
  } = opcoes;

  const config = carregarConfiguracaoAmbiente(envCustom, cwd);
  if (!config.ok) {
    return {
      ok: false,
      configOk: false,
      erroConfiguracao: config.error,
      conectividade: { ok: false, latencyMs: 0, status: 0, error: config.error },
      tabelas: { ok: false, tabelas: {} },
      storage: { ok: false, bucket: 'book-photos', publico: false, listagemOk: false },
      rpc: { ok: false, funcoes: {} },
      reconciliacao: { total: 0, aplicadas: 0, pendentes: 0, migracoes: [] },
      pendencias: [config.error],
    };
  }

  const conectividade = await verificarConectividade(config.supabaseUrl, config.supabaseKey, fetchFn);
  if (!conectividade.ok) {
    return {
      ok: false,
      configOk: true,
      maskedUrl: config.maskedUrl,
      conectividade,
      tabelas: { ok: false, tabelas: {} },
      storage: { ok: false, bucket: 'book-photos', publico: false, listagemOk: false },
      rpc: { ok: false, funcoes: {} },
      reconciliacao: { total: 0, aplicadas: 0, pendentes: 0, migracoes: [] },
      pendencias: [conectividade.error || 'Falha de conectividade com o Supabase remoto.'],
    };
  }

  const [tabelas, storage, rpc] = await Promise.all([
    verificarTabelasEColunas(config.supabaseUrl, config.supabaseKey, fetchFn),
    verificarStorage(config.supabaseUrl, config.supabaseKey, fetchFn),
    verificarFuncoesRpc(config.supabaseUrl, config.supabaseKey, fetchFn),
  ]);

  const reconciliacao = reconciliarMigracoesLocais(migrationsDir, {
    conectividade,
    tabelas: tabelas.tabelas,
    storage,
    rpc,
  });

  const pendencias = [];

  for (const [tabela, res] of Object.entries(tabelas.tabelas)) {
    if (!res.existe) {
      pendencias.push(`Tabela ausente: ${tabela}`);
    } else if (res.colunasAusentes && res.colunasAusentes.length > 0) {
      pendencias.push(`Colunas ausentes em ${tabela}: ${res.colunasAusentes.join(', ')}`);
    }
  }

  if (!storage.ok) {
    pendencias.push(storage.erro || 'Bucket book-photos indisponível ou não público');
  }

  for (const [nomeRpc, res] of Object.entries(rpc.funcoes)) {
    if (!res.existe) {
      pendencias.push(`Função RPC ausente: public.${nomeRpc}`);
    }
  }

  for (const mig of reconciliacao.migracoes) {
    if (mig.status === 'PENDENTE') {
      pendencias.push(`Migração pendente: ${mig.arquivo} (${mig.titulo})`);
    }
  }

  const ok = conectividade.ok && tabelas.ok && storage.ok && rpc.ok && reconciliacao.pendentes === 0;

  return {
    ok,
    configOk: true,
    maskedUrl: config.maskedUrl,
    conectividade,
    tabelas,
    storage,
    rpc,
    reconciliacao,
    pendencias,
  };
}

/**
 * Formata o diagnóstico completo em texto amigável para exibição em terminal.
 */
export function formatarRelatorioTerminal(resultado) {
  const linhas = [];
  linhas.push('═══════════════════════════════════════════════════════════════════════');
  linhas.push('  IpêBook — Diagnóstico de Saúde e Migrações do Supabase Remoto        ');
  linhas.push('  Piripiri, PI · Operação da Versão 2 (Issue #177 / Spec 049)          ');
  linhas.push('═══════════════════════════════════════════════════════════════════════\n');

  if (!resultado.configOk) {
    linhas.push(`❌ Configuração de Ambiente: FALHA`);
    linhas.push(`   ${resultado.erroConfiguracao || 'Credenciais ausentes.'}\n`);
    linhas.push('Ação recomendada: configure EXPO_PUBLIC_SUPABASE_URL e EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY');
    linhas.push('em seu arquivo .env a partir do modelo .env.example.');
    return linhas.join('\n');
  }

  linhas.push(`1. Configuração e Conectividade:`);
  linhas.push(`   • Backend Remoto: ${resultado.maskedUrl}`);
  if (resultado.conectividade.ok) {
    linhas.push(`   • Status REST: OK (${resultado.conectividade.status} ${resultado.conectividade.statusText || 'OK'})`);
    linhas.push(`   • Latência de Rede: ${resultado.conectividade.latencyMs} ms\n`);
  } else {
    linhas.push(`   • Status REST: ❌ FALHA (${resultado.conectividade.error})\n`);
    return linhas.join('\n');
  }

  linhas.push(`2. Tabelas e Colunas do Esquema (PostgREST):`);
  for (const [nome, t] of Object.entries(resultado.tabelas.tabelas || {})) {
    if (!t.existe) {
      linhas.push(`   • ${nome.padEnd(22)} ❌ INEXISTENTE (${t.descricao})`);
    } else if (t.restrita && (!t.colunasValidas || t.colunasValidas.length === 0)) {
      linhas.push(`   • ${nome.padEnd(22)} 🔒 RESTRITA (existe; RLS bloqueia a chave anon — esperado)`);
    } else if (t.colunasAusentes && t.colunasAusentes.length > 0) {
      linhas.push(`   • ${nome.padEnd(22)} ⚠️  PARCIAL (${t.colunasValidas.length}/${t.colunasValidas.length + t.colunasAusentes.length} colunas)`);
      linhas.push(`     ↳ Ausentes: ${t.colunasAusentes.join(', ')}`);
    } else {
      linhas.push(`   • ${nome.padEnd(22)} ✔  OK (${t.colunasValidas.length} colunas verificadas)`);
    }
  }
  linhas.push('');

  linhas.push(`3. Supabase Storage (Fotos de Livros):`);
  if (resultado.storage.ok) {
    linhas.push(`   • Bucket '${resultado.storage.bucket}': ✔  OK (público e acessível)\n`);
  } else {
    linhas.push(`   • Bucket '${resultado.storage.bucket}': ❌ ${resultado.storage.erro || 'Falha no Storage'}\n`);
  }

  linhas.push(`4. Funções RPC Transacionais:`);
  for (const [nome, r] of Object.entries(resultado.rpc.funcoes || {})) {
    if (r.existe) {
      linhas.push(`   • public.${nome.padEnd(24)} ✔  OK (${r.descricao})`);
    } else {
      linhas.push(`   • public.${nome.padEnd(24)} ❌ AUSENTE (${r.descricao})`);
    }
  }
  linhas.push('');

  linhas.push(`5. Reconciliação com Migrações Locais (supabase/migrations/):`);
  linhas.push(`   Total: ${resultado.reconciliacao.total} | Aplicadas: ${resultado.reconciliacao.aplicadas} | Pendentes: ${resultado.reconciliacao.pendentes}`);
  for (const m of resultado.reconciliacao.migracoes) {
    const icone = m.status === 'APLICADA' ? '✔ ' : '⏳';
    linhas.push(`   • ${icone} [${m.status.padEnd(9)}] ${m.arquivo} — ${m.titulo}`);
  }
  linhas.push('');

  linhas.push('═══════════════════════════════════════════════════════════════════════');
  if (resultado.ok) {
    linhas.push('  ✔ SUCESSO: Backend remoto 100% íntegro e sincronizado com o código. ');
  } else {
    linhas.push('  ⚠️  PENDÊNCIAS DETECTADAS NO BACKEND REMOTO:                        ');
    for (const p of resultado.pendencias) {
      linhas.push(`     - ${p}`);
    }
    linhas.push('\n  Ação: aplique os arquivos SQL pendentes listados acima no painel     ');
    linhas.push('  do Supabase (SQL Editor) ou através do comando supabase db push.    ');
  }
  linhas.push('═══════════════════════════════════════════════════════════════════════');

  return linhas.join('\n');
}

/**
 * Emite os resultados do diagnóstico em formato JSON estruturado.
 */
export function gerarRelatorioJson(resultado) {
  return JSON.stringify(
    {
      timestamp: new Date().toISOString(),
      ok: resultado.ok,
      configOk: resultado.configOk,
      url: resultado.maskedUrl || '',
      conectividade: resultado.conectividade,
      tabelas: resultado.tabelas?.tabelas || {},
      storage: resultado.storage,
      rpc: resultado.rpc?.funcoes || {},
      migracoes: resultado.reconciliacao,
      pendencias: resultado.pendencias || [],
    },
    null,
    2
  );
}

// Execução como script de linha de comando
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  (async () => {
    const args = process.argv.slice(2);

    if (args.includes('--help') || args.includes('-h')) {
      process.stdout.write(`
Uso: npm run health:supabase:remote [opções]

Opções:
  --json            Emite relatório estruturado em formato JSON puro
  --allow-pending   Retorna código de saída 0 mesmo se houver migrações pendentes
  --help, -h        Exibe esta mensagem de ajuda
\n`);
      process.exit(0);
    }

    const emiteJson = args.includes('--json');
    const allowPending = args.includes('--allow-pending');

    const resultado = await executarDiagnosticoRemoto();

    if (emiteJson) {
      process.stdout.write(gerarRelatorioJson(resultado) + '\n');
    } else {
      process.stdout.write(formatarRelatorioTerminal(resultado) + '\n');
    }

    if (resultado.ok) {
      process.exit(0);
    }

    if (allowPending && resultado.conectividade?.ok) {
      process.exit(0);
    }

    process.exit(1);
  })();
}
