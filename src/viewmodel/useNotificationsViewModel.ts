import { useCallback, useEffect, useRef, useState } from "react";
import { Platform } from "react-native";
import type { Meeting } from "@/model/entities/meeting";
import type { IMeetingUseCases } from "@/usecase/iMeetingUseCases";
import { meetingNotificationRequestId } from "@/viewmodel/meetingNotifications";
import type { AppNotification } from "@/model/entities/notification";
import type { IPushNotificationService } from "@/model/services/iPushNotificationService";
import { DomainError } from "@/model/errors";
import type { INotificationUseCases } from "@/usecase/iNotificationUseCases";
import { registerSessionMemoryCache } from "@/viewmodel/sessionCacheRegistry";
import { useAppForegroundRefresh } from "@/viewmodel/useRealtimeSync";

export type NotificationFilter = "all" | "unread";

export type NotificationsState = {
  notifications: readonly AppNotification[];
  meetingsByRequest?: ReadonlyMap<string, Meeting>;
  filteredNotifications: readonly AppNotification[];
  loading: boolean;
  error: string | null;
  /** Falha de uma ação (marcar, excluir, limpar); não substitui a lista carregada. */
  actionError: string | null;
  filter: NotificationFilter;
  unreadCount: number;
  /** Permissão de notificações concedida no aparelho (Spec 111). null se ainda não checada/web. */
  systemPermissionGranted: boolean | null;
};

export type NotificationsActions = {
  reload: () => Promise<void>;
  /** Recarrega sem esconder a lista (puxar para atualizar). */
  refresh: () => Promise<void>;
  markAsRead: (notificationId: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
  deleteNotification: (notificationId: string) => Promise<void>;
  clearAll: () => Promise<void>;
  clearRead: () => Promise<void>;
  clearActionError: () => void;
  setFilter: (filter: NotificationFilter) => void;
};

const notificationListeners = new Map<string, Set<(items: readonly AppNotification[]) => void>>();

class SharedNotificationsCache extends Map<string, readonly AppNotification[]> {
  override set(userId: string, items: readonly AppNotification[]) {
    super.set(userId, items);
    notificationListeners.get(userId)?.forEach((listener) => listener(items));
    return this;
  }
}

const sessionNotificationsCache = new SharedNotificationsCache();

registerSessionMemoryCache(() => {
  sessionNotificationsCache.clear();
});

export function clearSessionNotificationsCache(userId?: string): void {
  if (userId) {
    sessionNotificationsCache.delete(userId);
  } else {
    sessionNotificationsCache.clear();
  }
}

export function useNotificationsViewModel(
  sessionUserId: string | null,
  useCases: INotificationUseCases,
  push: IPushNotificationService,
  meetings?: Pick<IMeetingUseCases, "getUserMeetingHistory">,
): [NotificationsState, NotificationsActions] {
  const isTest = process.env.NODE_ENV === "test";
  const initialCached =
    !isTest && sessionUserId ? (sessionNotificationsCache.get(sessionUserId) ?? null) : null;
  const [notifications, setNotifications] = useState<readonly AppNotification[]>(
    initialCached ?? [],
  );
  const [meetingSnapshot, setMeetingSnapshot] = useState<{
    userId: string;
    items: ReadonlyMap<string, Meeting>;
  } | null>(null);
  const [loading, setLoading] = useState(initialCached === null);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [filter, setFilter] = useState<NotificationFilter>("all");
  const [systemPermissionGranted, setSystemPermissionGranted] = useState<boolean | null>(null);

  const active = useRef(false);
  const request = useRef(0);
  const notificationsRef = useRef<readonly AppNotification[]>(notifications);
  notificationsRef.current = notifications;

  useEffect(() => {
    if (!sessionUserId || isTest) return;
    const listener = (items: readonly AppNotification[]) => setNotifications(items);
    const listeners = notificationListeners.get(sessionUserId) ?? new Set();
    listeners.add(listener);
    notificationListeners.set(sessionUserId, listeners);
    return () => {
      listeners.delete(listener);
      if (listeners.size === 0) notificationListeners.delete(sessionUserId);
    };
  }, [sessionUserId, isTest]);

  useEffect(() => {
    let isMounted = true;
    void push
      .getPermissions()
      .then((granted) => {
        if (isMounted) setSystemPermissionGranted(granted);
      })
      .catch(() => {
        if (isMounted) setSystemPermissionGranted(null);
      });
    return () => {
      isMounted = false;
    };
  }, [push]);

  const load = useCallback(async (silent: boolean) => {
    if (!sessionUserId) {
      setNotifications([]);
      setLoading(false);
      setError(null);
      return;
    }
    const current = ++request.current;
    if (!silent) {
      setLoading((prevLoading) => prevLoading || (!isTest && !sessionNotificationsCache.has(sessionUserId)));
      setError(null);
    }
    try {
      const items = await useCases.listNotifications(sessionUserId);
      if (!isTest && sessionUserId) sessionNotificationsCache.set(sessionUserId, items);
      if (active.current && current === request.current) {
        setNotifications(items);
        setLoading(false);
      }
      if (!meetings) return;
      const ids = new Set(items.map(meetingNotificationRequestId).filter((id) => id !== undefined));
      // O histórico vem ordenado da criação mais recente para a mais antiga.
      const history = ids.size > 0
        ? await meetings.getUserMeetingHistory(sessionUserId).catch(() => [])
        : [];
      if (active.current && current === request.current) {
        const latest = new Map<string, Meeting>();
        for (const meeting of history) {
          if (ids.has(meeting.requestId) && !latest.has(meeting.requestId)) {
            latest.set(meeting.requestId, meeting);
          }
        }
        setMeetingSnapshot({ userId: sessionUserId, items: latest });
      }
    } catch (err) {
      if (active.current && current === request.current) {
        setLoading(false);
        setError(
          err instanceof DomainError
            ? err.message
            : "Não foi possível carregar as notificações. Tente novamente.",
        );
      }
    }
  }, [sessionUserId, useCases, meetings]);

  const reload = useCallback(() => load(false), [load]);
  const refresh = useCallback(() => load(true), [load]);

  useEffect(() => {
    active.current = true;
    void reload();
    return () => {
      active.current = false;
    };
  }, [reload]);

  // Tempo real (Spec 086): notificação nova ou alterada recarrega a lista sem piscar o carregamento
  useEffect(() => {
    if (!sessionUserId || !useCases.subscribe) return;
    return useCases.subscribe(sessionUserId, () => void load(true));
  }, [sessionUserId, useCases, load]);

  useAppForegroundRefresh(() => {
    void load(true);
  }, Boolean(sessionUserId));

  const markAsRead = useCallback(
    async (notificationId: string) => {
      const previous = notificationsRef.current;
      const optimistic = previous.map((item) =>
        item.id === notificationId ? { ...item, read: true } : item,
      );
      if (!isTest && sessionUserId) sessionNotificationsCache.set(sessionUserId, optimistic);
      setActionError(null);
      setNotifications(optimistic);
      try {
        await useCases.markAsRead(sessionUserId, notificationId);
      } catch (err) {
        if (!isTest && sessionUserId) sessionNotificationsCache.set(sessionUserId, previous);
        setNotifications(previous);
        setActionError(
          err instanceof DomainError
            ? err.message
            : "Não foi possível marcar a notificação como lida.",
        );
      }
    },
    [sessionUserId, useCases, isTest],
  );

  const markAllAsRead = useCallback(async () => {
    const previous = notificationsRef.current;
    const optimistic = previous.map((item) => ({ ...item, read: true }));
    if (!isTest && sessionUserId) sessionNotificationsCache.set(sessionUserId, optimistic);
    setActionError(null);
    setNotifications(optimistic);
    try {
      await useCases.markAllAsRead(sessionUserId);
    } catch (err) {
      if (!isTest && sessionUserId) sessionNotificationsCache.set(sessionUserId, previous);
      setNotifications(previous);
      setActionError(
        err instanceof DomainError
          ? err.message
          : "Não foi possível marcar todas as notificações como lidas.",
      );
    }
  }, [sessionUserId, useCases, isTest]);

  const deleteNotification = useCallback(
    async (notificationId: string) => {
      const previous = notificationsRef.current;
      const optimistic = previous.filter((item) => item.id !== notificationId);
      if (!isTest && sessionUserId) sessionNotificationsCache.set(sessionUserId, optimistic);
      setActionError(null);
      setNotifications(optimistic);
      try {
        await useCases.deleteNotification(sessionUserId, notificationId);
      } catch (err) {
        if (!isTest && sessionUserId) sessionNotificationsCache.set(sessionUserId, previous);
        setNotifications(previous);
        setActionError(
          err instanceof DomainError
            ? err.message
            : "Não foi possível excluir a notificação.",
        );
      }
    },
    [sessionUserId, useCases, isTest],
  );

  const clearAll = useCallback(async () => {
    const previous = notificationsRef.current;
    if (!isTest && sessionUserId) sessionNotificationsCache.set(sessionUserId, []);
    setActionError(null);
    setNotifications([]);
    try {
      await useCases.clearAll(sessionUserId);
    } catch (err) {
      if (!isTest && sessionUserId) sessionNotificationsCache.set(sessionUserId, previous);
      setNotifications(previous);
      setActionError(
        err instanceof DomainError
          ? err.message
          : "Não foi possível limpar as notificações.",
      );
    }
  }, [sessionUserId, useCases, isTest]);

  const clearRead = useCallback(async () => {
    const previous = notificationsRef.current;
    const optimistic = previous.filter((item) => !item.read);
    if (!isTest && sessionUserId) sessionNotificationsCache.set(sessionUserId, optimistic);
    setActionError(null);
    setNotifications(optimistic);
    try {
      await useCases.clearRead(sessionUserId);
    } catch (err) {
      if (!isTest && sessionUserId) sessionNotificationsCache.set(sessionUserId, previous);
      setNotifications(previous);
      setActionError(
        err instanceof DomainError
          ? err.message
          : "Não foi possível limpar as notificações lidas.",
      );
    }
  }, [sessionUserId, useCases, isTest]);

  const clearActionError = useCallback(() => {
    setActionError(null);
  }, []);

  const unreadCount = notifications.filter((n) => !n.read).length;
  const filteredNotifications =
    filter === "unread" ? notifications.filter((n) => !n.read) : notifications;

  // Selo do app acompanha as não lidas (Spec 099): zera ao entrar sem sessão e ao ler tudo.
  useEffect(() => {
    if (!sessionUserId) {
      void push.setBadgeCount(0);
      return;
    }
    if (Platform.OS === "ios" && (loading || error)) return;
    void push.setBadgeCount(unreadCount);
  }, [sessionUserId, unreadCount, push, loading, error]);

  return [
    {
      notifications,
      meetingsByRequest: meetingSnapshot?.userId === sessionUserId ? meetingSnapshot?.items : undefined,
      filteredNotifications,
      loading,
      error,
      actionError,
      filter,
      unreadCount,
      systemPermissionGranted,
    },
    {
      reload,
      refresh,
      markAsRead,
      markAllAsRead,
      deleteNotification,
      clearAll,
      clearRead,
      clearActionError,
      setFilter,
    },
  ];
}
