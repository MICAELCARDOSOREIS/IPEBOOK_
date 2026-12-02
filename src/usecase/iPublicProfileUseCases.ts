import type { ProfileEdits, PublicProfile, SeboDirectoryEntry } from "@/model/entities/publicProfile";

export interface IPublicProfileUseCases {
  getPublicProfile(userId: string): Promise<PublicProfile>;
  getPublicProfileBySlug?(slug: string): Promise<PublicProfile>;
  listVerifiedSebos?(): Promise<readonly SeboDirectoryEntry[]>;
  updateProfile(userId: string, edits: ProfileEdits): Promise<PublicProfile>;
}
