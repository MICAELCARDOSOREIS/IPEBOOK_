import { useCallback, useEffect, useRef, useState } from "react";
import { DomainError } from "@/model/errors";
import type { PublicProfile } from "@/model/entities/publicProfile";
import type { IPublicProfileUseCases } from "@/usecase/iPublicProfileUseCases";
import { registerSessionMemoryCache } from "@/viewmodel/sessionCacheRegistry";

export type ProfileLookupTarget = string | { userId?: string; slug?: string };

export type PublicProfileState = {
  profile: PublicProfile | null;
  loading: boolean;
  error: string | null;
};

export type PublicProfileActions = {
  reload: () => Promise<void>;
};

const GENERIC_ERROR = "Não foi possível carregar o perfil. Tente novamente.";
const sessionPublicProfileCache = new Map<string, PublicProfile>();

registerSessionMemoryCache(() => {
  sessionPublicProfileCache.clear();
});

function resolveTarget(target: ProfileLookupTarget): {
  mode: "id" | "slug";
  value: string;
  cacheKey: string;
} {
  if (typeof target === "string") {
    return { mode: "id", value: target, cacheKey: target ? `id:${target}` : "" };
  }
  const cleanSlug = target.slug?.trim().toLowerCase() ?? "";
  if (cleanSlug) {
    return { mode: "slug", value: cleanSlug, cacheKey: `slug:${cleanSlug}` };
  }
  const cleanId = target.userId?.trim() ?? "";
  return { mode: "id", value: cleanId, cacheKey: cleanId ? `id:${cleanId}` : "" };
}

export function usePublicProfileViewModel(
  target: ProfileLookupTarget,
  useCases: IPublicProfileUseCases,
): [PublicProfileState, PublicProfileActions] {
  const isTest = process.env.NODE_ENV === "test";
  const resolved = resolveTarget(target);
  const initialProfile = !isTest && resolved.cacheKey ? (sessionPublicProfileCache.get(resolved.cacheKey) ?? null) : null;
  const [state, setState] = useState<PublicProfileState>({
    profile: initialProfile,
    loading: initialProfile === null,
    error: null,
  });
  const active = useRef(false);
  const request = useRef(0);

  const reload = useCallback(async () => {
    if (!active.current) return;
    const current = ++request.current;
    setState((previous) => ({ ...previous, loading: previous.profile === null, error: null }));
    try {
      const profile =
        resolved.mode === "slug"
          ? await (useCases.getPublicProfileBySlug
              ? useCases.getPublicProfileBySlug(resolved.value)
              : Promise.reject(new DomainError("Sebo não encontrado.")))
          : await useCases.getPublicProfile(resolved.value);
      if (!isTest && resolved.cacheKey) {
        sessionPublicProfileCache.set(resolved.cacheKey, profile);
        sessionPublicProfileCache.set(`id:${profile.userId}`, profile);
        if (profile.storeSlug) {
          sessionPublicProfileCache.set(`slug:${profile.storeSlug.toLowerCase()}`, profile);
        }
      }
      if (active.current && current === request.current) {
        setState({ profile, loading: false, error: null });
      }
    } catch (error) {
      if (active.current && current === request.current) {
        setState({
          profile: null,
          loading: false,
          error: error instanceof DomainError ? error.message : GENERIC_ERROR,
        });
      }
    }
  }, [useCases, resolved.mode, resolved.value, resolved.cacheKey, isTest]);

  useEffect(() => {
    active.current = true;
    void reload();
    return () => {
      active.current = false;
      request.current += 1;
    };
  }, [reload]);

  return [state, { reload }];
}
