import { BUCKET_NAME } from "@/infra/datasources/supabasePhotoStorageDataSource";
import { Platform } from "react-native";
import type { IAuthDataSource } from "@/model/datasources/iAuthDataSource";
import type { INetworkStatusDataSource } from "@/model/datasources/iNetworkStatusDataSource";
import type { User } from "@/model/entities/user";
import { AuthError, EmailAlreadyRegisteredError, ExpiredLinkError } from "@/model/errors";
import { MIN_PASSWORD_LENGTH } from "@/model/validators/authValidator";
import type { SupabaseAppClient } from "@/infra/supabaseClient";
import type { INativeGoogleSignIn } from "@/model/services/iNativeGoogleSignIn";
import type { IWebPushService } from "@/model/services/iWebPushService";

/** Mensagens e limites de tempo para proteção contra requisições travadas sem internet. */
export const AUTH_NETWORK_ERROR_MESSAGE = "Sem conexão com a internet. Verifique sua rede e tente novamente.";
export const AUTH_TIMEOUT_ERROR_MESSAGE = "Tempo limite de conexão esgotado. Verifique sua internet e tente novamente.";
export const AUTH_REQUEST_TIMEOUT_MS = 15_000;

function isNetworkError(error: unknown): boolean {
  if (!error) return false;
  const msg = String(
    (error && typeof error === "object" && "message" in error ? (error as { message?: unknown }).message : "") ||
      error,
  ).toLowerCase();
  const name = String(
    (error && typeof error === "object" && "name" in error ? (error as { name?: unknown }).name : "") || "",
  ).toLowerCase();
  return (
    name.includes("abort") ||
    name.includes("timeout") ||
    msg.includes("network request failed") ||
    msg.includes("failed to fetch") ||
    msg.includes("fetch failed") ||
    msg.includes("networkerror") ||
    msg.includes("network error") ||
    msg.includes("connection refused") ||
    msg.includes("timeout") ||
    msg.includes("econnrefused") ||
    msg.includes("ehostunreach") ||
    msg.includes("enotfound")
  );
}

async function withAuthTimeout<T>(
  promise: Promise<T>,
  ms = AUTH_REQUEST_TIMEOUT_MS,
  timeoutMessage = AUTH_TIMEOUT_ERROR_MESSAGE,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new AuthError(timeoutMessage)), ms);
  });
  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Nome informado no cadastro, guardado em `user_metadata.full_name` (ver Spec 030). */
function readFullName(user: { user_metadata?: Record<string, unknown> | null }): string | undefined {
  const value = user.user_metadata?.full_name;
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : undefined;
}

function translateSupabaseAuthError(error: { message?: string; status?: number; code?: string }): {
  isEmailRegistered: boolean;
  message: string;
} {
  if (isNetworkError(error)) {
    return {
      isEmailRegistered: false,
      message: AUTH_NETWORK_ERROR_MESSAGE,
    };
  }

  const code = (error.code ?? "").toLowerCase();
  const msg = (error.message ?? "").toLowerCase();
  const status = error.status;

  if (
    code === "user_already_exists" ||
    msg.includes("already registered") ||
    msg.includes("already exists") ||
    msg.includes("user already registered")
  ) {
    return {
      isEmailRegistered: true,
      message: "Este e-mail já está cadastrado. Entre com sua senha.",
    };
  }

  if (
    status === 429 ||
    code === "over_email_send_rate_limit" ||
    code === "over_request_rate_limit" ||
    msg.includes("security purposes") ||
    msg.includes("rate limit")
  ) {
    return {
      isEmailRegistered: false,
      message: "Muitas tentativas em pouco tempo. Aguarde alguns instantes antes de tentar novamente.",
    };
  }

  if (code === "weak_password" || msg.includes("password should be at least")) {
    return {
      isEmailRegistered: false,
      message: `A senha deve conter no mínimo ${MIN_PASSWORD_LENGTH} caracteres.`,
    };
  }

  if (code === "signup_disabled" || msg.includes("signups not allowed")) {
    return {
      isEmailRegistered: false,
      message: "Novos cadastros estão temporariamente indisponíveis.",
    };
  }

  if (msg.includes("invalid format") || msg.includes("valid email") || msg.includes("unable to validate email")) {
    return {
      isEmailRegistered: false,
      message: "Informe um endereço de e-mail válido.",
    };
  }

  return {
    isEmailRegistered: false,
    message:
      error.message && error.message !== "interno"
        ? error.message
        : "Não foi possível criar a conta. Tente novamente.",
  };
}

export class SupabaseAuthDataSource implements IAuthDataSource {
  constructor(
    private readonly client: SupabaseAppClient,
    private readonly recoveryRedirectUrl: string,
    private readonly nativeGoogle?: INativeGoogleSignIn,
    private readonly webPush?: IWebPushService,
    private readonly network?: INetworkStatusDataSource,
  ) {}

  async signUp(email: string, password: string, name: string): Promise<User> {
    try {
      const { data, error } = await withAuthTimeout(
        this.client.auth.signUp({
          email,
          password,
          options: { data: { full_name: name } },
        }),
      );
      if (error) {
        if (typeof __DEV__ !== "undefined" && __DEV__) {
          console.warn("[SupabaseAuthDataSource.signUp] Erro retornado pelo Supabase:", {
            message: error.message,
            status: error.status,
            code: error.code,
          });
        }
        const translated = translateSupabaseAuthError(error);
        if (translated.isEmailRegistered) {
          throw new EmailAlreadyRegisteredError(translated.message);
        }
        throw new AuthError(translated.message);
      }
      if (!data.user?.email) {
        throw new AuthError("Não foi possível criar a conta. Tente novamente.");
      }
      /**
       * Supabase responde com sucesso (sem erro) e `identities: []` quando o e-mail já está
       * cadastrado e confirmado — nenhuma conta nova é criada nem e-mail é enviado. Sem esta
       * checagem, a pessoa via a tela como se a conta tivesse sido criada (Issue #97).
       */
      if (data.user.identities?.length === 0) {
        throw new EmailAlreadyRegisteredError("Este e-mail já está cadastrado. Entre com sua senha.");
      }
      return { id: data.user.id, email: data.user.email, name: readFullName(data.user) ?? name };
    } catch (error) {
      if (error instanceof EmailAlreadyRegisteredError || error instanceof AuthError) {
        throw error;
      }
      if (isNetworkError(error)) {
        throw new AuthError(AUTH_NETWORK_ERROR_MESSAGE);
      }
      throw error;
    }
  }

  async signIn(email: string, password: string): Promise<User> {
    try {
      const { data, error } = await withAuthTimeout(
        this.client.auth.signInWithPassword({ email, password }),
      );
      if (error || !data.user?.email) {
        if (error) {
          if (typeof __DEV__ !== "undefined" && __DEV__) {
            console.warn("[SupabaseAuthDataSource.signIn] Erro retornado pelo Supabase:", {
              message: error.message,
              status: error.status,
              code: error.code,
            });
          }
          if (isNetworkError(error)) {
            throw new AuthError(AUTH_NETWORK_ERROR_MESSAGE);
          }
          const msg = (error.message ?? "").toLowerCase();
          if (msg.includes("email not confirmed")) {
            throw new AuthError("Confirme seu e-mail antes de entrar. Verifique sua caixa de entrada.");
          }
          if (error.status === 429 || msg.includes("security purposes") || msg.includes("rate limit")) {
            throw new AuthError("Muitas tentativas em pouco tempo. Aguarde alguns instantes antes de tentar novamente.");
          }
        }
        throw new AuthError("Credenciais inválidas ou conta ainda não confirmada.");
      }
      return { id: data.user.id, email: data.user.email, name: readFullName(data.user) };
    } catch (error) {
      if (error instanceof AuthError) {
        throw error;
      }
      if (isNetworkError(error)) {
        throw new AuthError(AUTH_NETWORK_ERROR_MESSAGE);
      }
      throw error;
    }
  }

  async signInWithGoogle(): Promise<User> {
    // Nativo com cliente configurado (Spec 106): seletor de contas do Android, sem navegador.
    if (Platform.OS !== "web" && this.nativeGoogle?.isAvailable()) {
      try {
        return await this.signInWithNativeGoogle(this.nativeGoogle);
      } catch (error) {
        // Se o Google Play Services não estiver disponível (ex.: Waydroid, AOSP ou aparelhos sem GMS),
        // faz o fallback suave para o OAuth via navegador em vez de bloquear o login.
        const isPlayServicesUnavailable =
          error instanceof AuthError && error.message.includes("Google Play Services");
        if (!isPlayServicesUnavailable) {
          throw error;
        }
      }
    }

    const authClient = this.client.auth as unknown as {
      signInWithOAuth?: (params: {
        provider: "google";
        options?: { redirectTo?: string; skipBrowserRedirect?: boolean };
      }) => Promise<{ data: { url: string | null } | null; error: Error | null }>;
    };

    if (typeof authClient.signInWithOAuth !== "function") {
      throw new AuthError("Login com Google indisponível no cliente atual.");
    }

    // Web: o navegador vai ao Google e volta para /auth/callback, que cria a sessão.
    if (Platform.OS === "web") {
      const origin = typeof window !== "undefined" && window.location?.origin ? window.location.origin : "http://localhost:8081";
      const { data, error } = await authClient.signInWithOAuth({
        provider: "google",
        options: { redirectTo: `${origin}/auth/callback`, skipBrowserRedirect: true },
      });
      if (error || !data?.url) throw new AuthError("Não foi possível autenticar com o Google. Tente novamente.");
      if (typeof window !== "undefined") window.location.href = data.url;
      const current = await this.currentUser();
      return current ?? { id: "pending", email: "", name: "Usuário Google" };
    }

    // Nativo (Spec 085): a sessão de autenticação do expo-web-browser abre o Google e devolve a URL de
    // retorno, em vez de deixar o login terminar no Chrome (no site).
    const redirectTo = await nativeAuthRedirect();
    const { data, error } = await authClient.signInWithOAuth({
      provider: "google",
      options: { redirectTo, skipBrowserRedirect: true },
    });
    if (error || !data?.url) {
      throw new AuthError("Não foi possível autenticar com o Google. Tente novamente.");
    }

    const WebBrowser = await import("expo-web-browser");
    if (Platform.OS === "android" && typeof WebBrowser.warmUpAsync === "function") {
      try {
        await WebBrowser.warmUpAsync();
      } catch {
        // Ignora se o dispositivo ou navegador padrão não suportar Custom Tabs
      }
    }
    const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo, {
      createTask: false,
    });
    if (result.type !== "success" || !("url" in result)) {
      if (typeof __DEV__ !== "undefined" && __DEV__) {
        console.warn(`[SupabaseAuthDataSource.signInWithGoogle] Sessão não concluída: ${JSON.stringify(result)} (retorno esperado: ${redirectTo})`);
      }
      throw new AuthError("Login com Google cancelado.");
    }
    return this.setSessionFromUrl(result.url);
  }

  private async signInWithNativeGoogle(nativeGoogle: INativeGoogleSignIn): Promise<User> {
    const idToken = await nativeGoogle.getIdToken();
    if (!idToken) throw new AuthError("Login com Google cancelado.");
    const { data, error } = await this.client.auth.signInWithIdToken({ provider: "google", token: idToken });
    if (error || !data.user) {
      throw new AuthError("Não foi possível autenticar com o Google. Tente novamente.");
    }
    return { id: data.user.id, email: data.user.email ?? "", name: readFullName(data.user) };
  }

  async signInWithApple(): Promise<User | null> {
    if (Platform.OS !== "ios") throw new AuthError("Login com a Apple indisponível.");
    const [apple, crypto] = await Promise.all([import("expo-apple-authentication"), import("expo-crypto")]);
    const nonce = crypto.randomUUID();
    const hashedNonce = await crypto.digestStringAsync(crypto.CryptoDigestAlgorithm.SHA256, nonce);
    try {
      const credential = await apple.signInAsync({
        nonce: hashedNonce,
        requestedScopes: [apple.AppleAuthenticationScope.FULL_NAME, apple.AppleAuthenticationScope.EMAIL],
      });
      if (!credential.identityToken) throw new AuthError("A Apple não enviou uma credencial válida.");
      const { data, error } = await withAuthTimeout(this.client.auth.signInWithIdToken({
        provider: "apple",
        token: credential.identityToken,
        nonce,
      }));
      if (error || !data.user) {
        if (isNetworkError(error)) throw new AuthError(AUTH_NETWORK_ERROR_MESSAGE);
        throw new AuthError("Não foi possível autenticar com a Apple. Tente novamente.");
      }

      const name = [credential.fullName?.givenName, credential.fullName?.familyName].filter(Boolean).join(" ").trim();
      if (name && !readFullName(data.user)) {
        // A Apple só entrega o nome na primeira autorização. A sessão já é válida mesmo se a atualização falhar.
        await withAuthTimeout(this.client.auth.updateUser({ data: { full_name: name } })).catch(() => undefined);
      }
      return { id: data.user.id, email: data.user.email ?? "", name: readFullName(data.user) ?? (name || undefined) };
    } catch (error) {
      if (typeof error === "object" && error && "code" in error && error.code === "ERR_REQUEST_CANCELED") return null;
      if (error instanceof AuthError) throw error;
      if (isNetworkError(error)) throw new AuthError(AUTH_NETWORK_ERROR_MESSAGE);
      throw new AuthError("Não foi possível autenticar com a Apple. Tente novamente.");
    }
  }

  async setSessionFromUrl(url: string): Promise<User> {
    try {
      const parsed = new URL(url);
      const query = new URLSearchParams(parsed.search);
      const hash = new URLSearchParams(parsed.hash.replace(/^#/, ""));
      const code = query.get("code");
      // Tokens crus só no fragmento (#), que o Supabase usa; na query eles vazam em logs e links montados.
      const accessToken = hash.get("access_token");
      const refreshToken = hash.get("refresh_token");

      // O provedor também devolve a recusa sem credenciais (ex.: `#error=access_denied&error_code=otp_expired`).
      const providerError = hash.get("error") ?? query.get("error") ?? hash.get("error_code") ?? query.get("error_code");
      if (providerError) {
        const expired = [hash, query].some((params) =>
          `${params.get("error_code") ?? ""} ${params.get("error_description") ?? ""}`.toLowerCase().includes("expired"),
        );
        if (expired) throw new ExpiredLinkError("O link de acesso expirou ou já foi usado. Solicite um novo.");
        throw new AuthError("Não foi possível concluir o login com o provedor. Tente novamente.");
      }

      if (code) {
        const { data, error } = await this.client.auth.exchangeCodeForSession(code);
        if (error || !data.user?.email) throw new AuthError("Falha ao autenticar com o código recebido.");
        return { id: data.user.id, email: data.user.email, name: readFullName(data.user) };
      }

      if (Platform.OS !== "web" && accessToken && refreshToken) {
        // Um link montado por terceiros não pode trocar a conta de quem já está logado (login forçado).
        const { data: atual } = await this.client.auth.getSession();
        const usuarioAtual = atual.session?.user?.id;
        if (usuarioAtual && usuarioAtual !== tokenSubject(accessToken)) {
          throw new AuthError("Você já está conectado com outra conta. Saia antes de usar este link.");
        }
        const { data, error } = await this.client.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        });
        if (error || !data.user?.email) throw new AuthError("Falha ao restaurar sessão.");
        return { id: data.user.id, email: data.user.email, name: readFullName(data.user) };
      }

      throw new AuthError("URL de autenticação não contém tokens válidos.");
    } catch (error) {
      if (error instanceof AuthError) throw error;
      throw new AuthError("Não foi possível processar o retorno de autenticação.");
    }
  }

  async signOut(): Promise<void> {
    const isOnline = await this.network?.isOnline().catch(() => true);
    if (isOnline === false) {
      throw new AuthError("Conecte-se à internet para sair da conta.");
    }
    if (Platform.OS === "web" && this.webPush) {
      await withAuthTimeout(this.webPush.disable(), 2000).catch(() => undefined);
    }
    const { error } = await this.client.auth.signOut();
    if (error) {
      // O GoTrueClient remove a sessão do AsyncStorage mesmo quando a revogação HTTP falha por rede;
      // concluir a saída local evita o estado inconsistente entre memória e armazenamento.
      if (isNetworkError(error)) {
        await this.nativeGoogle?.signOut();
        return;
      }
      throw new AuthError("Não foi possível sair. Tente novamente.");
    }
    await this.nativeGoogle?.signOut();
  }

  async currentUser(): Promise<User | null> {
    try {
      const { data, error } = await withAuthTimeout(this.client.auth.getSession(), 3500);
      if (error) return null;
      const user = data.session?.user;
      return user?.email ? { id: user.id, email: user.email, name: readFullName(user) } : null;
    } catch {
      return null;
    }
  }

  async requestPasswordReset(email: string): Promise<void> {
    try {
      const { error } = await withAuthTimeout(
        this.client.auth.resetPasswordForEmail(email, {
          redirectTo: this.recoveryRedirectUrl,
        }),
      );
      if (error) {
        if (isNetworkError(error)) {
          throw new AuthError(AUTH_NETWORK_ERROR_MESSAGE);
        }
        throw new AuthError("Não foi possível solicitar a recuperação. Tente novamente.");
      }
    } catch (error) {
      if (error instanceof AuthError) throw error;
      if (isNetworkError(error)) throw new AuthError(AUTH_NETWORK_ERROR_MESSAGE);
      throw error;
    }
  }

  async completePasswordReset(link: string | null, newPassword: string): Promise<void> {
    if (!link) throw new ExpiredLinkError("Link de recuperação inválido ou expirado.");
    try {
      const parsed = new URL(link);
      const query = new URLSearchParams(parsed.search);
      const hash = new URLSearchParams(parsed.hash.replace(/^#/, ""));
      const code = query.get("code");
      const accessToken = hash.get("access_token");
      const refreshToken = hash.get("refresh_token");
      if (code) {
        const { error } = await this.client.auth.exchangeCodeForSession(code);
        if (error) throw new ExpiredLinkError("Link de recuperação inválido ou expirado.");
      } else if (accessToken && refreshToken) {
        const { error } = await this.client.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        });
        if (error) throw new ExpiredLinkError("Link de recuperação inválido ou expirado.");
      } else {
        throw new ExpiredLinkError("Link de recuperação inválido ou expirado.");
      }
    } catch (error) {
      if (error instanceof ExpiredLinkError) throw error;
      throw new ExpiredLinkError("Link de recuperação inválido ou expirado.");
    }

    const { data: sessionData, error: sessionError } = await this.client.auth.getSession();
    if (sessionError || !sessionData.session) {
      throw new ExpiredLinkError("Link de recuperação inválido ou expirado.");
    }
    const { error } = await this.client.auth.updateUser({ password: newPassword });
    if (error) throw new AuthError("Não foi possível atualizar a senha. Tente novamente.");
    await this.client.auth.signOut();
  }

  async deleteAccount(userId: string): Promise<void> {
    // Spec 143 / A3: impede apagar fotos no Storage quando a conta está suspensa (antes da recusa da RPC).
    const { data: isSuspended, error: suspendedError } = await this.client.rpc("v2_current_user_suspended");
    if (suspendedError) {
      throw new AuthError("Não foi possível verificar o estado da conta antes da exclusão.");
    }
    if (isSuspended === true) {
      throw new AuthError("Conta suspensa não pode ser excluída pelo app. Escreva para ipebook738@gmail.com.");
    }

    // O banco não apaga arquivos do storage; sem isto as fotos seguiriam públicas após a exclusão.
    await this.removeUserPhotos(userId);
    const { error } = await this.client.rpc("delete_user_account", { target_user_id: userId });
    if (error) {
      throw new AuthError("Não foi possível excluir a conta. Tente novamente.");
    }
    await this.client.auth.signOut();
  }

  /** Remove todos os objetos da pasta `<userId>/` paginando `bucket.list` até esgotar as páginas. */
  private async removeUserPhotos(userId: string): Promise<void> {
    const PAGE_SIZE = 100;
    const bucket = this.client.storage.from(BUCKET_NAME);
    const paths: string[] = [];
    const directories = [userId];
    while (directories.length > 0) {
      const directory = directories.shift();
      if (!directory) break;
      for (let offset = 0; ; offset += PAGE_SIZE) {
        const { data, error } = await bucket.list(directory, { limit: PAGE_SIZE, offset });
        if (error) throw new AuthError("Não foi possível preparar a exclusão das fotos.");
        const batch = data ?? [];
        for (const item of batch) {
          const path = `${directory}/${item.name}`;
          if (item.id) {
            paths.push(path);
          } else {
            directories.push(path);
          }
        }
        if (batch.length < PAGE_SIZE) break;
      }
    }
    if (paths.length === 0) return;
    for (let i = 0; i < paths.length; i += PAGE_SIZE) {
      const { error } = await bucket.remove(paths.slice(i, i + PAGE_SIZE));
      if (error) throw new AuthError("Não foi possível excluir as fotos da conta.");
    }
  }
}

/**
 * Endereço de retorno do login social no nativo (Spec 085). No SDK 58, `Linking.createURL` devolvia
 * `ipebook:///auth/callback` no Expo Go deste projeto (sem `expoGoConfig.developer` nem `expoConfig.hostUri`): o
 * Expo Go não abre esse esquema e, sem host, o Supabase o recusa e manda o login para o site. A origem do bundle
 * (mesma fonte que o `createURL` usa) é o sinal confiável: servido por HTTP (Expo Go) o retorno é
 * `exp://<ip>:8081/--/auth/callback`; carregado do disco (app instalado), `ipebook://auth/callback`.
 */
async function nativeAuthRedirect(): Promise<string> {
  // `exp://` só é aberto pelo Expo Go; o APK de desenvolvimento também tem Metro, mas trata `ipebook://`.
  const { default: Constants, ExecutionEnvironment } = await import("expo-constants");
  if (Constants.executionEnvironment !== ExecutionEnvironment.StoreClient) return "ipebook://auth/callback";
  const { getBundleOrigin } = await import("expo/internal/bundle-origin");
  const origin = getBundleOrigin();
  return origin ? `exp://${origin.replace(/^https?:\/\//, "")}/--/auth/callback` : "ipebook://auth/callback";
}

function tokenSubject(accessToken: string): string | null {
  try {
    const payload = accessToken.split(".")[1];
    if (!payload) return null;
    const json = atob(payload.replace(/-/g, "+").replace(/_/g, "/"));
    const sub = (JSON.parse(json) as { sub?: unknown }).sub;
    return typeof sub === "string" ? sub : null;
  } catch {
    return null;
  }
}
