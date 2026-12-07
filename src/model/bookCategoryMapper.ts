import type { BookCategory } from "@/model/entities/book";

type CategoryRule = Readonly<{
  category: BookCategory;
  keywords: readonly string[];
}>;

/** Normaliza texto de assunto/categoria (NFD sem acentos, minúsculas, apenas letras/números separados por espaço). */
function normalizeSubject(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Ordem de especificidade para classificar assuntos das APIs de ISBN nas 6 macro-categorias canônicas:
 * Infantil & Quadrinhos vem antes de Literatura para que "Juvenile Fiction" não caia em Literatura.
 */
const CATEGORY_RULES: readonly CategoryRule[] = [
  {
    category: "Infantil & Quadrinhos",
    keywords: [
      "juvenile",
      "children",
      "comics",
      "graphic novel",
      "manga",
      "young adult",
      "picture book",
      "infantil",
      "infantojuvenil",
      "juvenil",
      "quadrinho",
      "hq",
      "gibi",
      "tirinha",
      "fabula",
      "conto infantil",
    ],
  },
  {
    category: "Didáticos & Concursos",
    keywords: [
      "study aids",
      "test prep",
      "textbook",
      "school",
      "exam",
      "foreign language study",
      "didatico",
      "paradidatico",
      "concurso",
      "enem",
      "vestibular",
      "ensino fundamental",
      "ensino medio",
      "escolar",
      "apostila",
      "oab",
      "gramatica",
      "redacao",
      "alfabetizacao",
    ],
  },
  {
    category: "Desenvolvimento & Espiritualidade",
    keywords: [
      "self-help",
      "self help",
      "personal growth",
      "religion",
      "spirituality",
      "bibles",
      "body, mind",
      "body mind",
      "mind, & spirit",
      "christian",
      "motivational",
      "autoajuda",
      "desenvolvimento pessoal",
      "espiritualidade",
      "religiao",
      "biblia",
      "evangelico",
      "catolico",
      "espirita",
      "espiritismo",
      "teologia",
      "motivacao",
      "lideranca",
      "produtividade",
      "habitos",
      "financas pessoais",
      "coaching",
      "mindfulness",
      "meditacao",
    ],
  },
  {
    category: "Universitário & Técnico",
    keywords: [
      "computers",
      "technology",
      "engineering",
      "science",
      "mathematics",
      "medical",
      "medicine",
      "law",
      "business",
      "economics",
      "political science",
      "social science",
      "architecture",
      "education",
      "academic",
      "reference",
      "history",
      "philosophy",
      "psychology",
      "health & fitness",
      "universitario",
      "tecnico",
      "computacao",
      "programacao",
      "informatica",
      "tecnologia",
      "engenharia",
      "ciencia",
      "matematica",
      "fisica",
      "quimica",
      "biologia",
      "medicina",
      "enfermagem",
      "saude",
      "direito",
      "juridico",
      "administracao",
      "economia",
      "contabilidade",
      "gestao",
      "marketing",
      "arquitetura",
      "pedagogia",
      "educacao",
      "psicologia",
      "sociologia",
      "filosofia",
      "historia",
      "geografia",
      "academico",
      "cientifico",
    ],
  },
  {
    category: "Literatura & Romance",
    keywords: [
      "fiction",
      "literature",
      "literary",
      "poetry",
      "drama",
      "novel",
      "romance",
      "fantasy",
      "mystery",
      "thriller",
      "horror",
      "short stories",
      "classics",
      "biography",
      "autobiography",
      "memoir",
      "ficcao",
      "literatura",
      "poesia",
      "poema",
      "conto",
      "cronica",
      "novela",
      "teatro",
      "fantasia",
      "suspense",
      "terror",
      "policial",
      "classico",
      "biografia",
      "memorias",
      "ensaio",
    ],
  },
];

function matchesKeyword(normalizedSubject: string, rawKeyword: string): boolean {
  const kw = normalizeSubject(rawKeyword);
  if (!kw) return false;
  if (kw.length <= 4) {
    return new RegExp(`(?:^|\\s)${kw}s?(?:$|\\s)`).test(normalizedSubject);
  }
  return normalizedSubject.includes(kw);
}

/**
 * Converte categorias/assuntos vindos de bases externas (Google Books, BrasilAPI, Open Library)
 * para uma das categorias canônicas do IpêBook, ou `undefined` quando não houver correspondência.
 */
export function mapSubjectsToBookCategory(rawSubjects: readonly unknown[] | undefined): BookCategory | undefined {
  if (!Array.isArray(rawSubjects) || rawSubjects.length === 0) return undefined;

  const normalized = rawSubjects
    .filter((entry): entry is string => typeof entry === "string")
    .map(normalizeSubject)
    .filter(Boolean);

  if (normalized.length === 0) return undefined;

  for (const rule of CATEGORY_RULES) {
    if (normalized.some((subject) => rule.keywords.some((kw) => matchesKeyword(subject, kw)))) {
      return rule.category;
    }
  }

  return undefined;
}
