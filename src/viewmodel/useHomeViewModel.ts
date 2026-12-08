import { useCallback, useEffect, useRef, useState } from "react";
import type { Book } from "@/model/entities/book";
import { DomainError } from "@/model/errors";
import type { IBookUseCases } from "@/usecase/iBookUseCases";
import type { IPublicProfileUseCases } from "@/usecase/iPublicProfileUseCases";
import { registerBooksMemoryCache, subscribeBooksCatalogMutated } from "@/viewmodel/sessionCacheRegistry";
import { useAppForegroundRefresh } from "@/viewmodel/useRealtimeSync";

export type HomeState = {
  books: readonly Book[];
  registeredReadersCount?: number | null;
  cachedAt?: number | null;
  loading: boolean;
  error: string | null;
};

export type HomeActions = {
  reload: () => Promise<void>;
};

let sessionBooksCache: readonly Book[] | null = null;
let sessionReadersCountCache: number | null = null;
let lastSessionBooksLoadAt = 0;
const CATALOG_CACHE_TTL_MS = 60_000; // 1 minuto de frescor para navegação instantânea entre abas

registerBooksMemoryCache(() => {
  sessionBooksCache = null;
  sessionReadersCountCache = null;
  lastSessionBooksLoadAt = 0;
});

export function getCachedCatalogBookById(bookId: string): Book | null {
  if (process.env.NODE_ENV === "test" || !sessionBooksCache) return null;
  return sessionBooksCache.find((b) => b.id === bookId) ?? null;
}

export function useHomeViewModel(
  books: IBookUseCases,
  profiles?: Pick<IPublicProfileUseCases, "countRegisteredReaders">,
): [HomeState, HomeActions] {
  const isTest = process.env.NODE_ENV === "test";
  const initialBooks = !isTest && sessionBooksCache ? sessionBooksCache : [];
  const initialReaders = !isTest ? sessionReadersCountCache : null;
  const [state, setState] = useState<HomeState>({
    books: initialBooks,
    registeredReadersCount: initialReaders,
    cachedAt: null,
    loading: initialBooks.length === 0,
    error: null,
  });
  const active = useRef(false);
  const request = useRef(0);

  const reload = useCallback(async () => {
    if (!active.current) return;
    const current = ++request.current;
    setState((previous) => ({ ...previous, loading: previous.books.length === 0, error: null }));
    try {
      const [{ data, cachedAt }, readersCount] = await Promise.all([
        books.readCatalog?.() ?? books.listBooks().then((result) => ({ data: result, cachedAt: null })),
        profiles?.countRegisteredReaders ? profiles.countRegisteredReaders().catch(() => null) : Promise.resolve(null),
      ]);
      if (!isTest && cachedAt === null) {
        sessionBooksCache = data;
        if (typeof readersCount === "number" && readersCount > 0) sessionReadersCountCache = readersCount;
        lastSessionBooksLoadAt = Date.now();
      }
      if (active.current && current === request.current) {
        setState({
          books: data,
          registeredReadersCount: readersCount ?? sessionReadersCountCache,
          cachedAt,
          loading: false,
          error: null,
        });
      }
    } catch (error) {
      if (active.current && current === request.current) {
        setState((previous) => ({
          ...previous,
          loading: false,
          error:
            error instanceof DomainError
              ? error.message
              : "Não foi possível carregar os livros. Tente novamente.",
        }));
      }
    }
  }, [books, profiles, isTest]);

  useEffect(() => {
    active.current = true;
    const now = Date.now();
    // Se o catálogo já está em cache e foi carregado há menos de 1 minuto, não refaz requisição na montagem
    if (!isTest && sessionBooksCache && sessionBooksCache.length > 0 && now - lastSessionBooksLoadAt < CATALOG_CACHE_TTL_MS) {
      return () => {
        active.current = false;
        request.current += 1;
      };
    }
    void reload();
    return () => {
      active.current = false;
      request.current += 1;
    };
  }, [reload, isTest]);

  useEffect(() => {
    return subscribeBooksCatalogMutated(() => {
      void reload();
    });
  }, [reload]);

  useAppForegroundRefresh(() => {
    void reload();
  });

  return [state, { reload }];
}
