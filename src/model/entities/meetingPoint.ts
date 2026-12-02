import {
  BATALHA_MEETING_POINT_ADDRESS,
  DEFAULT_BATALHA_CITY,
  resolveRegionalCityLabel,
} from "@/model/entities/location";

export type MeetingPoint = Readonly<{
  name: string;
  address: string;
  recommendedTime: string;
  latitude: number;
  longitude: number;
}>;

/**
 * Pontos públicos sugeridos para entregas em Piripiri. Fonte única para a negociação (`06.05`) e
 * para a Ajuda (`09.01`), que antes citavam locais diferentes (Spec 043, RN-13).
 */
/** Coordenadas do OpenStreetMap (Nominatim); o Museu de Piripiri corresponde ao Museu de Perypery, na Rua Leônidas Melo. */
export const PIRIPIRI_MEETING_POINTS: readonly MeetingPoint[] = [
  {
    name: "Campus IFPI Piripiri (Recepção ou Biblioteca)",
    address: "Rodovia PI-112, Km 01, Piripiri, PI",
    recommendedTime: "Dias úteis, das 8h às 17h",
    latitude: -4.2900535,
    longitude: -41.7935589,
  },
  {
    name: "Praça da Bandeira (Centro)",
    address: "Praça da Bandeira, Centro, Piripiri, PI",
    recommendedTime: "Diariamente, das 8h às 18h",
    latitude: -4.2741994,
    longitude: -41.7777509,
  },
  {
    name: "Museu de Piripiri",
    address: "Museu de Perypery, Rua Leônidas Melo, Centro, Piripiri, PI",
    recommendedTime: "Dias úteis, das 8h às 17h",
    latitude: -4.275272,
    longitude: -41.7771022,
  },
  {
    name: "Praça de Eventos",
    address: "Praça de Eventos, Centro, Piripiri, PI",
    recommendedTime: "Diariamente, das 8h às 18h",
    latitude: -4.2737597,
    longitude: -41.785176,
  },
];

/** Ponto público de retirada e entrega em Batalha, PI. */
export const BATALHA_MEETING_POINTS: readonly MeetingPoint[] = [
  {
    name: "Praça da Matriz (Batalha)",
    address: BATALHA_MEETING_POINT_ADDRESS,
    recommendedTime: "Diariamente, das 8h às 18h",
    latitude: -4.0258,
    longitude: -42.0752,
  },
];

/** Todos os pontos de encontro públicos aceitos na região atendida (Piripiri e Batalha, PI). */
export const ALL_MEETING_POINTS: readonly MeetingPoint[] = [
  ...PIRIPIRI_MEETING_POINTS,
  ...BATALHA_MEETING_POINTS,
];

/** Retorna os pontos de encontro compatíveis com a cidade do livro anunciado. */
export function getMeetingPointsForCity(cityOrLocation?: string | null): readonly MeetingPoint[] {
  return resolveRegionalCityLabel(cityOrLocation) === DEFAULT_BATALHA_CITY
    ? BATALHA_MEETING_POINTS
    : PIRIPIRI_MEETING_POINTS;
}

/** Localiza um ponto de encontro pelo nome oficial em qualquer cidade atendida. */
export function findMeetingPointByName(pointName?: string | null): MeetingPoint | undefined {
  if (!pointName) return undefined;
  return ALL_MEETING_POINTS.find((point) => point.name === pointName);
}
