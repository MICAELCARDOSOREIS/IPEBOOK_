import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { resolveRegionalCityLabel } from "@/model/entities/location";
import type { SeboDirectoryEntry } from "@/model/entities/publicProfile";
import { DomainError } from "@/model/errors";
import type { IPublicProfileUseCases } from "@/usecase/iPublicProfileUseCases";

export type SeboDirectoryCityFilter = "all" | "Piripiri" | "Batalha";

export type SeboDirectoryState = {
  sebos: readonly SeboDirectoryEntry[];
  filteredSebos: readonly SeboDirectoryEntry[];
  query: string;
  cityFilter: SeboDirectoryCityFilter;
  loading: boolean;
  error: string | null;
};

export type SeboDirectoryActions = {
  reload: () => Promise<void>;
  setQuery: (value: string) => void;
  setCityFilter: (city: SeboDirectoryCityFilter) => void;
  clearFilters: () => void;
};

const GENERIC_ERROR = "Não foi possível carregar os sebos parceiros. Tente novamente.";

/** Filtra sebos verificados por cidade atendida e termo de busca (nome, endereço, descrição ou @). */
export function filterVerifiedSebos(
  sebos: readonly SeboDirectoryEntry[],
  query: string,
  cityFilter: SeboDirectoryCityFilter,
): SeboDirectoryEntry[] {
  const cleanQuery = query.trim().toLowerCase();

  return sebos.filter((sebo) => {
    const seboCity = resolveRegionalCityLabel(sebo.storeAddress || sebo.storeBio);
    if (cityFilter !== "all" && seboCity !== cityFilter) {
      return false;
    }

    if (!cleanQuery) return true;

    const haystack = [
      sebo.name,
      sebo.storeBio,
      sebo.storeAddress,
      sebo.storeSlug,
      sebo.socialHandle,
      seboCity,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    return haystack.includes(cleanQuery);
  });
}

/** Gerencia o diretório público de sebos parceiros verificados (`/sebos`, Spec 146). */
export function useSeboDirectoryViewModel(
  useCases: IPublicProfileUseCases,
): [SeboDirectoryState, SeboDirectoryActions] {
  const [sebos, setSebos] = useState<readonly SeboDirectoryEntry[]>([]);
  const [query, setQuery] = useState("");
  const [cityFilter, setCityFilter] = useState<SeboDirectoryCityFilter>("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const active = useRef(false);
  const loadedOnce = useRef(false);
  const request = useRef(0);

  const reload = useCallback(async () => {
    if (!active.current) return;
    const current = ++request.current;
    setLoading(!loadedOnce.current);
    setError(null);
    try {
      const list = useCases.listVerifiedSebos ? await useCases.listVerifiedSebos() : [];
      const normalized = Array.isArray(list) ? list : [];
      if (active.current && current === request.current) {
        loadedOnce.current = true;
        setSebos(normalized);
        setLoading(false);
        setError(null);
      }
    } catch (err) {
      if (active.current && current === request.current) {
        setLoading(false);
        setError(err instanceof DomainError ? err.message : GENERIC_ERROR);
      }
    }
  }, [useCases]);

  useEffect(() => {
    active.current = true;
    void reload();
    return () => {
      active.current = false;
      request.current += 1;
    };
  }, [reload]);

  const filteredSebos = useMemo(
    () => filterVerifiedSebos(sebos, query, cityFilter),
    [sebos, query, cityFilter],
  );

  const clearFilters = useCallback(() => {
    setQuery("");
    setCityFilter("all");
  }, []);

  return [
    { sebos, filteredSebos, query, cityFilter, loading, error },
    { reload, setQuery, setCityFilter, clearFilters },
  ];
}

let sessionVerifiedSeboIdsCache: ReadonlySet<string> | null = null;

/** Retorna os IDs dos sebos parceiros verificados para destacar seus livros no catálogo. */
export function useVerifiedSeboIds(useCases: IPublicProfileUseCases): ReadonlySet<string> {
  const isTest = process.env.NODE_ENV === "test";
  const [ids, setIds] = useState<ReadonlySet<string>>(
    () => (!isTest && sessionVerifiedSeboIdsCache ? sessionVerifiedSeboIdsCache : new Set()),
  );

  useEffect(() => {
    let cancelled = false;
    if (!useCases.listVerifiedSebos) return undefined;
    if (!isTest && sessionVerifiedSeboIdsCache) return undefined;

    void useCases
      .listVerifiedSebos()
      .then((list) => {
        if (cancelled) return;
        const nextIds = new Set(list.map((sebo) => sebo.userId));
        if (!isTest) sessionVerifiedSeboIdsCache = nextIds;
        setIds(nextIds);
      })
      .catch(() => {
        // Silencioso: se falhar, os cards apenas seguem sem o selo extra de sebo.
      });

    return () => {
      cancelled = true;
    };
  }, [useCases, isTest]);

  return ids;
}
