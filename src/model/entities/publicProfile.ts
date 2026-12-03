export type ProfileAccountType = "reader" | "sebo";

export type PublicProfile = Readonly<{
  userId: string;
  name: string;
  /** Data (ISO) de entrada na comunidade. */
  joinedAt: string;
  averageRating: number | null;
  ratingCount: number;
  completedNegotiations: number;
  photoUrl?: string;
  socialHandle?: string;
  accountType?: ProfileAccountType;
  verifiedPartner?: boolean;
  storeSlug?: string;
  storeBio?: string;
  storeAddress?: string;
  storeHours?: string;
}>;

export type ProfileEdits = Readonly<{
  name: string;
  photoUrl?: string;
  socialHandle?: string;
  storeBio?: string;
  storeAddress?: string;
  storeHours?: string;
}>;

/** Resumo exibido no diretório público de sebos parceiros (/sebos, Spec 146). */
export type SeboDirectoryEntry = PublicProfile &
  Readonly<{
    availableListingsCount: number;
  }>;
