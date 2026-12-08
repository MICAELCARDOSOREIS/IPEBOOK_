import type { IProfileDataSource } from "@/model/datasources/iProfileDataSource";
import type { IRatingDataSource } from "@/model/datasources/iRatingDataSource";
import type { Rating } from "@/model/entities/rating";
import { AuthError, DuplicateRatingError, ValidationError } from "@/model/errors";
import { validateRatingParams } from "@/model/validators/ratingValidator";
import type { IRatingUseCases, ReceivedRating, SubmitRatingParams } from "@/usecase/iRatingUseCases";

function requireSession(sessionUserId: string | null): string {
  if (!sessionUserId) {
    throw new AuthError("Sessão obrigatória para acessar avaliações.");
  }
  return sessionUserId;
}

export class RatingUseCases implements IRatingUseCases {
  constructor(
    private readonly ratings: IRatingDataSource,
    private readonly profiles: IProfileDataSource,
  ) {}

  async listReceivedRatings(sessionUserId: string | null): Promise<readonly ReceivedRating[]> {
    const userId = requireSession(sessionUserId);
    const ratings = await this.ratings.listByRatedUser(userId);
    const sorted = ratings.filter((rating) => rating.raterId !== userId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const raters = await Promise.all([...new Set(sorted.map((rating) => rating.raterId))].map(async (id) => [id, await this.profiles.findById(id)] as const));
    const names = new Map(raters.map(([id, profile]) => [id, profile?.name ?? null]));

    const result: ReceivedRating[] = sorted.map((rating) => ({
        id: rating.id,
        raterId: rating.raterId,
        raterName: names.get(rating.raterId) ?? null,
        score: rating.score,
        ...(rating.comment ? { comment: rating.comment } : {}),
        ...(rating.listingTitle ? { listingTitle: rating.listingTitle } : {}),
        createdAt: rating.createdAt,
      }));
    return result;
  }

  async submitRating(sessionUserId: string | null, params: SubmitRatingParams): Promise<Rating> {
    const raterId = requireSession(sessionUserId);
    validateRatingParams({
      requestId: params.requestId,
      raterId,
      ratedUserId: params.ratedUserId,
      score: params.score,
    });
    const comment = params.comment?.trim();
    if (comment && comment.length > 1000) throw new ValidationError("O comentário deve ter no máximo 1000 caracteres.");

    const existing = await this.ratings.findByRequestAndRater(params.requestId, raterId);
    if (existing) {
      throw new DuplicateRatingError("Você já avaliou esta negociação.");
    }

    return this.ratings.create({
      raterId,
      ratedUserId: params.ratedUserId,
      requestId: params.requestId,
      score: params.score,
      ...(comment ? { comment } : {}),
    });
  }

  async getNegotiationRating(sessionUserId: string | null, requestId: string): Promise<Rating | null> {
    if (!sessionUserId) return null;
    return this.ratings.findByRequestAndRater(requestId, sessionUserId);
  }
}
