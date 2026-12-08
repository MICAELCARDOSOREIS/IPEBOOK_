import type {
  IUserPreferencesDataSource,
  StoredUserPreferences,
  UserPreferencesUpdate,
} from "@/model/datasources/iUserPreferencesDataSource";
import type { NotificationType } from "@/model/entities/notification";
import { toDomainError } from "@/infra/supabaseErrors";
import type { SupabaseAppClient } from "@/infra/supabaseClient";

export type UserPreferencesRow = {
  user_id: string;
  phone: string | null;
  neighborhood: string | null;
  push_token?: string | null;
  muted_types?: string[] | null;
};

type PreferencesRow = UserPreferencesRow;

function mapPreferences(row: PreferencesRow): StoredUserPreferences {
  return {
    userId: row.user_id,
    phone: row.phone ?? undefined,
    neighborhood: row.neighborhood ?? undefined,
    ...(row.push_token !== undefined ? { pushToken: row.push_token } : {}),
    ...(row.muted_types !== undefined
      ? { mutedTypes: (row.muted_types ?? []) as NotificationType[] }
      : {}),
  };
}

const columns = "user_id,phone,neighborhood,push_token,muted_types";

export class SupabaseUserPreferencesDataSource implements IUserPreferencesDataSource {
  constructor(private readonly client: SupabaseAppClient) {}

  async findById(userId: string): Promise<StoredUserPreferences | null> {
    const { data, error } = await this.client
      .from("v2_user_preferences")
      .select(columns)
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw toDomainError(error, "Não foi possível consultar as preferências.");
    return data ? mapPreferences(data as PreferencesRow) : null;
  }

  async upsert(userId: string, patch: UserPreferencesUpdate): Promise<StoredUserPreferences> {
    const row: Record<string, unknown> = {
      user_id: userId,
      phone: patch.phone ?? null,
      neighborhood: patch.neighborhood ?? null,
    };
    if (patch.pushToken !== undefined) {
      row.push_token = patch.pushToken;
    }
    if (patch.mutedTypes !== undefined) {
      row.muted_types = [...patch.mutedTypes];
    }

    const { error } = await this.client.from("v2_user_preferences").upsert(
      row,
      { onConflict: "user_id" },
    );
    if (error) throw toDomainError(error, "Não foi possível salvar as preferências.");
    const updated = await this.findById(userId);
    if (!updated) throw toDomainError(null, "Não foi possível salvar as preferências.");
    return updated;
  }

  async upsertPreferences(userId: string, patch: UserPreferencesUpdate): Promise<StoredUserPreferences> {
    return this.upsert(userId, patch);
  }
}
