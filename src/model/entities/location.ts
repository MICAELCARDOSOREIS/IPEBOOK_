export const DEFAULT_BETA_CITY = "Piripiri" as const;
export const DEFAULT_BATALHA_CITY = "Batalha" as const;
export const DEFAULT_BETA_STATE = "PI" as const;
export const REGIONAL_BETA_CITIES = [DEFAULT_BETA_CITY, DEFAULT_BATALHA_CITY] as const;

export type RegionalBetaCity = (typeof REGIONAL_BETA_CITIES)[number];

export const BATALHA_MEETING_POINT_NAME = "Praça da Matriz" as const;
export const BATALHA_MEETING_POINT_ADDRESS =
  "Praça Matriz, Praça da Matriz, 277, Batalha - PI, 64190-000" as const;

export const ALL_PIRIPIRI_LOCATIONS_LABEL = "Piripiri (Todos os locais)" as const;
export const DEFAULT_PIRIPIRI_LOCATION = "Piripiri" as const;

/**
 * Principais pontos públicos recomendados para troca e entrega em Piripiri, PI.
 * Substitui os bairros residenciais fragmentados, unificando os livros na cidade de Piripiri
 * e em seus pontos públicos de referência comunitária.
 */
export const PIRIPIRI_MEETING_POINT_NAMES = [
  "Campus IFPI Piripiri",
  "Praça da Bandeira",
  "Museu de Piripiri",
  "Praça de Eventos",
] as const;

export type PiripiriMeetingPointName = (typeof PIRIPIRI_MEETING_POINT_NAMES)[number];

/** Opções de ponto de retirada na região atendida (Piripiri e Batalha, PI). */
export const LISTING_PICKUP_LOCATION_NAMES = [
  ...PIRIPIRI_MEETING_POINT_NAMES,
  BATALHA_MEETING_POINT_NAME,
] as const;

export const PIRIPIRI_NEIGHBORHOODS = [
  "Centro",
  "Paciência",
  "Petecas",
  "Crioli",
  "Prado",
  "Matadouro",
  "Vista Alegre",
  "Fonte dos Matos",
  "Floresta",
  "Recreio",
  "São João",
  "Germano",
  "Caixa D'Água",
  "Estação",
  "Santa Maria",
  "Itacolomi",
  "Morada dos Frades",
] as const;

export type PiripiriNeighborhood = (typeof PIRIPIRI_NEIGHBORHOODS)[number] | PiripiriMeetingPointName | "Piripiri";

/**
 * Formata o local do exemplar para exibição no aplicativo.
 * Todos os livros pertencem a Piripiri. Quando o exemplar tiver um ponto de encontro
 * público associado, exibe o nome do ponto de encontro. Nos demais casos, exibe "Piripiri".
 */
export function formatBookLocation(rawLocation?: string | null, city?: string | null): string {
  const lowerCity = (city ?? "").trim().toLowerCase();
  const isBatalhaCity = lowerCity.includes("batalha");
  const trimmed = (rawLocation ?? "").trim();
  if (!trimmed) {
    return isBatalhaCity ? DEFAULT_BATALHA_CITY : DEFAULT_PIRIPIRI_LOCATION;
  }

  // Reconhece pontos de encontro (mesmo com pequenas variações de texto)
  const lower = trimmed.toLowerCase();
  if (lower.includes("ifpi")) return "Campus IFPI Piripiri";
  if (lower.includes("bandeira")) return "Praça da Bandeira";
  if (lower.includes("museu") || lower.includes("perypery")) return "Museu de Piripiri";
  if (lower.includes("eventos")) return "Praça de Eventos";
  if (lower.includes("matriz")) return BATALHA_MEETING_POINT_NAME;
  if (lower.includes("batalha") || isBatalhaCity) return DEFAULT_BATALHA_CITY;
  if (lower.includes("todos") || lower === "all") return DEFAULT_PIRIPIRI_LOCATION;

  // Se o valor for exatamente um dos pontos de encontro cadastrados
  if ((PIRIPIRI_MEETING_POINT_NAMES as readonly string[]).includes(trimmed)) {
    return trimmed;
  }

  // Para bairros residenciais legados (Centro, Paciência, etc.), o livro é de Piripiri!
  return DEFAULT_PIRIPIRI_LOCATION;
}

export function formatListingPreviewLocation(neighborhood?: string | null): string {
  const trimmed = (neighborhood ?? "").trim();
  if (!trimmed) return "Piripiri (retirada local)";
  if (trimmed === BATALHA_MEETING_POINT_NAME) return `${BATALHA_MEETING_POINT_NAME}, Batalha - PI`;
  if (trimmed === DEFAULT_BATALHA_CITY) return "Batalha, PI";
  return `${trimmed}, Piripiri`;
}

/** Resolve o município atendido a partir de texto livre (endereço ou retirada), com padrão Piripiri. */
export function resolveRegionalCityLabel(rawText?: string | null): RegionalBetaCity {
  const clean = rawText?.trim();
  if (!clean) return DEFAULT_BETA_CITY;
  const lower = clean.toLowerCase();
  if (lower.includes("batalha") || lower.includes("matriz")) return DEFAULT_BATALHA_CITY;
  return DEFAULT_BETA_CITY;
}

/** Resolve a cidade da negociação/livro considerando múltiplas pistas (cidade, ponto de retirada, endereço do sebo). */
export function resolveBookRegionalCity(
  ...candidates: Array<string | null | undefined>
): RegionalBetaCity {
  for (const candidate of candidates) {
    if (resolveRegionalCityLabel(candidate) === DEFAULT_BATALHA_CITY) {
      return DEFAULT_BATALHA_CITY;
    }
  }
  return DEFAULT_BETA_CITY;
}

/** Formata "Cidade, PI" para exibição em perfis, vitrines e anúncios. */
export function formatRegionalCityState(rawText?: string | null): string {
  return `${resolveRegionalCityLabel(rawText)}, ${DEFAULT_BETA_STATE}`;
}

/** Formata a localização exibida no cartão de perfil considerando cidade regional (Piripiri/Batalha) e bairro/ponto. */
export function formatProfileLocation(neighborhood?: string | null, storeAddress?: string | null): string {
  if (storeAddress?.trim()) {
    return formatRegionalCityState(storeAddress);
  }
  const cleanNeighborhood = neighborhood?.trim();
  if (!cleanNeighborhood) return `${DEFAULT_BETA_CITY}, ${DEFAULT_BETA_STATE}`;
  if (cleanNeighborhood.toLowerCase().includes("batalha")) {
    return `${DEFAULT_BATALHA_CITY}, ${DEFAULT_BETA_STATE}`;
  }
  if (cleanNeighborhood.toLowerCase() === DEFAULT_BETA_CITY.toLowerCase()) {
    return `${DEFAULT_BETA_CITY}, ${DEFAULT_BETA_STATE}`;
  }
  return `${cleanNeighborhood}, ${DEFAULT_BETA_CITY}`;
}

export function isValidBetaLocation(city?: string | null, state?: string | null): boolean {
  if (!city && !state) return true; // Quando omitido, assume o padrão da beta
  const normalizedCity = city?.trim().toLowerCase();
  const validCity =
    !normalizedCity ||
    REGIONAL_BETA_CITIES.some((allowedCity) => allowedCity.toLowerCase() === normalizedCity);
  const validState = !state || state.trim().toUpperCase() === DEFAULT_BETA_STATE;
  return validCity && validState;
}
