const OAUTH_STATE_STORAGE_KEY = "analoghub_google_oauth_state";

interface StoredOAuthState {
  state: string;
  redirectTarget: string;
}

export interface GoogleOAuthCallbackResult {
  idToken?: string;
  redirectTarget: string;
  error?: string;
}

function generateRandomToken(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

export function resolveGoogleClientId(): string {
  const clientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID || "").trim();
  if (!clientId || clientId.startsWith("your-google-client-id")) {
    throw new Error(
      "Ứng dụng chưa cấu hình Google Client ID. Vui lòng kiểm tra biến môi trường VITE_GOOGLE_CLIENT_ID."
    );
  }
  return clientId;
}

export function resolveGoogleRedirectUri(): string {
  const configured = (import.meta.env.VITE_GOOGLE_REDIRECT_URI || "").trim();
  if (configured) return configured;
  if (typeof window !== "undefined") {
    return `${window.location.origin}/auth/google/callback`;
  }
  return "http://localhost:3000/auth/google/callback";
}

export function buildGoogleOAuthRedirectUrl(redirectAfterLogin = "/"): string {
  const clientId = resolveGoogleClientId();
  const redirectUri = resolveGoogleRedirectUri();
  const state = generateRandomToken();
  const nonce = generateRandomToken();

  if (typeof window !== "undefined" && window.sessionStorage) {
    const payload: StoredOAuthState = {
      state,
      redirectTarget:
        redirectAfterLogin.startsWith("/") && !redirectAfterLogin.startsWith("//")
          ? redirectAfterLogin
          : "/",
    };
    window.sessionStorage.setItem(OAUTH_STATE_STORAGE_KEY, JSON.stringify(payload));
  }

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "id_token",
    scope: "openid email profile",
    nonce,
    state,
    prompt: "select_account",
  });

  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export function startGoogleOAuthRedirect(redirectAfterLogin = "/"): void {
  const url = buildGoogleOAuthRedirectUrl(redirectAfterLogin);
  window.location.assign(url);
}

export function consumeGoogleOAuthCallback(
  hash: string,
  search: string
): GoogleOAuthCallbackResult {
  const hashParams = new URLSearchParams(hash.replace(/^#/, ""));
  const searchParams = new URLSearchParams(search);

  const rawError = hashParams.get("error") || searchParams.get("error");
  const idToken = hashParams.get("id_token") || searchParams.get("id_token") || undefined;
  const returnedState = hashParams.get("state") || searchParams.get("state") || undefined;

  let storedState: StoredOAuthState | null = null;
  if (typeof window !== "undefined" && window.sessionStorage) {
    try {
      const raw = window.sessionStorage.getItem(OAUTH_STATE_STORAGE_KEY);
      if (raw) {
        storedState = JSON.parse(raw) as StoredOAuthState;
      }
      window.sessionStorage.removeItem(OAUTH_STATE_STORAGE_KEY);
    } catch {
      storedState = null;
    }
  }

  const redirectTarget =
    storedState?.redirectTarget &&
    storedState.redirectTarget.startsWith("/") &&
    !storedState.redirectTarget.startsWith("//")
      ? storedState.redirectTarget
      : "/";

  if (rawError) {
    return {
      redirectTarget,
      error:
        rawError === "access_denied"
          ? "Bạn đã hủy đăng nhập bằng Google."
          : "Không thể hoàn tất đăng nhập với Google. Vui lòng thử lại.",
    };
  }

  if (!idToken) {
    return {
      redirectTarget,
      error: "Không nhận được thông tin xác thực từ Google.",
    };
  }

  if (storedState?.state && returnedState && storedState.state !== returnedState) {
    return {
      redirectTarget,
      error: "Phiên xác thực Google không khớp hoặc đã hết hạn. Vui lòng thử lại.",
    };
  }

  return {
    idToken,
    redirectTarget,
  };
}
