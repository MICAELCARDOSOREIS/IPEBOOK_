import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Book } from "@/model/entities/book";
import { DomainError } from "@/model/errors";
import type { IBookUseCases } from "@/usecase/iBookUseCases";
import { registerBooksMemoryCache, subscribeBooksCatalogMutated } from "@/viewmodel/sessionCacheRegistry";
import { useAppForegroundRefresh } from "@/viewmodel/useRealtimeSync";

export type OwnerListingFilter = "all" | "sale" | "trade" | "donation" | "box";

export type OwnerListingsState = {
  books: readonly Book[];
  filteredBooks: readonly Book[];
  query: string;
  filter: OwnerListingFilter;
  cachedAt?: number | null;
  loading: boolean;
  error: string | null;
};

export type OwnerListingsActions = {
  setQuery: (query: string) => void;
  setFilter: (filter: OwnerListingFilter) => void;
  clearFilters: () => void;
  reload: () => Promise<void>;
};

const GENERIC_ERROR = "Não foi possível carregar os anúncios deste perfil. Tente novamente.";
const OWNER_CACHE_TTL_MS = 60_000;
const sessionOwnerListingsCache = new Map<string, { books: readonly Book[]; loadedAt: number }>();

registerBooksMemoryCache(() => {
  sessionOwnerListingsCache.clear();
});

function normalizeSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

function isPublicListing(book: Book): boolean {
  return book.status !== "draft" && book.status !== "paused" && book.status !== "delivered";
}

export function filterOwnerListings(
  books: readonly Book[],
  query: string,
  filter: OwnerListingFilter,
): readonly Book[] {
  const normalizedQuery = normalizeSearchText(query);
  return books.filter((book) => {
    if (filter === "box" && !book.isBox) return false;
    if (filter !== "all" && filter !== "box" && book.modality !== filter) return false;
    if (!normalizedQuery) return true;
    const titleMatch = normalizeSearchText(book.title).includes(normalizedQuery);
    const authorMatch = normalizeSearchText(book.author).includes(normalizedQuery);
    return titleMatch || authorMatch;
  });
}

/** Carrega os anúncios públicos de um anunciante ou sebo diretamente por `ownerId` (Spec 146). */
export function useOwnerListingsViewModel(
  ownerId: string,
  bookUseCases: IBookUseCases,
): [OwnerListingsState, OwnerListingsActions] {
  const isTest = process.env.NODE_ENV === "test";
  const cleanOwnerId = ownerId.trim();
  const cached = !isTest && cleanOwnerId ? sessionOwnerListingsCache.get(cleanOwnerId) : undefined;
  const initialBooks = cached?.books ?? [];

  const [books, setBooks] = useState<readonly Book[]>(initialBooks);
  const [cachedAt, setCachedAt] = useState<number | null>(null);
  const [loading, setLoading] = useState<boolean>(Boolean(cleanOwnerId) && initialBooks.length === 0);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<OwnerListingFilter>("all");

  const active = useRef(false);
  const request = useRef(0);
  const hasBooksRef = useRef(initialBooks.length > 0);
  hasBooksRef.current = books.length > 0;

  const reload = useCallback(async () => {
    if (!active.current || !cleanOwnerId) {
      if (active.current && !cleanOwnerId) {
        setBooks([]);
        setLoading(false);
        setError(null);
      }
      return;
    }
    const current = ++request.current;
    setLoading((prev) => prev || !hasBooksRef.current);
    setError(null);

    try {
      const readResult = bookUseCases.readPublicOwnerListings
        ? await bookUseCases.readPublicOwnerListings(cleanOwnerId)
        : bookUseCases.listPublicByOwner
          ? { data: await bookUseCases.listPublicByOwner(cleanOwnerId), cachedAt: null }
          : {
              data: (await bookUseCases.listBooks()).filter(
                (book) => book.ownerId === cleanOwnerId && isPublicListing(book),
              ),
              cachedAt: null,
            };

      const publicBooks = readResult.data.filter((book) => book.ownerId === cleanOwnerId && isPublicListing(book));
      if (!isTest && readResult.cachedAt === null) {
        sessionOwnerListingsCache.set(cleanOwnerId, { books: publicBooks, loadedAt: Date.now() });
      }
      if (active.current && current === request.current) {
        setBooks(publicBooks);
        setCachedAt(readResult.cachedAt);
        setLoading(false);
        setError(null);
      }
    } catch (err) {
      if (active.current && current === request.current) {
        setLoading(false);
        setError(err instanceof DomainError ? err.message : GENERIC_ERROR);
      }
    }
  }, [bookUseCases, cleanOwnerId, isTest]);

  useEffect(() => {
    active.current = true;
    const entry = !isTest && cleanOwnerId ? sessionOwnerListingsCache.get(cleanOwnerId) : undefined;
    if (entry && entry.books.length > 0 && Date.now() - entry.loadedAt < OWNER_CACHE_TTL_MS) {
      setBooks(entry.books);
      setLoading(false);
    } else {
      void reload();
    }
    const unsubscribe = subscribeBooksCatalogMutated(() => {
      if (cleanOwnerId) sessionOwnerListingsCache.delete(cleanOwnerId);
      void reload();
    });
    return () => {
      active.current = false;
      request.current += 1;
      unsubscribe();
    };
  }, [cleanOwnerId, isTest, reload]);

  useAppForegroundRefresh(() => {
    void reload();
  }, Boolean(cleanOwnerId));

  const clearFilters = useCallback(() => {
    setQuery("");
    setFilter("all");
  }, []);

  const filteredBooks = useMemo(() => filterOwnerListings(books, query, filter), [books, query, filter]);

  return [
    { books, filteredBooks, query, filter, cachedAt, loading, error },
    { setQuery, setFilter, clearFilters, reload },
  ];
}
