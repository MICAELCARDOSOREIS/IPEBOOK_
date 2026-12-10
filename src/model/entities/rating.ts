export type Rating = Readonly<{
  id: string;
  raterId: string;
  ratedUserId: string;
  requestId: string;
  /** Nota de 1 a 5. */
  score: number;
  comment?: string;
  listingId?: string;
  listingTitle?: string;
  createdAt: string;
}>;
