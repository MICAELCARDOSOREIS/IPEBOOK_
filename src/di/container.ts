import Constants from "expo-constants";
import { INITIAL_DEV_BOOKS, INITIAL_DEV_PROFILES } from "@/di/seedBooks";
import { AsyncStorageAppUpdateDismissDataSource } from "@/infra/datasources/asyncStorageAppUpdateDismissDataSource";
import { AsyncStorageLocalCacheDataSource } from "@/infra/datasources/asyncStorageLocalCacheDataSource";
import { AsyncStorageOnboardingDataSource } from "@/infra/datasources/asyncStorageOnboardingDataSource";
import { AsyncStorageSearchHistoryDataSource } from "@/infra/datasources/asyncStorageSearchHistoryDataSource";
import { CachedBookDataSource } from "@/infra/datasources/cachedBookDataSource";
import { MemoryAppUpdateDismissDataSource } from "@/infra/datasources/memoryAppUpdateDismissDataSource";
import { MemoryAppVersionPolicyDataSource } from "@/infra/datasources/memoryAppVersionPolicyDataSource";
import { MemoryAuthDataSource } from "@/infra/datasources/memoryAuthDataSource";
import { MemoryBetaTesterDataSource } from "@/infra/datasources/memoryBetaTesterDataSource";
import { MemoryBlockedUserDataSource } from "@/infra/datasources/memoryBlockedUserDataSource";
import { MemoryBookDataSource } from "@/infra/datasources/memoryBookDataSource";
import { MemoryBookRequestDataSource } from "@/infra/datasources/memoryBookRequestDataSource";
import { MemoryDeliveryDataSource } from "@/infra/datasources/memoryDeliveryDataSource";
import { MemoryFavoriteDataSource } from "@/infra/datasources/memoryFavoriteDataSource";
import { MemoryLocalCacheDataSource } from "@/infra/datasources/memoryLocalCacheDataSource";
import { MemoryMeetingDataSource } from "@/infra/datasources/memoryMeetingDataSource";
import { MemoryMessageDataSource } from "@/infra/datasources/memoryMessageDataSource";
import { MemoryModerationDataSource } from "@/infra/datasources/memoryModerationDataSource";
import { MemoryNetworkStatusDataSource } from "@/infra/datasources/memoryNetworkStatusDataSource";
import { MemoryNotificationDataSource } from "@/infra/datasources/memoryNotificationDataSource";
import { MemoryOnboardingDataSource } from "@/infra/datasources/memoryOnboardingDataSource";
import { MemoryPhotoStorageDataSource } from "@/infra/datasources/memoryPhotoStorageDataSource";
import { MemoryProfileDataSource } from "@/infra/datasources/memoryProfileDataSource";
import { MemoryRatingDataSource } from "@/infra/datasources/memoryRatingDataSource";
import { MemoryReportDataSource } from "@/infra/datasources/memoryReportDataSource";
import { MemorySearchAlertDataSource } from "@/infra/datasources/memorySearchAlertDataSource";
import { MemorySearchHistoryDataSource } from "@/infra/datasources/memorySearchHistoryDataSource";
import { MemoryUserDataExportDataSource } from "@/infra/datasources/memoryUserDataExportDataSource";
import { MemoryUserPreferencesDataSource } from "@/infra/datasources/memoryUserPreferencesDataSource";
import { NetInfoNetworkStatusDataSource } from "@/infra/datasources/netInfoNetworkStatusDataSource";
import { SupabaseAppVersionPolicyDataSource } from "@/infra/datasources/supabaseAppVersionPolicyDataSource";
import { SupabaseAuthDataSource } from "@/infra/datasources/supabaseAuthDataSource";
import { SupabaseBetaTesterDataSource } from "@/infra/datasources/supabaseBetaTesterDataSource";
import { SupabaseBlockedUserDataSource } from "@/infra/datasources/supabaseBlockedUserDataSource";
import { SupabaseBookDataSource } from "@/infra/datasources/supabaseBookDataSource";
import { SupabaseBookRequestDataSource } from "@/infra/datasources/supabaseBookRequestDataSource";
import { SupabaseDeliveryDataSource } from "@/infra/datasources/supabaseDeliveryDataSource";
import { SupabaseFavoriteDataSource } from "@/infra/datasources/supabaseFavoriteDataSource";
import { SupabaseMeetingDataSource } from "@/infra/datasources/supabaseMeetingDataSource";
import { SupabaseMessageDataSource } from "@/infra/datasources/supabaseMessageDataSource";
import { SupabaseModerationDataSource } from "@/infra/datasources/supabaseModerationDataSource";
import { SupabaseNotificationDataSource } from "@/infra/datasources/supabaseNotificationDataSource";
import { SupabasePhotoStorageDataSource } from "@/infra/datasources/supabasePhotoStorageDataSource";
import { SupabaseProfileDataSource } from "@/infra/datasources/supabaseProfileDataSource";
import { SupabaseRatingDataSource } from "@/infra/datasources/supabaseRatingDataSource";
import { SupabaseReportDataSource } from "@/infra/datasources/supabaseReportDataSource";
import { SupabaseSearchAlertDataSource } from "@/infra/datasources/supabaseSearchAlertDataSource";
import { SupabaseUserDataExportDataSource } from "@/infra/datasources/supabaseUserDataExportDataSource";
import { SupabaseUserPreferencesDataSource } from "@/infra/datasources/supabaseUserPreferencesDataSource";
import { ClientRateLimiter } from "@/infra/services/clientRateLimiter";
import { ExpoAppStoreLauncherService } from "@/infra/services/expoAppStoreLauncherService";
import { ExpoStoreReviewService } from "@/infra/services/expoStoreReviewService";
import { FileDownloadService } from "@/infra/services/fileDownloadService";
import { GoogleNativeSignInService } from "@/infra/services/googleNativeSignInService";
import { GooglePlayInAppUpdateService } from "@/infra/services/googlePlayInAppUpdateService";
import { MemoryAppStoreLauncherService } from "@/infra/services/memoryAppStoreLauncherService";
import { MemoryErrorReporter } from "@/infra/services/memoryErrorReporter";
import { MemoryInAppUpdateService } from "@/infra/services/memoryInAppUpdateService";
import { MemoryStoreReviewService } from "@/infra/services/memoryStoreReviewService";
import { PwaService } from "@/infra/services/pwaService";
import { reportingSink, SafeLogger } from "@/infra/services/safeLogger";
import { WebPushService } from "@/infra/services/webPushService";
import { createSupabaseAppClient } from "@/infra/supabaseClient";
import type { IAuthDataSource } from "@/model/datasources/iAuthDataSource";
import type { IBetaTesterDataSource } from "@/model/datasources/iBetaTesterDataSource";
import type { IBlockedUserDataSource } from "@/model/datasources/iBlockedUserDataSource";
import type { IBookDataSource } from "@/model/datasources/iBookDataSource";
import type { IBookRequestDataSource } from "@/model/datasources/iBookRequestDataSource";
import type { IDeliveryDataSource } from "@/model/datasources/iDeliveryDataSource";
import type { IFavoriteDataSource } from "@/model/datasources/iFavoriteDataSource";
import type { IMeetingDataSource } from "@/model/datasources/iMeetingDataSource";
import type { IMessageDataSource } from "@/model/datasources/iMessageDataSource";
import type { IModerationDataSource } from "@/model/datasources/iModerationDataSource";
import type { INetworkStatusDataSource } from "@/model/datasources/iNetworkStatusDataSource";
import type { INotificationDataSource } from "@/model/datasources/iNotificationDataSource";
import type { IPhotoStorageDataSource } from "@/model/datasources/iPhotoStorageDataSource";
import type { IProfileDataSource } from "@/model/datasources/iProfileDataSource";
import type { IRatingDataSource } from "@/model/datasources/iRatingDataSource";
import type { IReportDataSource } from "@/model/datasources/iReportDataSource";
import type { ISearchAlertDataSource } from "@/model/datasources/iSearchAlertDataSource";
import type { ISearchHistoryDataSource } from "@/model/datasources/iSearchHistoryDataSource";
import type { IUserDataExportDataSource } from "@/model/datasources/iUserDataExportDataSource";
import type { IUserPreferencesDataSource } from "@/model/datasources/iUserPreferencesDataSource";
import { DataSourceError } from "@/model/errors";
import type { IErrorReporter } from "@/model/services/iErrorReporter";
import type { IFileDownloadService } from "@/model/services/iFileDownloadService";
import type { ILogger } from "@/model/services/iLogger";
import type { IPwaService } from "@/model/services/iPwaService";
import type { IRateLimiter } from "@/model/services/iRateLimiter";
import type { IStoreReviewService } from "@/model/services/iStoreReviewService";
import type { IWebPushService } from "@/model/services/iWebPushService";
import { AppUpdateUseCases } from "@/usecase/appUpdateUseCases";
import { AuthUseCases } from "@/usecase/authUseCases";
import { BetaSignupUseCases } from "@/usecase/betaSignupUseCases";
import { BlockedUserUseCases } from "@/usecase/blockedUserUseCases";
import { BookRequestUseCases } from "@/usecase/bookRequestUseCases";
import { BookUseCases } from "@/usecase/bookUseCases";
import { DeliveryUseCases } from "@/usecase/deliveryUseCases";
import { FavoriteUseCases } from "@/usecase/favoriteUseCases";
import type { IAuthUseCases } from "@/usecase/iAuthUseCases";
import type { IBetaSignupUseCases } from "@/usecase/iBetaSignupUseCases";
import type { IBlockedUserUseCases } from "@/usecase/iBlockedUserUseCases";
import type { IBookRequestUseCases } from "@/usecase/iBookRequestUseCases";
import type { IBookUseCases } from "@/usecase/iBookUseCases";
import type { IDeliveryUseCases } from "@/usecase/iDeliveryUseCases";
import type { IFavoriteUseCases } from "@/usecase/iFavoriteUseCases";
import type { ILocalCacheUseCases } from "@/usecase/iLocalCacheUseCases";
import type { IMeetingUseCases } from "@/usecase/iMeetingUseCases";
import type { IModerationUseCases } from "@/usecase/iModerationUseCases";
import type { INotificationUseCases } from "@/usecase/iNotificationUseCases";
import type { IOnboardingUseCases } from "@/usecase/iOnboardingUseCases";
import type { IPublicProfileUseCases } from "@/usecase/iPublicProfileUseCases";
import type { IRatingUseCases } from "@/usecase/iRatingUseCases";
import type { IReportUseCases } from "@/usecase/iReportUseCases";
import type { ISearchAlertUseCases } from "@/usecase/iSearchAlertUseCases";
import type { ISearchHistoryUseCases } from "@/usecase/iSearchHistoryUseCases";
import type { IShareUseCases } from "@/usecase/iShareUseCases";
import type { IUserDataExportUseCases } from "@/usecase/iUserDataExportUseCases";
import type { IUserPreferencesUseCases } from "@/usecase/iUserPreferencesUseCases";
import { LocalCacheUseCases } from "@/usecase/localCacheUseCases";
import { MeetingUseCases } from "@/usecase/meetingUseCases";
import { ModerationUseCases } from "@/usecase/moderationUseCases";
import { NotificationUseCases } from "@/usecase/notificationUseCases";
import { OnboardingUseCases } from "@/usecase/onboardingUseCases";
import { PublicProfileUseCases } from "@/usecase/publicProfileUseCases";
import { RatingUseCases } from "@/usecase/ratingUseCases";
import { ReportUseCases } from "@/usecase/reportUseCases";
import { SearchAlertUseCases } from "@/usecase/searchAlertUseCases";
import { SearchHistoryUseCases } from "@/usecase/searchHistoryUseCases";
import { ShareUseCases } from "@/usecase/shareUseCases";
import { UserDataExportUseCases } from "@/usecase/userDataExportUseCases";
import { UserPreferencesUseCases } from "@/usecase/userPreferencesUseCases";
import { useAppUpdateViewModel } from "@/viewmodel/useAppUpdateViewModel";
import { useWebPushViewModel } from "@/viewmodel/useWebPushViewModel";

const usaBackendSupabase =
  process.env.NODE_ENV !== "test" && process.env.EXPO_PUBLIC_BACKEND === "supabase";

export const networkStatusDataSource: INetworkStatusDataSource =
  process.env.NODE_ENV === "test" ? new MemoryNetworkStatusDataSource() : new NetInfoNetworkStatusDataSource();

let supabaseAppClient: ReturnType<typeof createSupabaseAppClient> | null = null;

/**
 * Um único cliente para todo o app: duas instâncias do GoTrueClient dividindo a mesma chave de
 * sessão geram aviso no navegador e podem disputar o refresh do token (Spec 136).
 */
function getSupabaseAppClient() {
  if (!supabaseAppClient) {
    supabaseAppClient = createSupabaseAppClient(
      process.env.EXPO_PUBLIC_SUPABASE_URL ?? "",
      process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.EXPO_PUBLIC_SUPABASE_KEY ?? "",
    );
  }
  return supabaseAppClient;
}

function createDataSources(): {
  auth: IAuthDataSource;
  webPush?: IWebPushService;
  books: IBookDataSource;
  requests: IBookRequestDataSource;
  meetings: IMeetingDataSource;
  deliveries: IDeliveryDataSource;
  reports: IReportDataSource;
  notifications: INotificationDataSource;
  favorites: IFavoriteDataSource;
  searchAlerts: ISearchAlertDataSource;
  searchHistory: ISearchHistoryDataSource;
  profiles: IProfileDataSource;
  ratings: IRatingDataSource;
  userDataExport: IUserDataExportDataSource;
  userPreferences: IUserPreferencesDataSource;
  blockedUsers: IBlockedUserDataSource;
  messages: IMessageDataSource;
  photos: IPhotoStorageDataSource;
  moderation: IModerationDataSource;
  betaTesters: IBetaTesterDataSource;
} {
  const searchHistory = process.env.NODE_ENV === "test"
    ? new MemorySearchHistoryDataSource()
    : new AsyncStorageSearchHistoryDataSource();
  if (usaBackendSupabase) {
    const redirectUrl = process.env.EXPO_PUBLIC_AUTH_REDIRECT_URL;
    if (!redirectUrl) throw new DataSourceError("Configure o retorno da recuperação de senha.");
    const client = getSupabaseAppClient();
    const webPush = new WebPushService(client, process.env.EXPO_PUBLIC_WEB_PUSH_VAPID_KEY);
    return {
      webPush,
      auth: new SupabaseAuthDataSource(
        client,
        redirectUrl,
        new GoogleNativeSignInService(process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID),
        webPush,
        networkStatusDataSource,
      ),
      books: new CachedBookDataSource(new SupabaseBookDataSource(client), { network: networkStatusDataSource }),
      requests: new SupabaseBookRequestDataSource(client),
      meetings: new SupabaseMeetingDataSource(client),
      deliveries: new SupabaseDeliveryDataSource(client),
      reports: new SupabaseReportDataSource(client),
      notifications: new SupabaseNotificationDataSource(client),
      favorites: new SupabaseFavoriteDataSource(client),
      searchAlerts: new SupabaseSearchAlertDataSource(client),
      searchHistory,
      profiles: new SupabaseProfileDataSource(client),
      ratings: new SupabaseRatingDataSource(client),
      userDataExport: new SupabaseUserDataExportDataSource(client),
      userPreferences: new SupabaseUserPreferencesDataSource(client),
      blockedUsers: new SupabaseBlockedUserDataSource(client, new SupabaseProfileDataSource(client)),
      messages: new SupabaseMessageDataSource(client),
      photos: new SupabasePhotoStorageDataSource(client),
      moderation: new SupabaseModerationDataSource(client),
      betaTesters: new SupabaseBetaTesterDataSource(client),
    };
  }
  const initialBooks = process.env.NODE_ENV === "test" ? [] : INITIAL_DEV_BOOKS;
  const initialProfiles = process.env.NODE_ENV === "test" ? [] : INITIAL_DEV_PROFILES;
  const books = new MemoryBookDataSource(initialBooks);
  const notifications = new MemoryNotificationDataSource();
  const requests = new MemoryBookRequestDataSource();
  const favorites = new MemoryFavoriteDataSource();
  const searchAlerts = new MemorySearchAlertDataSource(notifications);
  const reports = new MemoryReportDataSource();
  const profiles = new MemoryProfileDataSource(initialProfiles);
  const auth = new MemoryAuthDataSource();
  const ratings = new MemoryRatingDataSource();
  const blockedUsers = new MemoryBlockedUserDataSource([], profiles);
  const meetings = new MemoryMeetingDataSource(requests, books, notifications);
  const deliveries = new MemoryDeliveryDataSource(requests, books, notifications);
  const userPreferences = new MemoryUserPreferencesDataSource();
  const messages = new MemoryMessageDataSource();
  return {
    auth,
    books,
    requests,
    meetings,
    deliveries,
    reports,
    notifications,
    favorites,
    searchAlerts,
    searchHistory,
    profiles,
    ratings,
    userDataExport: new MemoryUserDataExportDataSource(books, requests, favorites, searchAlerts, {
      auth,
      profiles,
      userPreferences,
      messages,
      meetings,
      deliveries,
      blockedUsers,
      notifications,
      reports,
      ratings,
    }),
    userPreferences,
    blockedUsers,
    messages,
    photos: new MemoryPhotoStorageDataSource(),
    moderation: new MemoryModerationDataSource(),
    betaTesters: new MemoryBetaTesterDataSource(),
  };
}

const dataSources = createDataSources();
export const makeWebPushViewModel = (userId: string | null) => useWebPushViewModel(dataSources.webPush, userId);
const bookDataSource = dataSources.books;

const appUpdatePolicyDataSource =
  usaBackendSupabase
    ? new SupabaseAppVersionPolicyDataSource(getSupabaseAppClient())
    : new MemoryAppVersionPolicyDataSource();
export const appUpdateUseCases = new AppUpdateUseCases(
  appUpdatePolicyDataSource,
  process.env.NODE_ENV === "test"
    ? new MemoryAppUpdateDismissDataSource()
    : new AsyncStorageAppUpdateDismissDataSource(),
  process.env.NODE_ENV === "test" ? new MemoryAppStoreLauncherService() : new ExpoAppStoreLauncherService(),
  Constants.expoConfig?.version ?? "0.0.0",
  process.env.NODE_ENV === "test" ? new MemoryInAppUpdateService() : new GooglePlayInAppUpdateService(),
);

export const onboardingUseCases: IOnboardingUseCases = new OnboardingUseCases(
  process.env.NODE_ENV === "test" ? new MemoryOnboardingDataSource() : new AsyncStorageOnboardingDataSource(),
);
export const localCacheUseCases: ILocalCacheUseCases = new LocalCacheUseCases(
  process.env.NODE_ENV === "test" ? new MemoryLocalCacheDataSource() : new AsyncStorageLocalCacheDataSource(
      bookDataSource instanceof CachedBookDataSource ? bookDataSource : undefined,
    ),
);
export const searchAlertUseCases: ISearchAlertUseCases = new SearchAlertUseCases(dataSources.searchAlerts);
export const searchHistoryUseCases: ISearchHistoryUseCases = new SearchHistoryUseCases(dataSources.searchHistory);
export const favoriteUseCases: IFavoriteUseCases = new FavoriteUseCases(dataSources.favorites, bookDataSource);
export const shareUseCases: IShareUseCases = new ShareUseCases();
export const bookUseCases: IBookUseCases = new BookUseCases(bookDataSource, searchAlertUseCases);

export const authUseCases: IAuthUseCases = new AuthUseCases(
  dataSources.auth,
  dataSources.profiles,
  localCacheUseCases,
);

export const bookRequestUseCases: IBookRequestUseCases = new BookRequestUseCases(
  bookDataSource,
  dataSources.requests,
  dataSources.profiles,
);

export const meetingUseCases: IMeetingUseCases = new MeetingUseCases(
  dataSources.meetings,
  dataSources.requests,
  bookDataSource,
);

export const deliveryUseCases: IDeliveryUseCases = new DeliveryUseCases(
  dataSources.deliveries,
  dataSources.requests,
  bookDataSource,
  dataSources.meetings,
);

export const reportUseCases: IReportUseCases = new ReportUseCases(
  dataSources.reports,
);

export const betaSignupUseCases: IBetaSignupUseCases = new BetaSignupUseCases(dataSources.betaTesters);

export const notificationUseCases: INotificationUseCases = new NotificationUseCases(
  dataSources.notifications,
);

export const publicProfileUseCases: IPublicProfileUseCases = new PublicProfileUseCases(
  dataSources.profiles,
  dataSources.ratings,
  bookDataSource,
  dataSources.requests,
);

export const ratingUseCases: IRatingUseCases = new RatingUseCases(
  dataSources.ratings,
  dataSources.profiles,
);

export const userDataExportUseCases: IUserDataExportUseCases = new UserDataExportUseCases(
  dataSources.userDataExport,
  searchHistoryUseCases,
);

export const userPreferencesUseCases: IUserPreferencesUseCases = new UserPreferencesUseCases(
  dataSources.userPreferences,
);

export const blockedUserUseCases: IBlockedUserUseCases = new BlockedUserUseCases(
  dataSources.blockedUsers,
);

import type { MessageSubscriptionStatusCallback } from "@/model/datasources/iMessageDataSource";
import type { NegotiationMessage } from "@/model/entities/negotiationMessage";
import {
  getNegotiationMessages,
  type MessageUseCaseContext,
  type SendMessageParams,
  sendNegotiationMessage,
} from "@/model/usecases/messageUseCases";

export const messageDataSource = dataSources.messages;
export const messageUseCaseContext: MessageUseCaseContext = {
  messageDataSource: dataSources.messages,
  bookRequestDataSource: dataSources.requests,
  bookDataSource,
  blockedUserDataSource: dataSources.blockedUsers,
};

export const negotiationMessageUseCases = {
  getMessages: (requestId: string, sessionUserId: string) =>
    getNegotiationMessages(requestId, sessionUserId, messageUseCaseContext),
  sendMessage: (params: SendMessageParams) =>
    sendNegotiationMessage(params, messageUseCaseContext),
  subscribeToMessages: (
    requestId: string,
    onMessage: (msg: NegotiationMessage) => void,
    onStatus?: MessageSubscriptionStatusCallback,
  ) => messageDataSource.subscribeToMessages?.(requestId, onMessage, onStatus) ?? (() => {}),
  subscribeToAllMessages: (
    onMessage: (msg: NegotiationMessage) => void,
    onStatus?: MessageSubscriptionStatusCallback,
  ) => messageDataSource.subscribeToAllMessages?.(onMessage, onStatus) ?? (() => {}),
  hideConversation: async (requestId: string, userId: string) => {
    await messageDataSource.hideConversation?.(requestId, userId);
  },
  listHiddenConversations: async (userId: string) => (await messageDataSource.listHiddenConversations?.(userId)) ?? {},
};

/** Acompanhamento de erros local em memória, sem envio externo (Spec 145 / ADR 0124). */
export const errorReporter: IErrorReporter = new MemoryErrorReporter();

export const logger: ILogger = new SafeLogger(
  process.env.NODE_ENV === "test"
    ? { sink: () => {} }
    : { sink: reportingSink(errorReporter) },
);

export const rateLimiter: IRateLimiter = new ClientRateLimiter();

export const fileDownloadService: IFileDownloadService = new FileDownloadService();

export const pwaService: IPwaService = new PwaService(logger);

import { BrasilApiBookMetadataService } from "@/infra/services/brasilApiBookMetadataService";
import { CompositeBookMetadataService } from "@/infra/services/compositeBookMetadataService";
import { CrossrefBookMetadataService } from "@/infra/services/crossrefBookMetadataService";
import { GoogleBooksBookMetadataService } from "@/infra/services/googleBooksBookMetadataService";
import { MemoryBookMetadataService } from "@/infra/services/memoryBookMetadataService";
import { OpenLibraryBookMetadataService } from "@/infra/services/openLibraryBookMetadataService";
import type { IBookMetadataService } from "@/model/services/iBookMetadataService";

export const bookMetadataService: IBookMetadataService =
  process.env.NODE_ENV !== "test" && process.env.EXPO_PUBLIC_BACKEND === "supabase"
    ? new CompositeBookMetadataService([
        new GoogleBooksBookMetadataService(),
        new BrasilApiBookMetadataService(),
        new OpenLibraryBookMetadataService(),
        new CrossrefBookMetadataService(),
      ])
    : new MemoryBookMetadataService();

import { ExpoPushNotificationService } from "@/infra/services/expoPushNotificationService";
import { MemoryPushNotificationService } from "@/infra/services/memoryPushNotificationService";
import type { IPushNotificationService } from "@/model/services/iPushNotificationService";

export const pushNotificationService: IPushNotificationService =
  process.env.NODE_ENV !== "test"
    ? new ExpoPushNotificationService(logger)
    : new MemoryPushNotificationService();

import { AsyncStoragePermissionAskDataSource } from "@/infra/datasources/asyncStoragePermissionAskDataSource";
import { MemoryPermissionAskDataSource } from "@/infra/datasources/memoryPermissionAskDataSource";
import type { IPermissionService } from "@/model/services/iPermissionService";
import type { IPermissionPromptUseCases } from "@/usecase/iPermissionPromptUseCases";
import { PermissionPromptUseCases } from "@/usecase/permissionPromptUseCases";

/** Permissão de notificação do aparelho vista pelo prompt da Spec 020 (o serviço do push já sabe consultar e pedir). */
const notificationsPermissionService: IPermissionService = {
  isGranted: () => pushNotificationService.getPermissions(),
  request: () => pushNotificationService.requestPermissions(),
};
export const notificationsPermissionPromptUseCases: IPermissionPromptUseCases = new PermissionPromptUseCases(
  notificationsPermissionService,
  process.env.NODE_ENV === "test"
    ? new MemoryPermissionAskDataSource()
    : new AsyncStoragePermissionAskDataSource("notifications"),
);

import { ExpoImagePickerService } from "@/infra/services/expoImagePickerService";
import { MemoryImagePickerService } from "@/infra/services/memoryImagePickerService";
import type { IImagePickerService } from "@/model/services/iImagePickerService";
import type { IListingPhotoUseCases } from "@/usecase/iListingPhotoUseCases";
import type { IProfilePhotoUseCases } from "@/usecase/iProfilePhotoUseCases";
import { ListingPhotoUseCases } from "@/usecase/listingPhotoUseCases";
import { ProfilePhotoUseCases } from "@/usecase/profilePhotoUseCases";

/** Foto de perfil pela câmera ou galeria (ADR 0065). */
export const imagePickerService: IImagePickerService =
  process.env.NODE_ENV !== "test" ? new ExpoImagePickerService() : new MemoryImagePickerService();

export const profilePhotoUseCases: IProfilePhotoUseCases = new ProfilePhotoUseCases(dataSources.photos);
export const listingPhotoUseCases: IListingPhotoUseCases = new ListingPhotoUseCases(dataSources.photos);

export const moderationUseCases: IModerationUseCases = new ModerationUseCases(dataSources.moderation);

export const storeReviewService: IStoreReviewService =
  process.env.NODE_ENV === "test" ? new MemoryStoreReviewService() : new ExpoStoreReviewService();

// Spec 126 / ADR 0098: fábricas de ViewModel. O ViewModel recebe as dependências por parâmetro e a
// composição fica aqui; a View chama a fábrica e nenhum arquivo de src/viewmodel/ importa o container.
import { useFavoriteButtonViewModel } from "@/viewmodel/useFavoriteButtonViewModel";
import { useFavoritesViewModel } from "@/viewmodel/useFavoritesViewModel";
import { useHomeViewModel } from "@/viewmodel/useHomeViewModel";
import { useSearchAlertsViewModel } from "@/viewmodel/useSearchAlertsViewModel";
import { useSearchViewModel } from "@/viewmodel/useSearchViewModel";
import { useWelcomeGateViewModel } from "@/viewmodel/useWelcomeGateViewModel";

/** Lote catálogo (T004): início, busca, favoritos e alertas. */
export const makeHomeViewModel = () => useHomeViewModel(bookUseCases, publicProfileUseCases);
export const makeSearchViewModel = (userId: string | null) =>
  useSearchViewModel(userId, bookUseCases, searchHistoryUseCases);
export const makeFavoritesViewModel = (userId: string | null) => useFavoritesViewModel(userId, favoriteUseCases);
export const makeFavoriteButtonViewModel = (bookId: string, userId: string | null) =>
  useFavoriteButtonViewModel(bookId, userId, favoriteUseCases);
export const makeSearchAlertsViewModel = (userId: string | null, initialQuery = "") =>
  useSearchAlertsViewModel(userId, initialQuery, searchAlertUseCases);
export const makeWelcomeGateViewModel = () => useWelcomeGateViewModel(onboardingUseCases);
export const makeAppUpdateViewModel = () => useAppUpdateViewModel(appUpdateUseCases);

import { useBookDetailViewModel } from "@/viewmodel/useBookDetailViewModel";
import { useCreateListingViewModel } from "@/viewmodel/useCreateListingViewModel";
import { useDraftsViewModel } from "@/viewmodel/useDraftsViewModel";
import { useEditListingViewModel } from "@/viewmodel/useEditListingViewModel";
import { useListingPhotoViewModel } from "@/viewmodel/useListingPhotoViewModel";
import { useManageListingViewModel } from "@/viewmodel/useManageListingViewModel";
import { useMyListingsViewModel } from "@/viewmodel/useMyListingsViewModel";
import { useOwnerListingsViewModel } from "@/viewmodel/useOwnerListingsViewModel";
import { type ProfileLookupTarget, usePublicProfileViewModel } from "@/viewmodel/usePublicProfileViewModel";
import { useSeboDirectoryViewModel, useVerifiedSeboIds } from "@/viewmodel/useSeboDirectoryViewModel";
import { useShareListingViewModel } from "@/viewmodel/useShareListingViewModel";

/** Lote anúncios (T005): criar, editar, gerenciar, rascunhos, detalhe, foto, estante, perfil público e compartilhamento. */
export const makeCreateListingViewModel = () =>
  useCreateListingViewModel(bookUseCases, rateLimiter, logger, bookMetadataService);
export const makeEditListingViewModel = (bookId: string, sessionUserId: string | null) =>
  useEditListingViewModel(bookId, sessionUserId, bookUseCases);
export const makeManageListingViewModel = (bookId: string, sessionUserId: string | null) =>
  useManageListingViewModel(bookId, sessionUserId, bookUseCases, bookRequestUseCases);
export const makeDraftsViewModel = (sessionUserId: string | null) => useDraftsViewModel(sessionUserId, bookUseCases);
export const makeBookDetailViewModel = (bookId: string, userId: string | null = null) =>
  useBookDetailViewModel(bookId, bookUseCases, favoriteUseCases, userId);
export const makeListingPhotoViewModel = (sessionUserId: string | null) =>
  useListingPhotoViewModel(sessionUserId, imagePickerService, listingPhotoUseCases);
function combineSubscriptions(...unsubscribers: Array<(() => void) | undefined>): () => void {
  return () => {
    for (const off of unsubscribers) {
      off?.();
    }
  };
}

/**
 * Assinaturas em tempo real estáveis (referência fixa de módulo): combinam a tabela direta
 * com `v2_notifications` para refletir mudanças de proposta, encontro e entrega instantaneamente.
 */
const subscribeRequestLive = (requestId: string, sessionUserId: string, onChange: () => void) =>
  combineSubscriptions(
    dataSources.requests.subscribeToRequest?.(requestId, onChange),
    notificationUseCases.subscribe?.(sessionUserId, onChange),
  );

const subscribeMeetingLive = (requestId: string, sessionUserId: string, onChange: () => void) =>
  combineSubscriptions(
    dataSources.meetings.subscribeToRequest?.(requestId, onChange),
    notificationUseCases.subscribe?.(sessionUserId, onChange),
  );

const subscribeDeliveryLive = (requestId: string, sessionUserId: string, onChange: () => void) =>
  combineSubscriptions(
    dataSources.deliveries.subscribeToRequest?.(requestId, onChange),
    notificationUseCases.subscribe?.(sessionUserId, onChange),
  );

const subscribeReceivedRequestsLive = (sessionUserId: string, onChange: () => void) =>
  combineSubscriptions(
    dataSources.requests.subscribeToAll?.(onChange),
    dataSources.deliveries.subscribeToAll?.(onChange),
    notificationUseCases.subscribe?.(sessionUserId, onChange),
  );

const subscribeMyListingsLive = (sessionUserId: string, onChange: () => void) =>
  combineSubscriptions(
    dataSources.requests.subscribeToAll?.(onChange),
    dataSources.deliveries.subscribeToAll?.(onChange),
    notificationUseCases.subscribe?.(sessionUserId, onChange),
  );

const subscribeUserMeetingsLive = (sessionUserId: string, onChange: () => void) =>
  combineSubscriptions(
    dataSources.meetings.subscribeToAll?.(onChange),
    notificationUseCases.subscribe?.(sessionUserId, onChange),
  );

export const makeMyListingsViewModel = (sessionUserId: string | null) =>
  useMyListingsViewModel(sessionUserId, bookUseCases, subscribeMyListingsLive);
export const makeOwnerListingsViewModel = (ownerId: string) =>
  useOwnerListingsViewModel(ownerId, bookUseCases);
export const makePublicProfileViewModel = (target: ProfileLookupTarget) =>
  usePublicProfileViewModel(target, publicProfileUseCases);
export const makeSeboDirectoryViewModel = () => useSeboDirectoryViewModel(publicProfileUseCases);
export const makeVerifiedSeboIds = () => useVerifiedSeboIds(publicProfileUseCases);
export const makeShareListingViewModel = () => useShareListingViewModel(shareUseCases);

import { useDeliveryStatus, useDeliveryViewModel } from "@/viewmodel/useDeliveryViewModel";
import { useMeetingViewModel } from "@/viewmodel/useMeetingViewModel";
import { useReceivedRequestsViewModel } from "@/viewmodel/useReceivedRequestsViewModel";
import { useRequestDetailViewModel } from "@/viewmodel/useRequestDetailViewModel";
import { useRequestNegotiationViewModel } from "@/viewmodel/useRequestNegotiationViewModel";
import { useScheduleMeetingViewModel } from "@/viewmodel/useScheduleMeetingViewModel";
import { useUserMeetingsViewModel } from "@/viewmodel/useUserMeetingsViewModel";

/** Lote pedidos, encontro e entrega (T006). */
export const makeRequestNegotiationViewModel = () => useRequestNegotiationViewModel(bookRequestUseCases);
export const makeReceivedRequestsViewModel = (sessionUserId: string | null) =>
  useReceivedRequestsViewModel(sessionUserId, bookRequestUseCases, subscribeReceivedRequestsLive);
export const makeRequestDetailViewModel = (requestId: string, sessionUserId: string | null) =>
  useRequestDetailViewModel(requestId, sessionUserId, bookRequestUseCases, subscribeRequestLive);
export const makeMeetingViewModel = (requestId: string, sessionUserId: string | null) =>
  useMeetingViewModel(requestId, sessionUserId, meetingUseCases, rateLimiter, logger, subscribeMeetingLive);
export const makeScheduleMeetingViewModel = (requestId: string, sessionUserId: string | null) =>
  useScheduleMeetingViewModel(requestId, sessionUserId, meetingUseCases, undefined, rateLimiter, logger);
export const makeUserMeetingsViewModel = (sessionUserId: string | null) =>
  useUserMeetingsViewModel(sessionUserId, meetingUseCases, subscribeUserMeetingsLive);
export const makeDeliveryViewModel = (requestId: string, sessionUserId: string | null) =>
  useDeliveryViewModel(requestId, sessionUserId, deliveryUseCases, undefined, subscribeDeliveryLive);
export const makeDeliveryStatus = (
  requestId: string,
  sessionUserId: string | null,
  refreshKey = 0,
) => useDeliveryStatus(requestId, sessionUserId, refreshKey, deliveryUseCases, subscribeDeliveryLive);

import { type ChatWithUserDeps, useChatWithUser } from "@/viewmodel/useChatWithUser";
import { type ConversationsDeps, useConversationsViewModel } from "@/viewmodel/useConversationsViewModel";
import { type NavigationBadgesDeps, useNavigationBadgesViewModel } from "@/viewmodel/useNavigationBadgesViewModel";
import { useNegotiationChatViewModel } from "@/viewmodel/useNegotiationChatViewModel";
import { useNegotiationRatingViewModel } from "@/viewmodel/useNegotiationRatingViewModel";
import { useNotificationPreferencesViewModel } from "@/viewmodel/useNotificationPreferencesViewModel";
import { useNotificationsViewModel } from "@/viewmodel/useNotificationsViewModel";
import { usePermissionPromptViewModel } from "@/viewmodel/usePermissionPromptViewModel";
import { usePushRegistration } from "@/viewmodel/usePushRegistration";
import { useReceivedRatingsViewModel } from "@/viewmodel/useReceivedRatingsViewModel";

const defaultConversationsDeps: ConversationsDeps = {
  listSentRequests: (id) => bookRequestUseCases.listSentRequests(id),
  listReceivedRequests: (id) => bookRequestUseCases.listReceivedRequests(id),
  getMessages: (requestId, sessionUserId) => negotiationMessageUseCases.getMessages(requestId, sessionUserId),
  getLatestMessages: dataSources.messages.getLatestMessagesByRequestIds
    ? (requestIds) => dataSources.messages.getLatestMessagesByRequestIds!(requestIds)
    : undefined,
  hideConversation: (requestId, userId) => negotiationMessageUseCases.hideConversation(requestId, userId),
  listHiddenConversations: (userId) => negotiationMessageUseCases.listHiddenConversations(userId),
  cancelRequest: (requestId, userId) => bookRequestUseCases.cancelRequest(requestId, userId),
  getProfile: async (userId) => {
    const profile = await dataSources.profiles.findById(userId);
    return { name: profile?.name ?? null, photoUrl: profile?.photoUrl ?? null };
  },
  subscribe: (sessionUserId, onChange) =>
    combineSubscriptions(
      negotiationMessageUseCases.subscribeToAllMessages(() => onChange()),
      dataSources.requests.subscribeToAll?.(onChange),
      dataSources.deliveries.subscribeToAll?.(onChange),
      notificationUseCases.subscribe?.(sessionUserId, onChange),
    ),
};

const defaultChatWithUserDeps: ChatWithUserDeps = {
  listSentRequests: (id) => bookRequestUseCases.listSentRequests(id),
  listReceivedRequests: (id) => bookRequestUseCases.listReceivedRequests(id),
};

const defaultNavigationBadgesDeps: NavigationBadgesDeps = {
  listReceivedRequests: (id) => bookRequestUseCases.listReceivedRequests(id),
  subscribe: (id, onChange) =>
    combineSubscriptions(
      dataSources.requests.subscribeToAll?.(onChange),
      notificationUseCases.subscribe?.(id, onChange),
    ),
};

/** Lote conversas e notificações (T007). */
export const makeNegotiationChatViewModel = (requestId: string, sessionUserId: string) =>
  useNegotiationChatViewModel(requestId, sessionUserId, negotiationMessageUseCases);
export const makeConversationsViewModel = (sessionUserId: string | null) =>
  useConversationsViewModel(sessionUserId, defaultConversationsDeps);
export const makeChatWithUser = (
  sessionUserId: string | null,
  userId: string,
  onOpenChat: (requestId: string) => void,
) => useChatWithUser(sessionUserId, userId, onOpenChat, defaultChatWithUserDeps);
export const makeNegotiationRatingViewModel = (
  requestId: string,
  sessionUserId: string | null,
  ratedUserId: string,
) => useNegotiationRatingViewModel(requestId, sessionUserId, ratedUserId, ratingUseCases, storeReviewService);
export const makeNavigationBadgesViewModel = (sessionUserId: string | null, refreshKey: string) =>
  useNavigationBadgesViewModel(sessionUserId, refreshKey, defaultNavigationBadgesDeps);
export const makeNotificationsViewModel = (sessionUserId: string | null, includeMeetings = false) =>
  useNotificationsViewModel(
    sessionUserId,
    notificationUseCases,
    pushNotificationService,
    includeMeetings ? meetingUseCases : undefined,
  );
export const makeNotificationPreferencesViewModel = (sessionUserId: string | null) =>
  useNotificationPreferencesViewModel(sessionUserId, userPreferencesUseCases);
export const makePushRegistration = (
  sessionUserId: string | null,
  onOpenRoute: (route: string) => void,
  permissionReady: boolean,
) =>
  usePushRegistration(sessionUserId, onOpenRoute, pushNotificationService, userPreferencesUseCases, permissionReady);
/** Prompt de permissão de notificação (Spec 020): explica o motivo antes do aviso nativo, uma vez por aparelho. */
export const makeNotificationsPromptViewModel = () =>
  usePermissionPromptViewModel(notificationsPermissionPromptUseCases);
const subscribeReceivedRatingsLive = (sessionUserId: string, onChange: () => void) =>
  notificationUseCases.subscribe?.(sessionUserId, onChange) ?? (() => {});

export const makeReceivedRatingsViewModel = (sessionUserId: string | null) =>
  useReceivedRatingsViewModel(sessionUserId, ratingUseCases, subscribeReceivedRatingsLive);

import { startErrorReporting } from "@/viewmodel/errorReporting";
import { useAuthViewModel } from "@/viewmodel/useAuthViewModel";
import { useBetaSignupViewModel } from "@/viewmodel/useBetaSignupViewModel";
import { useBlockedUsersViewModel } from "@/viewmodel/useBlockedUsersViewModel";
import { useDeleteAccountViewModel } from "@/viewmodel/useDeleteAccountViewModel";
import { useInviteFriendsViewModel } from "@/viewmodel/useInviteFriendsViewModel";
import { useIsModerator, useModerationViewModel } from "@/viewmodel/useModerationViewModel";
import { useNetworkStatus } from "@/viewmodel/useNetworkStatus";
import { useProfilePhotoViewModel } from "@/viewmodel/useProfilePhotoViewModel";
import { type ProfileSafetyDeps, useProfileSafetyViewModel } from "@/viewmodel/useProfileSafetyViewModel";
import { useProfileViewModel } from "@/viewmodel/useProfileViewModel";
import { type UsePwaViewModelOptions, usePwaViewModel } from "@/viewmodel/usePwaViewModel";
import { useReportListingViewModel } from "@/viewmodel/useReportListingViewModel";
import { useReportUserViewModel } from "@/viewmodel/useReportUserViewModel";
import { useResetPasswordViewModel } from "@/viewmodel/useResetPasswordViewModel";
import { useSettingsViewModel } from "@/viewmodel/useSettingsViewModel";
import { useUserPreferencesViewModel } from "@/viewmodel/useUserPreferencesViewModel";

const defaultProfileSafetyDeps: ProfileSafetyDeps = {
  blockUser: (sessionUserId, targetUserId) => blockedUserUseCases.blockUser(sessionUserId, targetUserId),
  listBooks: () => bookUseCases.listBooks(),
};

/** Lote conta, preferências, moderação e relatórios (T008). */
export const makeStartErrorReporting = (reporter: IErrorReporter = errorReporter) =>
  startErrorReporting(reporter);
export const makeAuthViewModel = () => useAuthViewModel(authUseCases, rateLimiter, logger);
export const makeBetaSignupViewModel = () => useBetaSignupViewModel(betaSignupUseCases);
export const makeBlockedUsersViewModel = (sessionUserId: string | null) =>
  useBlockedUsersViewModel(sessionUserId, blockedUserUseCases);
export const makeDeleteAccountViewModel = () =>
  useDeleteAccountViewModel(authUseCases, searchHistoryUseCases, userDataExportUseCases, fileDownloadService);
export const makeInviteFriendsViewModel = () => useInviteFriendsViewModel(shareUseCases);
export const makeModerationViewModel = (sessionUserId: string | null) =>
  useModerationViewModel(sessionUserId, moderationUseCases);
export const makeIsModerator = (sessionUserId: string | null) =>
  useIsModerator(sessionUserId, moderationUseCases);
export const makeNetworkStatus = () => useNetworkStatus(networkStatusDataSource);
export const makeProfilePhotoViewModel = (sessionUserId: string | null) =>
  useProfilePhotoViewModel(sessionUserId, imagePickerService, profilePhotoUseCases);
export const makeProfileSafetyViewModel = (sessionUserId: string | null, targetUserId: string) =>
  useProfileSafetyViewModel(sessionUserId, targetUserId, defaultProfileSafetyDeps);
export const makeProfileViewModel = (userId: string | null) =>
  useProfileViewModel(userId, publicProfileUseCases);
export const makePwaViewModel = (options: Partial<UsePwaViewModelOptions> = {}) =>
  usePwaViewModel({ pwaService: options.pwaService ?? pwaService, autoRegister: options.autoRegister });
export const makeReportListingViewModel = () =>
  useReportListingViewModel(reportUseCases, rateLimiter, logger);
export const makeReportUserViewModel = () => useReportUserViewModel(reportUseCases, rateLimiter);
export const makeResetPasswordViewModel = () => useResetPasswordViewModel(authUseCases);
export const makeSettingsViewModel = () =>
  useSettingsViewModel(localCacheUseCases, searchHistoryUseCases);
export const makeUserPreferencesViewModel = (userId: string | null) =>
  useUserPreferencesViewModel(userId, userPreferencesUseCases);
