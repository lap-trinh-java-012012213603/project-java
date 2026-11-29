import {
  isRouteErrorResponse,
  Links,
  Link,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
} from "react-router";

import type { Route } from "./+types/root";
import { RootLayout } from "@/layouts/RootLayout";
import "./app.css";

export { RootLayout };

export const links: Route.LinksFunction = () => [
  { rel: "preconnect", href: "https://fonts.googleapis.com" },
  {
    rel: "preconnect",
    href: "https://fonts.gstatic.com",
    crossOrigin: "anonymous",
  },
  {
    rel: "stylesheet",
    href: "https://fonts.googleapis.com/css2?family=Inter:ital,opsz,wght@0,14..32,100..900;1,14..32,100..900&family=Source+Serif+4:ital,opsz,wght@0,8..60,400..700;1,8..60,400..600&display=swap",
  },
  {
    rel: "stylesheet",
    href: "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css",
  },
];

export function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <Meta />
        <Links />
      </head>
      <body className="min-h-screen bg-canvas text-ink antialiased font-sans selection:bg-terracotta-subtle selection:text-terracotta-cta">
        <RootLayout>{children}</RootLayout>
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function App() {
  return <Outlet />;
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  let heading = "Không tìm thấy trang";
  let details = "Trang bạn đang tìm có thể đã đổi địa chỉ hoặc tạm thời không khả dụng.";
  let stack: string | undefined;

  if (isRouteErrorResponse(error)) {
    heading = error.status === 404 ? "Trang không tồn tại" : `Đã xảy ra sự cố (${error.status})`;
    details =
      error.status === 404
        ? "Có vẻ cuộn phim này không nằm trong kho lưu trữ của bạn."
        : error.statusText || details;
  } else if (import.meta.env.DEV && error && error instanceof Error) {
    heading = "Có lỗi hiển thị xảy ra";
    details = error.message;
    stack = error.stack;
  }

  return (
    <main className="min-h-screen flex items-center justify-center p-6 bg-surface text-ink">
      <div className="max-w-lg w-full p-8 bg-canvas border border-border rounded-[var(--radius-card)] shadow-[var(--shadow-editorial-card)] space-y-4 text-center">
        <span className="inline-flex items-center px-3 py-1 text-xs font-medium rounded-full bg-terracotta-subtle text-terracotta-cta">
          AnalogHub
        </span>
        <h1 className="text-2xl sm:text-3xl font-semibold font-serif text-ink">{heading}</h1>
        <p className="text-sm text-ink-secondary leading-relaxed">{details}</p>
        {stack && (
          <pre className="w-full p-4 overflow-x-auto text-left text-xs font-sans bg-surface border border-border rounded-[var(--radius-control)] text-ink-secondary">
            <code>{stack}</code>
          </pre>
        )}
        <div className="pt-2">
          <Link
            to="/"
            className="inline-flex items-center justify-center h-10 px-5 rounded-[var(--radius-control)] bg-terracotta-cta text-white text-sm font-medium hover:bg-terracotta-hover transition-colors"
          >
            Quay về Trang chủ
          </Link>
        </div>
      </div>
    </main>
  );
}
