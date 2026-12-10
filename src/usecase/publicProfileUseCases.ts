import type { IBookDataSource } from "@/model/datasources/iBookDataSource";
import type { IBookRequestDataSource } from "@/model/datasources/iBookRequestDataSource";
import type { IProfileDataSource, ProfileUpdate, StoredProfile } from "@/model/datasources/iProfileDataSource";
import type { IRatingDataSource } from "@/model/datasources/iRatingDataSource";
import type { ProfileEdits, PublicProfile, SeboDirectoryEntry } from "@/model/entities/publicProfile";
import { DataSourceError, ValidationError } from "@/model/errors";
import { normalizeInstagramHandle } from "@/model/validators/instagramValidator";
import {
  isVerifiedSeboProfile,
  MAX_STORE_ADDRESS_LENGTH,
  MAX_STORE_BIO_LENGTH,
  MAX_STORE_HOURS_LENGTH,
  normalizeStoreSlug,
} from "@/model/validators/storeSlugValidator";
import { sanitizeTextInput } from "@/model/validators/textSanitizer";
import type { IPublicProfileUseCases } from "@/usecase/iPublicProfileUseCases";

const MAX_NAME_LENGTH = 60;

function defaultName(userId: string): string {
  return `Usuário #${userId.slice(-4).toUpperCase()}`;
}

export class PublicProfileUseCases implements IPublicProfileUseCases {
  constructor(
    private readonly profiles: IProfileDataSource,
    private readonly ratings: IRatingDataSource,
    private readonly books: IBookDataSource,
    private readonly requests: IBookRequestDataSource,
  ) {}

  async getPublicProfile(userId: string): Promise<PublicProfile> {
    if (!userId?.trim()) {
      throw new ValidationError("Usuário não encontrado.");
    }

    const cleanUserId = userId.trim();
    let profile = await this.profiles.findById(cleanUserId);
    if (!profile) {
      try {
        profile = await this.profiles.ensure(cleanUserId, defaultName(cleanUserId));
      } catch {
        // Visitante anônimo ou terceiro em UUID sem perfil não deve falhar com erro de INSERT RLS.
        throw new DataSourceError("Perfil não encontrado.");
      }
    }

    return this.aggregateProfile(profile);
  }

  async getPublicProfileBySlug(slug: string): Promise<PublicProfile> {
    const normalizedSlug = normalizeStoreSlug(slug);
    if (!normalizedSlug || !this.profiles.findBySlug) {
      throw new DataSourceError("Sebo não encontrado.");
    }

    const profile = await this.profiles.findBySlug(normalizedSlug);
    if (!profile || !isVerifiedSeboProfile(profile)) {
      throw new DataSourceError("Sebo não encontrado.");
    }

    return this.aggregateProfile(profile);
  }

  async listVerifiedSebos(): Promise<readonly SeboDirectoryEntry[]> {
    if (!this.profiles.listVerifiedSebos) return [];

    const [profiles, books] = await Promise.all([
      this.profiles.listVerifiedSebos(),
      this.books.list(),
    ]);

    const availableCounts = new Map<string, number>();
    for (const book of books) {
      if (book.status !== "available") continue;
      availableCounts.set(book.ownerId, (availableCounts.get(book.ownerId) ?? 0) + 1);
    }

    return profiles
      .filter((profile) => isVerifiedSeboProfile(profile) && Boolean(profile.storeSlug?.trim()))
      .map((profile) => ({
        userId: profile.userId,
        name: profile.name,
        joinedAt: profile.joinedAt,
        averageRating: null,
        ratingCount: 0,
        completedNegotiations: 0,
        photoUrl: profile.photoUrl,
        socialHandle: profile.socialHandle,
        accountType: profile.accountType,
        verifiedPartner: profile.verifiedPartner,
        storeSlug: profile.storeSlug,
        storeBio: profile.storeBio,
        storeAddress: profile.storeAddress,
        storeHours: profile.storeHours,
        availableListingsCount: availableCounts.get(profile.userId) ?? 0,
      }));
  }

  async updateProfile(userId: string, edits: ProfileEdits): Promise<PublicProfile> {
    if (!userId?.trim()) throw new ValidationError("Usuário não encontrado.");
    const cleanUserId = userId.trim();
    // O nome é exibido a terceiros em cards e conversas: mesmo tratamento antifake dos demais textos livres.
    const name = sanitizeTextInput(edits.name);
    if (!name) throw new ValidationError("Informe um nome público.");
    if (name.length > MAX_NAME_LENGTH) throw new ValidationError(`O nome público deve ter até ${MAX_NAME_LENGTH} caracteres.`);

    const photoUrl = edits.photoUrl?.trim() || undefined;
    // O CHECK `v2_profiles_photo_url_https` recusa qualquer esquema que não seja https; o cliente falha antes.
    if (photoUrl && !/^https:\/\//i.test(photoUrl)) {
      throw new ValidationError("A foto deve ser um link https válido.");
    }

    // O @perfil vira trecho de URL externa nas telas de perfil: só o padrão do Instagram é aceito.
    let socialHandle: string | undefined;
    const rawSocialHandle = edits.socialHandle?.trim();
    if (rawSocialHandle) {
      socialHandle = normalizeInstagramHandle(rawSocialHandle) ?? undefined;
      if (!socialHandle) {
        throw new ValidationError("A rede social deve ser só o @perfil do Instagram (letras, números, ponto e _ até 30), sem link.");
      }
    }

    const current = await this.profiles.ensure(cleanUserId, defaultName(cleanUserId));
    const patch: ProfileUpdate = { name, photoUrl, socialHandle };

    // Somente sebos verificados podem atualizar campos comerciais da vitrine (espelha trigger SQL).
    const hasStoreEdits =
      edits.storeBio !== undefined || edits.storeAddress !== undefined || edits.storeHours !== undefined;
    if (isVerifiedSeboProfile(current) && hasStoreEdits) {
      const storeBio = edits.storeBio !== undefined ? sanitizeTextInput(edits.storeBio) : current.storeBio;
      const storeAddress = edits.storeAddress !== undefined ? sanitizeTextInput(edits.storeAddress) : current.storeAddress;
      const storeHours = edits.storeHours !== undefined ? sanitizeTextInput(edits.storeHours) : current.storeHours;

      if (storeBio && storeBio.length > MAX_STORE_BIO_LENGTH) {
        throw new ValidationError(`A descrição do sebo deve ter até ${MAX_STORE_BIO_LENGTH} caracteres.`);
      }
      if (storeAddress && storeAddress.length > MAX_STORE_ADDRESS_LENGTH) {
        throw new ValidationError(`O endereço ou ponto de retirada deve ter até ${MAX_STORE_ADDRESS_LENGTH} caracteres.`);
      }
      if (storeHours && storeHours.length > MAX_STORE_HOURS_LENGTH) {
        throw new ValidationError(`O horário de atendimento deve ter até ${MAX_STORE_HOURS_LENGTH} caracteres.`);
      }

      await this.profiles.update(cleanUserId, {
        ...patch,
        storeBio: storeBio || undefined,
        storeAddress: storeAddress || undefined,
        storeHours: storeHours || undefined,
      });
    } else {
      await this.profiles.update(cleanUserId, patch);
    }

    return this.getPublicProfile(cleanUserId);
  }

  private async aggregateProfile(profile: StoredProfile): Promise<PublicProfile> {
    const [userRatings, completedNegotiations] = await Promise.all([
      this.ratings.listByRatedUser(profile.userId),
      this.countCompletedNegotiations(profile.userId),
    ]);
    const receivedRatings = userRatings.filter((rating) => rating.raterId !== profile.userId);
    const averageRating = receivedRatings.length > 0
      ? receivedRatings.reduce((sum, rating) => sum + rating.score, 0) / receivedRatings.length
      : null;

    return {
      userId: profile.userId,
      name: profile.name,
      joinedAt: profile.joinedAt,
      averageRating,
      ratingCount: receivedRatings.length,
      completedNegotiations,
      photoUrl: profile.photoUrl,
      socialHandle: profile.socialHandle,
      ...(profile.accountType ? { accountType: profile.accountType } : {}),
      ...(profile.verifiedPartner !== undefined ? { verifiedPartner: profile.verifiedPartner } : {}),
      ...(profile.storeSlug ? { storeSlug: profile.storeSlug } : {}),
      ...(profile.storeBio ? { storeBio: profile.storeBio } : {}),
      ...(profile.storeAddress ? { storeAddress: profile.storeAddress } : {}),
      ...(profile.storeHours ? { storeHours: profile.storeHours } : {}),
    };
  }

  async countRegisteredReaders(): Promise<number> {
    if (this.profiles.countRegisteredReaders) {
      return this.profiles.countRegisteredReaders();
    }
    return 0;
  }

  private async countCompletedNegotiations(userId: string): Promise<number> {
    if (this.profiles.countCompletedNegotiations) {
      return this.profiles.countCompletedNegotiations(userId);
    }
    const [ownedListings, sentRequests] = await Promise.all([
      this.books.listByOwner(userId),
      this.requests.listByRequester(userId),
    ]);
    const listingRequestLists = await Promise.all(
      ownedListings.map((listing) => this.requests.listByListing(listing.id)),
    );
    let count = sentRequests.filter((request) => request.status === "accepted").length;
    for (const listingRequests of listingRequestLists) {
      count += listingRequests.filter((request) => request.status === "accepted").length;
    }
    return count;
  }
}
