import type { SupabaseAppClient } from "@/infra/supabaseClient";
import type { IProfileDataSource, ProfileUpdate, StoredProfile } from "@/model/datasources/iProfileDataSource";
import type { ProfileAccountType } from "@/model/entities/publicProfile";
import { toDomainError } from "@/infra/supabaseErrors";

type ProfileRow = {
  id: string;
  name: string;
  created_at: string;
  photo_url: string | null;
  social_handle: string | null;
  account_type?: ProfileAccountType | null;
  verified_partner?: boolean | null;
  store_slug?: string | null;
  store_bio?: string | null;
  store_address?: string | null;
  store_hours?: string | null;
};

function mapProfile(row: ProfileRow): StoredProfile {
  return {
    userId: row.id,
    name: row.name,
    joinedAt: row.created_at,
    photoUrl: row.photo_url ?? undefined,
    socialHandle: row.social_handle ?? undefined,
    ...(row.account_type ? { accountType: row.account_type } : {}),
    ...(row.verified_partner !== undefined && row.verified_partner !== null
      ? { verifiedPartner: Boolean(row.verified_partner) }
      : {}),
    ...(row.store_slug ? { storeSlug: row.store_slug } : {}),
    ...(row.store_bio ? { storeBio: row.store_bio } : {}),
    ...(row.store_address ? { storeAddress: row.store_address } : {}),
    ...(row.store_hours ? { storeHours: row.store_hours } : {}),
  };
}

export const PROFILE_COLUMNS =
  "id,name,created_at,photo_url,social_handle,account_type,verified_partner,store_slug,store_bio,store_address,store_hours";

export class SupabaseProfileDataSource implements IProfileDataSource {
  constructor(private readonly client: SupabaseAppClient) {}

  async findById(userId: string): Promise<StoredProfile | null> {
    const { data, error } = await this.client.from("v2_profiles").select(PROFILE_COLUMNS).eq("id", userId).maybeSingle();
    if (error) throw toDomainError(error, "Não foi possível consultar o perfil.");
    return data ? mapProfile(data as ProfileRow) : null;
  }

  async findBySlug(slug: string): Promise<StoredProfile | null> {
    const cleanSlug = slug.trim().toLowerCase();
    if (!cleanSlug) return null;
    const { data, error } = await this.client
      .from("v2_profiles")
      .select(PROFILE_COLUMNS)
      .eq("store_slug", cleanSlug)
      .maybeSingle();
    if (error) throw toDomainError(error, "Não foi possível consultar o sebo.");
    return data ? mapProfile(data as ProfileRow) : null;
  }

  async listVerifiedSebos(): Promise<readonly StoredProfile[]> {
    const { data, error } = await this.client
      .from("v2_profiles")
      .select(PROFILE_COLUMNS)
      .eq("account_type", "sebo")
      .eq("verified_partner", true)
      .not("store_slug", "is", null)
      .order("name", { ascending: true });
    if (error) throw toDomainError(error, "Não foi possível carregar os sebos parceiros.");
    return ((data ?? []) as ProfileRow[])
      .map(mapProfile)
      .filter((profile) => Boolean(profile.storeSlug?.trim()));
  }

  async countCompletedNegotiations(userId: string): Promise<number> {
    if (typeof this.client.rpc !== "function") return 0;
    try {
      const { data, error } = await this.client.rpc("count_completed_negotiations", {
        target_user_id: userId,
      });
      if (error) return 0;
      const total = typeof data === "number" ? data : Number(data);
      return Number.isFinite(total) && total >= 0 ? total : 0;
    } catch {
      return 0;
    }
  }

  async countRegisteredReaders(): Promise<number> {
    if (typeof this.client.rpc !== "function") return 0;
    try {
      const { data, error } = await this.client.rpc("count_registered_readers");
      if (error) return 0;
      const total = typeof data === "number" ? data : Number(data);
      return Number.isFinite(total) && total >= 0 ? total : 0;
    } catch {
      return 0;
    }
  }

  async ensure(userId: string, defaultName: string): Promise<StoredProfile> {
    const existing = await this.findById(userId);
    if (existing) return existing;
    const { error } = await this.client.from("v2_profiles").upsert(
      { id: userId, name: defaultName },
      { onConflict: "id", ignoreDuplicates: true },
    );
    if (error) throw toDomainError(error, "Não foi possível criar o perfil público.");
    const created = await this.findById(userId);
    if (!created) throw toDomainError(null, "Não foi possível criar o perfil público.");
    return created;
  }

  async update(userId: string, patch: ProfileUpdate): Promise<StoredProfile> {
    const payload: Record<string, unknown> = {
      name: patch.name,
      photo_url: patch.photoUrl ?? null,
      social_handle: patch.socialHandle ?? null,
    };
    if ("storeBio" in patch) payload.store_bio = patch.storeBio ?? null;
    if ("storeAddress" in patch) payload.store_address = patch.storeAddress ?? null;
    if ("storeHours" in patch) payload.store_hours = patch.storeHours ?? null;

    const { error } = await this.client
      .from("v2_profiles")
      .update(payload)
      .eq("id", userId);
    if (error) throw toDomainError(error, "Não foi possível atualizar o perfil.");
    const updated = await this.findById(userId);
    if (!updated) throw toDomainError(null, "Não foi possível atualizar o perfil.");
    return updated;
  }
}
