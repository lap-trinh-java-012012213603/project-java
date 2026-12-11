import { type RouteConfig, index, layout, route } from "@react-router/dev/routes";

export default [
  layout("layouts/AuthLayout.tsx", [
    route("auth/login", "routes/auth/login.tsx"),
    route("auth/register", "routes/auth/register.tsx"),
    route("auth/google/callback", "routes/auth/google-callback.tsx"),
  ]),
  layout("layouts/DeliveryLayout.tsx", [
    route("delivery", "routes/delivery/index.tsx"),
  ]),
  layout("layouts/LabOwnerLayout.tsx", [
    route("lab-portal", "routes/lab-portal/dashboard.tsx"),
    route("lab-portal/orders", "routes/lab-portal/orders.tsx"),
  ]),
  layout("layouts/AdminLayout.tsx", [
    route("admin", "routes/admin/index.tsx"),
    route("admin/approvals", "routes/admin/approvals.tsx"),
    route("admin/users", "routes/admin/users.tsx"),
    route("admin/moderation", "routes/admin/moderation.tsx"),
    route("admin/disputes", "routes/admin/disputes.tsx"),
    route("admin/payments", "routes/admin/payments.tsx"),
    route("admin/config", "routes/admin/config.tsx"),
    route("admin/audit-logs", "routes/admin/audit-logs.tsx"),
  ]),
  layout("layouts/ConsumerLayout.tsx", [
    index("routes/home.tsx"),
    route("labs", "routes/customer/labs.tsx"),
    route("labs/:slugOrId", "routes/customer/lab-detail.tsx"),
    route("bookings/new", "routes/customer/booking-wizard.tsx"),
    route("orders/payment-callback", "routes/customer/payment-callback.tsx"),
    route("orders/:orderId", "routes/customer/order-detail.tsx"),
    route("payment/vnpay-return", "routes/customer/payment-callback.tsx", { id: "vnpay-return-alias" }),
    route("archive", "routes/customer/archive/index.tsx"),
    route("archive/rolls/:rollId", "routes/customer/archive/roll-detail.tsx"),
    route("marketplace", "routes/customer/marketplace/index.tsx"),
    route("marketplace/:slugOrId", "routes/customer/marketplace/listing-detail.tsx"),
    route("messages", "routes/customer/messages.tsx"),
    route("ai-assistant", "routes/customer/ai-assistant.tsx"),
    route("community", "routes/customer/community/index.tsx"),
    route("community/articles/:slugOrId", "routes/customer/community/article-detail.tsx"),
    route("community/discussions/:id", "routes/customer/community/discussion-detail.tsx"),
    route("expert", "routes/expert/studio.tsx"),
    route("orders-wallet", "routes/customer/orders-wallet.tsx"),
    route("profile", "routes/customer/profile.tsx"),
    route("*", "routes/not-found.tsx"),
  ]),
] satisfies RouteConfig;
