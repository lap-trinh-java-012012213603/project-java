import React, { useEffect, useRef, useState } from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import { Link, useNavigate } from "react-router";
import { iamApi, mapProfileToAuthUser } from "@/features/iam/api/iamApi";
import { consumeGoogleOAuthCallback } from "@/features/iam/utils/googleOAuth";
import { parseApiError } from "@/shared/api/handleApiError";
import { AnalogMark } from "@/shared/components/ui/AnalogLogo";
import { Button } from "@/shared/components/ui/Button";
import { useAuthStore } from "@/shared/stores/useAuthStore";
import { notifyError, notifySuccess } from "@/shared/stores/useToastStore";

export function meta() {
  return [{ title: "Đang xác thực Google — AnalogHub" }];
}

export default function GoogleCallbackPage() {
  const navigate = useNavigate();
  const setAuth = useAuthStore((s) => s.setAuth);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const processedRef = useRef(false);

  useEffect(() => {
    if (processedRef.current) return;
    processedRef.current = true;

    const result = consumeGoogleOAuthCallback(window.location.hash, window.location.search);

    if (window.location.hash) {
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
    }

    if (result.error || !result.idToken) {
      setErrorMessage(result.error || "Không nhận được thông tin xác thực từ Google.");
      return;
    }

    const deviceInfo =
      typeof navigator !== "undefined" ? navigator.userAgent.slice(0, 120) : "Web";

    iamApi
      .loginWithGoogle({ idToken: result.idToken, deviceInfo })
      .then((res) => {
        const storeUser = mapProfileToAuthUser(res.user);
        setAuth(res.accessToken, storeUser, res.refreshToken ?? null);
        notifySuccess("Đăng nhập thành công", `Xin chào ${storeUser.fullName}!`);
        navigate(result.redirectTarget, { replace: true });
      })
      .catch((err) => {
        const msg = parseApiError(err);
        setErrorMessage(msg);
        notifyError("Xác thực Google thất bại", msg);
      });
  }, [navigate, setAuth]);

  if (errorMessage) {
    return (
      <div className="bg-surface border border-border rounded-[var(--radius-card)] p-6 sm:p-8 text-center space-y-5">
        <div className="w-12 h-12 rounded-full bg-brick-bg text-brick-text mx-auto flex items-center justify-center">
          <AlertCircle className="w-6 h-6" />
        </div>
        <div className="space-y-2">
          <h1 className="text-xl font-semibold font-serif text-ink">
            Chưa thể đăng nhập bằng Google
          </h1>
          <p className="text-sm text-ink-secondary leading-relaxed">{errorMessage}</p>
        </div>
        <div className="pt-1 flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link to="/auth/login" className="w-full sm:w-auto">
            <Button variant="primary" className="w-full">
              Quay lại trang đăng nhập
            </Button>
          </Link>
          <Link to="/" className="w-full sm:w-auto">
            <Button variant="outline" className="w-full">
              Về trang chủ
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-surface border border-border rounded-[var(--radius-card)] p-8 text-center space-y-4">
      <div className="w-12 h-12 rounded-full bg-terracotta-subtle mx-auto flex items-center justify-center">
        <AnalogMark className="w-6 h-6 animate-pulse" />
      </div>
      <div className="space-y-1.5">
        <h1 className="text-xl font-semibold font-serif text-ink">
          Đang hoàn tất đăng nhập Google
        </h1>
        <p className="text-sm text-ink-secondary inline-flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-terracotta-cta" />
          <span>Vui lòng chờ trong giây lát...</span>
        </p>
      </div>
    </div>
  );
}
