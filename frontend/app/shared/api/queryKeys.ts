export const queryKeys = {
  // 1. Phân hệ Phòng Lab & Đặt lịch tráng phim
  labs: {
    all: ["labs"] as const,
    lists: () => [...queryKeys.labs.all, "list"] as const,
    list: (params: Record<string, unknown>) => [...queryKeys.labs.lists(), params] as const,
    details: () => [...queryKeys.labs.all, "detail"] as const,
    detail: (slugOrId: string) => [...queryKeys.labs.details(), slugOrId] as const,
    reviews: (labId: string, params?: Record<string, unknown>) =>
      params
        ? ([...queryKeys.labs.detail(labId), "reviews", params] as const)
        : ([...queryKeys.labs.detail(labId), "reviews"] as const),
    packages: (labId: string) => [...queryKeys.labs.detail(labId), "packages"] as const,
  },

  filmStocks: {
    all: ["film-stocks"] as const,
  },

  bookings: {
    all: ["bookings"] as const,
    order: (orderId: string) => [...queryKeys.bookings.all, "order", orderId] as const,
  },

  // 2. Phân hệ Kho ảnh số cá nhân
  archive: {
    all: ["archive"] as const,
    albums: () => [...queryKeys.archive.all, "albums"] as const,
    album: (albumId: string) => [...queryKeys.archive.albums(), albumId] as const,
    rolls: () => [...queryKeys.archive.all, "rolls"] as const,
    roll: (rollId: string) => [...queryKeys.archive.rolls(), rollId] as const,
    frame: (frameId: string) => [...queryKeys.archive.all, "frame", frameId] as const,
  },

  // 3. Phân hệ Chợ máy ảnh phim C2C
  marketplace: {
    all: ["marketplace"] as const,
    listings: (filters?: Record<string, unknown>) =>
      [...queryKeys.marketplace.all, "listings", filters] as const,
    myListings: () => [...queryKeys.marketplace.all, "my-listings"] as const,
    listing: (id: string) => [...queryKeys.marketplace.all, "listing", id] as const,
    offers: (listingId: string) => [...queryKeys.marketplace.listing(listingId), "offers"] as const,
    orders: (role?: string) => [...queryKeys.marketplace.all, "orders", role] as const,
    order: (orderId: string) => [...queryKeys.marketplace.orders(), orderId] as const,
  },

  // 4. Phân hệ Tin nhắn & Hội thoại
  messaging: {
    all: ["messaging"] as const,
    conversations: (params?: Record<string, unknown>) =>
      [...queryKeys.messaging.all, "conversations", params] as const,
    messages: (conversationId: string) =>
      [...queryKeys.messaging.all, "messages", conversationId] as const,
  },

  // 5. Phân hệ Tài khoản & Sổ địa chỉ
  iam: {
    all: ["iam"] as const,
    me: () => [...queryKeys.iam.all, "me"] as const,
    addresses: () => [...queryKeys.iam.all, "addresses"] as const,
    roleApplications: () => [...queryKeys.iam.all, "role-applications"] as const,
  },

  // 6. Phân hệ Cộng đồng & Trợ lý AI
  community: {
    all: ["community"] as const,
    articles: (params?: Record<string, unknown>) =>
      [...queryKeys.community.all, "articles", params] as const,
    article: (slugOrId: string) => [...queryKeys.community.all, "article", slugOrId] as const,
    discussions: (params?: Record<string, unknown>) =>
      [...queryKeys.community.all, "discussions", params] as const,
    discussion: (id: string) => [...queryKeys.community.all, "discussion", id] as const,
    workshops: (params?: Record<string, unknown>) =>
      [...queryKeys.community.all, "workshops", params] as const,
    comments: (targetType: string, targetId: string) =>
      [...queryKeys.community.all, "comments", targetType, targetId] as const,
  },

  ai: {
    all: ["ai"] as const,
    hybridSearch: (q: string, scope: string) => [...queryKeys.ai.all, "hybrid", scope, q] as const,
    recommendedLabs: (params?: Record<string, unknown>) =>
      [...queryKeys.ai.all, "labs", params] as const,
    chatSessions: () => [...queryKeys.ai.all, "chat-sessions"] as const,
    chatMessages: (sessionId: string) => [...queryKeys.ai.all, "chat-messages", sessionId] as const,
  },

  // 7. Phân hệ Ví & Thông báo
  wallet: {
    all: ["wallet"] as const,
    summary: () => [...queryKeys.wallet.all, "summary"] as const,
    ledger: (params?: Record<string, unknown>) => [...queryKeys.wallet.all, "ledger", params] as const,
    payouts: () => [...queryKeys.wallet.all, "payouts"] as const,
  },

  notifications: {
    all: ["notifications"] as const,
    list: (params?: Record<string, unknown>) =>
      [...queryKeys.notifications.all, "list", params] as const,
  },

  // 8. Cổng vận hành Film Lab Owner
  labPortal: {
    all: ["lab-portal"] as const,
    dashboard: (labId?: string) => [...queryKeys.labPortal.all, "dashboard", labId] as const,
    kpis: (labId?: string) => [...queryKeys.labPortal.all, "kpis", labId] as const,
    kanban: (labId?: string) => [...queryKeys.labPortal.all, "kanban", labId] as const,
    orders: (labId?: string, params?: Record<string, unknown>) =>
      [...queryKeys.labPortal.all, "orders", labId, params] as const,
    order: (orderId: string) => [...queryKeys.labPortal.all, "order", orderId] as const,
    packages: (labId?: string) => [...queryKeys.labPortal.all, "packages", labId] as const,
    capacity: (labId?: string) => [...queryKeys.labPortal.all, "capacity", labId] as const,
    analytics: (labId?: string, range?: string) =>
      [...queryKeys.labPortal.all, "analytics", labId, range] as const,
    scanQc: (rollId: string) => [...queryKeys.labPortal.all, "scan-qc", rollId] as const,
    scanBatches: (labId?: string) => [...queryKeys.labPortal.all, "scan-batches", labId] as const,
  },

  // 9. Cổng Chuyên gia (Expert Studio)
  expert: {
    all: ["expert"] as const,
    myArticles: (params?: Record<string, unknown>) =>
      [...queryKeys.expert.all, "my-articles", params] as const,
    myWorkshops: (params?: Record<string, unknown>) =>
      [...queryKeys.expert.all, "my-workshops", params] as const,
  },

  // 10. Cổng Đối tác Giao nhận (Delivery Partner PWA)
  delivery: {
    all: ["delivery"] as const,
    available: (params?: Record<string, unknown>) =>
      [...queryKeys.delivery.all, "available", params] as const,
    task: (taskId: string) => [...queryKeys.delivery.all, "task", taskId] as const,
    activeTasks: () => [...queryKeys.delivery.all, "active"] as const,
    earnings: () => [...queryKeys.delivery.all, "earnings"] as const,
  },

  // 11. Cổng Quản trị Hệ sinh thái (Admin Backoffice)
  admin: {
    all: ["admin"] as const,
    summary: () => [...queryKeys.admin.all, "summary"] as const,
    roleApplications: (params?: Record<string, unknown>) =>
      [...queryKeys.admin.all, "role-applications", params] as const,
    pendingLabs: (status?: string) => [...queryKeys.admin.all, "labs", status] as const,
    disputes: (params?: Record<string, unknown>) =>
      [...queryKeys.admin.all, "disputes", params] as const,
    dispute: (id: string) => [...queryKeys.admin.all, "dispute", id] as const,
    moderationTickets: (params?: Record<string, unknown>) =>
      [...queryKeys.admin.all, "moderation-tickets", params] as const,
    reconcile: () => [...queryKeys.admin.all, "ledger-reconcile"] as const,
    ledger: (params?: Record<string, unknown>) =>
      [...queryKeys.admin.all, "ledger", params] as const,
    payouts: (params?: Record<string, unknown>) =>
      [...queryKeys.admin.all, "payouts", params] as const,
    users: (params?: Record<string, unknown>) =>
      [...queryKeys.admin.all, "users", params] as const,
    serviceCategories: (params?: Record<string, unknown>) =>
      [...queryKeys.admin.all, "service-categories", params] as const,
    feeRules: (scope?: string) => [...queryKeys.admin.all, "fee-rules", scope] as const,
    publicSettings: () => [...queryKeys.admin.all, "public-settings"] as const,
    auditLogs: (params?: Record<string, unknown>) =>
      [...queryKeys.admin.all, "audit-logs", params] as const,
  },
};
