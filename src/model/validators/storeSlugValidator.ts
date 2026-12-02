import type { PublicProfile } from "@/model/entities/publicProfile";

/**
 * Regra canônica de endereço amigável (/sebo/<slug>) e campos comerciais de sebo parceiro (Spec 146).
 * Espelha as restrições CHECK em `supabase/migrations/202612020001_sebo_parceiro.sql`.
 */
const STORE_SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{2,38}[a-z0-9]$/;

export const RESERVED_STORE_SLUGS = new Set([
  "admin",
  "api",
  "auth",
  "perfil",
  "sebo",
  "livro",
  "pesquisa",
  "entrar",
  "criar-conta",
  "beta",
  "sobre",
  "ajuda",
  "termos",
]);

export const MAX_STORE_BIO_LENGTH = 280;
export const MAX_STORE_ADDRESS_LENGTH = 140;
export const MAX_STORE_HOURS_LENGTH = 100;

/** Normaliza e valida o slug de um sebo parceiro; devolve `null` quando inválido ou reservado. */
export function normalizeStoreSlug(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const normalized = raw.trim().toLowerCase().replace(/^@+/, "");
  if (!STORE_SLUG_PATTERN.test(normalized)) return null;
  if (RESERVED_STORE_SLUGS.has(normalized)) return null;
  return normalized;
}

/** Indica se o perfil pertence a um sebo parceiro verificado pela equipe do IpêBook. */
export function isVerifiedSeboProfile(
  profile: Pick<PublicProfile, "accountType" | "verifiedPartner"> | null | undefined,
): boolean {
  return profile?.accountType === "sebo" && profile?.verifiedPartner === true;
}
