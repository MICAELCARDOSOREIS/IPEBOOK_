import {
  buildSeboOpenGraph,
  injectOpenGraphIntoHtml,
} from "../../src/model/formatters/openGraphFormatter";
import { normalizeStoreSlug } from "../../src/model/validators/storeSlugValidator";

interface Env {
  EXPO_PUBLIC_SUPABASE_URL?: string;
  EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?: string;
  EXPO_PUBLIC_SUPABASE_KEY?: string;
}

interface EventContext<Env, P extends string, Data> {
  request: Request;
  functionPath: string;
  waitUntil: (promise: Promise<unknown>) => void;
  next: (input?: Request | string, init?: RequestInit) => Promise<Response>;
  env: Env;
  params: Record<P, string | string[]>;
  data: Data;
}

export const OPEN_GRAPH_SEBO_COLUMNS = [
  "id",
  "name",
  "photo_url",
  "social_handle",
  "store_slug",
  "store_bio",
  "store_address",
] as const;

type PagesFunction<TEnv = Env> = (
  context: EventContext<TEnv, "slug", unknown>,
) => Response | Promise<Response>;

/**
 * Cloudflare Pages Function para gerar cards Open Graph dinâmicos
 * quando links de sebos parceiros (https://ipebook.app/sebo/{slug}) forem compartilhados no WhatsApp.
 */
export const onRequest: PagesFunction = async (context) => {
  const { params, env, next } = context;
  const rawSlug = params.slug;
  const candidateSlug = typeof rawSlug === "string" ? rawSlug : Array.isArray(rawSlug) ? rawSlug[0] : "";
  const cleanSlug = normalizeStoreSlug(candidateSlug);

  const response = await next();
  if (!response.ok || !cleanSlug) {
    return response;
  }

  const contentType = response.headers.get("content-type") || "";
  if (!contentType.includes("text/html")) {
    return response;
  }

  try {
    const supabaseUrl = env.EXPO_PUBLIC_SUPABASE_URL ?? "";
    const supabaseKey = env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? env.EXPO_PUBLIC_SUPABASE_KEY ?? "";

    if (!supabaseUrl.startsWith("https://") || !supabaseKey) {
      return response;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 1800);

    const apiUrl =
      `${supabaseUrl}/rest/v1/v2_profiles` +
      `?store_slug=eq.${encodeURIComponent(cleanSlug)}` +
      `&account_type=eq.sebo&verified_partner=eq.true` +
      `&select=${OPEN_GRAPH_SEBO_COLUMNS.join(",")}`;

    let res: Response;
    try {
      res = await fetch(apiUrl, {
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
          Accept: "application/json",
        },
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeout);
    }

    if (!res.ok) {
      return response;
    }

    const profiles = (await res.json()) as Array<{
      id: string;
      name: string;
      photo_url?: string | null;
      social_handle?: string | null;
      store_slug?: string | null;
      store_bio?: string | null;
      store_address?: string | null;
    }>;

    if (!Array.isArray(profiles) || profiles.length === 0) {
      return response;
    }

    const sebo = profiles[0];
    const ogMeta = buildSeboOpenGraph({
      slug: sebo.store_slug ?? cleanSlug,
      userId: sebo.id,
      name: sebo.name,
      storeBio: sebo.store_bio,
      storeAddress: sebo.store_address,
      photoUrl: sebo.photo_url,
      socialHandle: sebo.social_handle,
    });

    const originalHtml = await response.text();
    const enrichedHtml = injectOpenGraphIntoHtml(originalHtml, ogMeta);

    const newHeaders = new Headers(response.headers);
    newHeaders.set("Content-Type", "text/html; charset=utf-8");

    return new Response(enrichedHtml, {
      status: response.status,
      statusText: response.statusText,
      headers: newHeaders,
    });
  } catch {
    return response;
  }
};
