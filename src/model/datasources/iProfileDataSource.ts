import type { ProfileAccountType } from "@/model/entities/publicProfile";

export type StoredProfile = Readonly<{
  userId: string;
  name: string;
  joinedAt: string;
  photoUrl?: string;
  socialHandle?: string;
  accountType?: ProfileAccountType;
  verifiedPartner?: boolean;
  storeSlug?: string;
  storeBio?: string;
  storeAddress?: string;
  storeHours?: string;
}>;

export type ProfileUpdate = Readonly<{
  name: string;
  photoUrl?: string;
  socialHandle?: string;
  storeBio?: string;
  storeAddress?: string;
  storeHours?: string;
}>;

export interface IProfileDataSource {
  findById(userId: string): Promise<StoredProfile | null>;
  findBySlug?(slug: string): Promise<StoredProfile | null>;
  /** Lista todos os sebos parceiros verificados com slug ativo para o diretório (/sebos). */
  listVerifiedSebos?(): Promise<readonly StoredProfile[]>;
  /** Contagem pública agregada de negociações aceitas do perfil (evita N+1 no cliente). */
  countCompletedNegotiations?(userId: string): Promise<number>;
  /** Contagem pública agregada de leitores cadastrados na plataforma. */
  countRegisteredReaders?(): Promise<number>;
  /** Cria o perfil público com nome padrão se ainda não existir; idempotente. */
  ensure(userId: string, defaultName: string): Promise<StoredProfile>;
  update(userId: string, patch: ProfileUpdate): Promise<StoredProfile>;
}
