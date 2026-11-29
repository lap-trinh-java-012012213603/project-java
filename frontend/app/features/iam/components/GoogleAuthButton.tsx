import React, { useState } from "react";
import { Button } from "@/shared/components/ui/Button";
import { notifyError } from "@/shared/stores/useToastStore";
import { startGoogleOAuthRedirect } from "../utils/googleOAuth";

const GoogleIcon: React.FC = () => (
  <svg
    className="w-[18px] h-[18px] block shrink-0"
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    <path
      fill="#4285F4"
      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.08.72-2.45 1.16-4.22 1.16-3.24 0-5.99-2.19-6.97-5.14H1.03v3.14C3.05 21.14 7.2 24 12 24Z"
    />
    <path
      fill="#FBBC05"
      d="M5.03 14.01A7.2 7.2 0 0 1 4.65 12c0-.7.13-1.37.38-2.01V6.85H1.03A11.98 11.98 0 0 0 0 12c0 1.94.46 3.77 1.03 5.15l4-3.14Z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.8 0 3.41.62 4.68 1.83l3.51-3.51C18.07 1.19 15.3 0 12 0 7.2 0 3.05 2.86 1.03 6.85l4 3.14C6.01 6.94 8.76 4.75 12 4.75Z"
    />
  </svg>
);

export interface GoogleAuthButtonProps {
  redirectTarget?: string;
  label?: string;
  onError?: (message: string) => void;
}

export const GoogleAuthButton: React.FC<GoogleAuthButtonProps> = ({
  redirectTarget = "/",
  label = "Tiếp tục với Google",
  onError,
}) => {
  const [isRedirecting, setIsRedirecting] = useState(false);

  const handleGoogleLogin = () => {
    try {
      setIsRedirecting(true);
      startGoogleOAuthRedirect(redirectTarget);
    } catch (err) {
      setIsRedirecting(false);
      const message =
        err instanceof Error
          ? err.message
          : "Không thể chuyển hướng tới Google. Vui lòng thử lại.";
      onError?.(message);
      notifyError("Không thể kết nối Google", message);
    }
  };

  return (
    <Button
      type="button"
      variant="outline"
      size="lg"
      className="w-full"
      isLoading={isRedirecting}
      leftIcon={<GoogleIcon />}
      onClick={handleGoogleLogin}
    >
      {label}
    </Button>
  );
};
