import { useCallback, useEffect, useState } from "react";
import type { Rating } from "@/model/entities/rating";
import { DomainError } from "@/model/errors";
import type { IStoreReviewService } from "@/model/services/iStoreReviewService";
import type { IRatingUseCases } from "@/usecase/iRatingUseCases";

export type NegotiationRatingState = {
  isLoading: boolean;
  isSubmitting: boolean;
  userRating: Rating | null;
  selectedScore: number;
  comment: string;
  error: string | null;
  submitError: string | null;
  isSuccess: boolean;
};

export type NegotiationRatingActions = {
  setSelectedScore: (score: number) => void;
  setComment: (comment: string) => void;
  submitRating: () => Promise<boolean>;
  reload: () => Promise<void>;
  resetFeedback: () => void;
};

/**
 * ViewModel para avaliação e conclusão da negociação (Spec 063 / ADR 0046).
 * Telas Figma 06.07, 06.08, 06.21 e 06.22.
 */
export function useNegotiationRatingViewModel(
  requestId: string,
  sessionUserId: string | null,
  ratedUserId: string,
  useCases: IRatingUseCases,
  storeReview: IStoreReviewService,
): [NegotiationRatingState, NegotiationRatingActions] {
  const [userRating, setUserRating] = useState<Rating | null>(null);
  const [selectedScore, setSelectedScore] = useState<number>(5);
  const [comment, setComment] = useState("");
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState<boolean>(false);

  const loadExistingRating = useCallback(async () => {
    if (!requestId || !sessionUserId) {
      setIsLoading(false);
      return;
    }

    try {
      setIsLoading(true);
      setError(null);
      const rating = await useCases.getNegotiationRating(sessionUserId, requestId);
      setUserRating(rating);
      if (rating) {
        setSelectedScore(rating.score);
      }
    } catch (err) {
      const msg =
        err instanceof DomainError
          ? err.message
          : "Não foi possível carregar a avaliação. Tente novamente.";
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  }, [requestId, sessionUserId, useCases]);

  useEffect(() => {
    void loadExistingRating();
  }, [loadExistingRating]);

  const submitRating = useCallback(async (): Promise<boolean> => {
    if (!sessionUserId) {
      setSubmitError("Sessão obrigatória para enviar avaliação.");
      return false;
    }

    if (!ratedUserId) {
      setSubmitError("Participante a ser avaliado não identificado.");
      return false;
    }

    try {
      setIsSubmitting(true);
      setSubmitError(null);
      const created = await useCases.submitRating(sessionUserId, {
        requestId,
        ratedUserId,
        score: selectedScore,
        comment,
      });
      setUserRating(created);
      setIsSuccess(true);
      // Negociação bem avaliada é o melhor momento para pedir a nota do app na loja (Spec 105).
      if (selectedScore >= 4) void storeReview.requestReview();
      return true;
    } catch (err) {
      const msg =
        err instanceof DomainError
          ? err.message
          : "Não foi possível registrar a avaliação. Tente novamente.";
      setSubmitError(msg);
      return false;
    } finally {
      setIsSubmitting(false);
    }
  }, [requestId, sessionUserId, ratedUserId, selectedScore, comment, useCases, storeReview]);

  const resetFeedback = useCallback(() => {
    setSubmitError(null);
    setIsSuccess(false);
  }, []);

  return [
    {
      isLoading,
      isSubmitting,
      userRating,
      selectedScore,
      comment,
      error,
      submitError,
      isSuccess,
    },
    {
      setSelectedScore,
      setComment,
      submitRating,
      reload: loadExistingRating,
      resetFeedback,
    },
  ];
}
