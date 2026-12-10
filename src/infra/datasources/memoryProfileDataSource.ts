import type { IProfileDataSource, ProfileUpdate, StoredProfile } from "@/model/datasources/iProfileDataSource";
import { DataSourceError } from "@/model/errors";

export class MemoryProfileDataSource implements IProfileDataSource {
  private readonly profiles = new Map<string, StoredProfile>();

  constructor(initialProfiles: readonly StoredProfile[] = []) {
    for (const profile of initialProfiles) {
      this.profiles.set(profile.userId, { ...profile });
    }
  }

  seed(profile: StoredProfile): void {
    this.profiles.set(profile.userId, { ...profile });
  }

  async findById(userId: string): Promise<StoredProfile | null> {
    const found = this.profiles.get(userId);
    return found ? { ...found } : null;
  }

  async findBySlug(slug: string): Promise<StoredProfile | null> {
    const target = slug.trim().toLowerCase();
    if (!target) return null;
    for (const profile of this.profiles.values()) {
      if (profile.storeSlug?.toLowerCase() === target) {
        return { ...profile };
      }
    }
    return null;
  }

  async listVerifiedSebos(): Promise<readonly StoredProfile[]> {
    return [...this.profiles.values()]
      .filter(
        (profile) =>
          profile.accountType === "sebo" &&
          profile.verifiedPartner === true &&
          Boolean(profile.storeSlug?.trim()),
      )
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"))
      .map((profile) => ({ ...profile }));
  }

  async countRegisteredReaders(): Promise<number> {
    return this.profiles.size;
  }

  async ensure(userId: string, defaultName: string): Promise<StoredProfile> {
    const existing = this.profiles.get(userId);
    if (existing) return { ...existing };
    const created: StoredProfile = { userId, name: defaultName, joinedAt: new Date().toISOString() };
    this.profiles.set(userId, created);
    return { ...created };
  }

  async update(userId: string, patch: ProfileUpdate): Promise<StoredProfile> {
    const existing = this.profiles.get(userId);
    if (!existing) throw new DataSourceError("Perfil não encontrado.");
    const updated: StoredProfile = { ...existing, ...patch };
    this.profiles.set(userId, updated);
    return { ...updated };
  }
}
