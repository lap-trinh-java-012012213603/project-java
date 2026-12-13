import React, { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Film,
  ImagePlus,
  MessageCircle,
  Search,
  Send,
  X,
} from "lucide-react";
import { Link, useSearchParams } from "react-router";
import { marketplaceApi } from "@/features/marketplace/api/marketplaceApi";
import type { RespondOfferInput } from "@/features/marketplace/types";
import { messagingApi } from "@/features/messaging/api/messagingApi";
import { OfferCardBubble } from "@/features/messaging/components/OfferCardBubble";
import { formatConversationContextLabel } from "@/features/messaging/data/curatedMessagingFallback";
import type {
  ChatMessage,
  ConversationSummary,
  StompChatEvent,
} from "@/features/messaging/types";
import { parseApiError } from "@/shared/api/handleApiError";
import { queryKeys } from "@/shared/api/queryKeys";
import { RoleGuard } from "@/shared/components/auth/RoleGuard";
import { Badge } from "@/shared/components/ui/Badge";
import { Button } from "@/shared/components/ui/Button";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { ErrorRetryState } from "@/shared/components/ui/ErrorRetryState";
import { Input } from "@/shared/components/ui/Input";
import { Skeleton } from "@/shared/components/ui/Skeleton";
import { useStompTopic } from "@/shared/hooks/useStompTopic";
import { useAuthStore } from "@/shared/stores/useAuthStore";
import { notifyError, notifyInfo, notifySuccess } from "@/shared/stores/useToastStore";
import { cn } from "@/shared/utils/cn";
import {
  formatConditionGradeLabel,
  formatDateTimeVi,
  formatRelativeTimeVi,
  formatVnd,
} from "@/shared/utils/formatters";

type InboxFilter = "ALL" | "MARKET" | "LAB" | "UNREAD";

function MessagesWorkspace() {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { user, isAuthenticated } = useAuthStore();

  const [inboxFilter, setInboxFilter] = useState<InboxFilter>("ALL");
  const [searchTerm, setSearchTerm] = useState("");
  const [composerText, setComposerText] = useState("");
  const [realtimeExtraMessages, setRealtimeExtraMessages] = useState<
    Record<string, ChatMessage[]>
  >({});
  const [offerStatusOverrides, setOfferStatusOverrides] = useState<
    Record<string, { status: string; amount?: number }>
  >({});

  // Mobile Master-Detail state: on < md, default to showing conversation list unless URL specifies ?conversation=
  const requestedConvId =
    searchParams.get("conversation") || searchParams.get("conversationId") || "";
  const [mobileDetailOpen, setMobileDetailOpen] = useState(() =>
    Boolean(requestedConvId)
  );

  // Pending image attachment state
  const [pendingImageFile, setPendingImageFile] = useState<File | null>(null);
  const [pendingImagePreviewUrl, setPendingImagePreviewUrl] = useState<string | null>(
    null
  );
  const [isUploadingImage, setIsUploadingImage] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (requestedConvId) {
      setMobileDetailOpen(true);
    }
  }, [requestedConvId]);

  useEffect(() => {
    return () => {
      if (pendingImagePreviewUrl) {
        URL.revokeObjectURL(pendingImagePreviewUrl);
      }
    };
  }, [pendingImagePreviewUrl]);

  const conversationsQuery = useQuery({
    queryKey: queryKeys.messaging.conversations({ scope: "all" }),
    queryFn: () => messagingApi.getMyConversations({ page: 0, size: 30 }),
    enabled: isAuthenticated,
  });

  const allConversations: ConversationSummary[] =
    conversationsQuery.data?.pageData?.items || [];

  const selectedConvId =
    requestedConvId && allConversations.some((c) => c.conversationId === requestedConvId)
      ? requestedConvId
      : allConversations[0]?.conversationId || "";

  const activeConversation =
    allConversations.find((c) => c.conversationId === selectedConvId) || null;

  const filteredConversations = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return allConversations.filter((conv) => {
      if (inboxFilter === "MARKET" && !conv.contextType.startsWith("MARKET")) {
        return false;
      }
      if (inboxFilter === "LAB" && conv.contextType !== "LAB_ORDER") {
        return false;
      }
      if (inboxFilter === "UNREAD" && conv.myUnreadCount <= 0) {
        return false;
      }
      if (!q) return true;
      return (
        conv.counterparty.fullName.toLowerCase().includes(q) ||
        (conv.contextTitle || "").toLowerCase().includes(q) ||
        (conv.lastMessagePreview?.content || "").toLowerCase().includes(q)
      );
    });
  }, [allConversations, inboxFilter, searchTerm]);

  const messagesQuery = useQuery({
    queryKey: queryKeys.messaging.messages(selectedConvId),
    queryFn: () =>
      messagingApi.getConversationMessages(selectedConvId, { limit: 40 }),
    enabled: Boolean(selectedConvId) && isAuthenticated,
  });

  const contextListingQuery = useQuery({
    queryKey: queryKeys.marketplace.listing(
      activeConversation?.contextReferenceId || ""
    ),
    queryFn: () =>
      marketplaceApi.getListingDetail(activeConversation!.contextReferenceId),
    enabled: Boolean(
      activeConversation &&
        activeConversation.contextType === "MARKET_LISTING" &&
        activeConversation.contextReferenceId
    ),
  });

  useEffect(() => {
    if (!activeConversation || activeConversation.myUnreadCount <= 0) {
      return;
    }
    void messagingApi
      .markConversationAsRead(activeConversation.conversationId)
      .then(() => {
        void queryClient.invalidateQueries({ queryKey: queryKeys.messaging.all });
      })
      .catch(() => {
        // ignore transient network errors on read receipts
      });
  }, [
    activeConversation?.conversationId,
    activeConversation?.myUnreadCount,
    queryClient,
  ]);

  useStompTopic<StompChatEvent>(
    "/user/queue/messages",
    (event) => {
      const msg = event?.message;
      if (!msg?.conversationId) return;

      const mapped: ChatMessage = {
        messageId: msg.messageId,
        conversationId: msg.conversationId,
        senderUserId: msg.sender?.userId || "",
        messageType: msg.messageType,
        content: msg.content,
        metadataPayload: msg.metadataPayload,
        createdAt: msg.createdAt,
      };

      setRealtimeExtraMessages((prev) => {
        const current = prev[msg.conversationId] || [];
        const withoutMatchingOptimistic = current.filter(
          (item) =>
            item.messageId !== mapped.messageId &&
            (!event.clientMessageId || item.messageId !== event.clientMessageId)
        );
        return {
          ...prev,
          [msg.conversationId]: [...withoutMatchingOptimistic, mapped],
        };
      });

      void queryClient.invalidateQueries({
        queryKey: queryKeys.messaging.conversations({ scope: "all" }),
      });
    },
    isAuthenticated
  );

  const displayedMessages = useMemo(() => {
    const base = messagesQuery.data?.items || [];
    const extras = realtimeExtraMessages[selectedConvId] || [];

    const byId = new Map<string, ChatMessage>();
    [...base, ...extras].forEach((msg) => {
      byId.set(msg.messageId, msg);
    });

    const chronological = Array.from(byId.values()).sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );

    const collapsed: ChatMessage[] = [];
    const offerIndexByOfferId = new Map<string, number>();

    for (const msg of chronological) {
      const metaOfferId =
        msg.messageType === "OFFER_CARD" && typeof msg.metadataPayload?.offerId === "string"
          ? msg.metadataPayload.offerId
          : "";

      if (metaOfferId) {
        const existingIdx = offerIndexByOfferId.get(metaOfferId);
        if (existingIdx !== undefined) {
          const prev = collapsed[existingIdx];
          const prevMeta = prev.metadataPayload || {};
          const nextMeta = msg.metadataPayload || {};
          const prevDesc =
            typeof prevMeta.swapItemDescription === "string" && prevMeta.swapItemDescription.trim()
              ? prevMeta.swapItemDescription
              : typeof prevMeta.swapDescription === "string"
                ? prevMeta.swapDescription
                : undefined;
          const nextDesc =
            typeof nextMeta.swapItemDescription === "string" && nextMeta.swapItemDescription.trim()
              ? nextMeta.swapItemDescription
              : typeof nextMeta.swapDescription === "string" && nextMeta.swapDescription.trim()
                ? nextMeta.swapDescription
                : prevDesc;

          collapsed[existingIdx] = {
            ...prev,
            ...msg,
            senderUserId: prev.senderUserId,
            metadataPayload: {
              ...prevMeta,
              ...nextMeta,
              ...(nextDesc ? { swapItemDescription: nextDesc } : {}),
            },
          };
          continue;
        }
        offerIndexByOfferId.set(metaOfferId, collapsed.length);
      }

      collapsed.push(msg);
    }

    return collapsed.map((msg) => {
      const metaOfferId =
        typeof msg.metadataPayload?.offerId === "string" ? msg.metadataPayload.offerId : "";
      const override = metaOfferId ? offerStatusOverrides[metaOfferId] : undefined;
      if (override && msg.metadataPayload) {
        return {
          ...msg,
          metadataPayload: {
            ...msg.metadataPayload,
            offerStatus: override.status,
            status: override.status,
            ...(override.amount ? { offeredPriceVnd: override.amount } : {}),
          },
        };
      }
      return msg;
    });
  }, [
    messagesQuery.data?.items,
    realtimeExtraMessages,
    selectedConvId,
    offerStatusOverrides,
  ]);

  useEffect(() => {
    if (typeof messagesEndRef.current?.scrollIntoView === "function") {
      messagesEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [selectedConvId, displayedMessages.length]);

  const respondOfferMutation = useMutation({
    mutationFn: async ({
      offerId,
      input,
    }: {
      offerId: string;
      input: RespondOfferInput;
    }) => {
      const res = await marketplaceApi.respondToOffer(offerId, input);
      return {
        offerId: res.offerId,
        status: res.status,
        amount: res.counterAmountVnd ?? undefined,
      };
    },
    onSuccess: ({ offerId, status, amount }) => {
      setOfferStatusOverrides((prev) => ({
        ...prev,
        [offerId]: { status, amount },
      }));
      if (selectedConvId) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.messaging.messages(selectedConvId),
        });
      }
      notifySuccess("Đã cập nhật phản hồi thương lượng");
    },
    onError: (err) => {
      notifyError("Không thể cập nhật đề nghị", parseApiError(err));
    },
  });

  const handleSelectConversation = (conversationId: string) => {
    setSearchParams({ conversation: conversationId }, { replace: true });
    setMobileDetailOpen(true);
  };

  const handleBackToMobileList = () => {
    setMobileDetailOpen(false);
    setSearchParams({}, { replace: true });
  };

  const handlePickImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      notifyError("Vui lòng chọn tệp định dạng hình ảnh (JPG, PNG, WEBP).");
      return;
    }
    if (pendingImagePreviewUrl) {
      URL.revokeObjectURL(pendingImagePreviewUrl);
    }
    setPendingImageFile(file);
    setPendingImagePreviewUrl(URL.createObjectURL(file));
    e.target.value = "";
  };

  const clearPendingImage = () => {
    if (pendingImagePreviewUrl) {
      URL.revokeObjectURL(pendingImagePreviewUrl);
    }
    setPendingImageFile(null);
    setPendingImagePreviewUrl(null);
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = composerText.trim();
    if ((!trimmed && !pendingImageFile) || !selectedConvId) return;

    if (pendingImageFile) {
      setIsUploadingImage(true);
      try {
        const uploaded = await messagingApi.uploadChatImageToS3(
          selectedConvId,
          pendingImageFile
        );
        const { clientMessageId, published } =
          messagingApi.sendRealtimeImageMessage(
            selectedConvId,
            uploaded.imageUrl,
            uploaded.objectKey,
            trimmed || undefined
          );

        const optimisticImg: ChatMessage = {
          messageId: clientMessageId,
          conversationId: selectedConvId,
          senderUserId: user?.id || "",
          messageType: "IMAGE",
          content: trimmed || uploaded.imageUrl,
          metadataPayload: {
            imageUrl: uploaded.imageUrl,
            objectKey: uploaded.objectKey,
          },
          createdAt: new Date().toISOString(),
          pending: !published,
        };

        setRealtimeExtraMessages((prev) => ({
          ...prev,
          [selectedConvId]: [...(prev[selectedConvId] || []), optimisticImg],
        }));

        clearPendingImage();
        setComposerText("");
      } catch (err) {
        notifyError("Không thể tải ảnh lên cuộc trò chuyện", parseApiError(err));
      } finally {
        setIsUploadingImage(false);
      }
      return;
    }

    const { clientMessageId, published } = messagingApi.sendRealtimeTextMessage(
      selectedConvId,
      trimmed
    );

    if (!published) {
      notifyInfo(
        "Đang kết nối lại kênh chat thời gian thực",
        "Vui lòng thử gửi lại sau vài giây khi kết nối ổn định."
      );
      return;
    }

    const optimistic: ChatMessage = {
      messageId: clientMessageId,
      conversationId: selectedConvId,
      senderUserId: user?.id || "",
      messageType: "TEXT",
      content: trimmed,
      createdAt: new Date().toISOString(),
      pending: true,
    };

    setRealtimeExtraMessages((prev) => ({
      ...prev,
      [selectedConvId]: [...(prev[selectedConvId] || []), optimistic],
    }));
    setComposerText("");
  };

  const currentViewerId = user?.id || "";

  if (conversationsQuery.isError) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
        <ErrorRetryState
          title="Không thể tải hộp thư tin nhắn"
          description="Kết nối đến máy chủ hội thoại đang tạm gián đoạn. Vui lòng thử tải lại."
          isRetrying={conversationsQuery.isFetching}
          onRetry={() => void conversationsQuery.refetch()}
        />
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-0 sm:px-6 lg:px-8 sm:py-6">
      {/* Responsive Master-Detail Chat Workspace */}
      <div className="bg-[#FFFFFF] border-y sm:border border-border sm:rounded-[var(--radius-card)] overflow-hidden grid grid-cols-1 md:grid-cols-12 h-[calc(100vh-8.5rem)] min-h-[540px] shadow-[var(--shadow-editorial-sm)]">
        {/* Left Master Pane (#FAFAFA): Conversation Inbox */}
        <aside
          className={cn(
            "md:col-span-4 lg:col-span-4 bg-[#FAFAFA] md:border-r border-border flex-col min-h-0",
            mobileDetailOpen ? "hidden md:flex" : "flex"
          )}
        >
          <div className="p-4 border-b border-border space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h1 className="font-serif text-xl font-semibold text-ink">Hội thoại</h1>
              <Badge variant="neutral" size="sm">
                {allConversations.length} cuộc trò chuyện
              </Badge>
            </div>

            <Input
              placeholder="Tìm người nhận hoặc tên máy..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              leftIcon={<Search className="w-3.5 h-3.5" />}
            />

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: "ALL", label: "Tất cả" },
                  { id: "MARKET", label: "Chợ máy" },
                  { id: "LAB", label: "Phòng Lab" },
                  { id: "UNREAD", label: "Chưa đọc" },
                ] as Array<{ id: InboxFilter; label: string }>
              ).map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setInboxFilter(chip.id)}
                  className={cn(
                    "px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors cursor-pointer",
                    inboxFilter === chip.id
                      ? "bg-terracotta-cta text-white border-terracotta-cta"
                      : "bg-canvas text-ink-secondary border-border hover:text-ink"
                  )}
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-border/70">
            {conversationsQuery.isLoading ? (
              <div className="p-4 space-y-3">
                {[1, 2, 3].map((idx) => (
                  <Skeleton key={idx} className="h-16 w-full" />
                ))}
              </div>
            ) : filteredConversations.length === 0 ? (
              <div className="p-6 text-center text-xs text-ink-muted">
                Chưa có cuộc trò chuyện phù hợp bộ lọc này.
              </div>
            ) : (
              filteredConversations.map((conv) => {
                const isSelected = conv.conversationId === selectedConvId;
                const initials = conv.counterparty.fullName
                  .split(" ")
                  .filter(Boolean)
                  .slice(-2)
                  .map((p) => p[0]?.toUpperCase())
                  .join("");
                return (
                  <button
                    key={conv.conversationId}
                    type="button"
                    onClick={() => handleSelectConversation(conv.conversationId)}
                    className={cn(
                      "w-full text-left p-4 transition-colors flex items-start gap-3 cursor-pointer",
                      isSelected
                        ? "bg-[#FFFFFF] border-l-2 border-l-terracotta-cta"
                        : "hover:bg-canvas/70"
                    )}
                  >
                    {conv.counterparty.avatarUrl ? (
                      <img
                        src={conv.counterparty.avatarUrl}
                        alt={conv.counterparty.fullName}
                        className="w-10 h-10 rounded-full object-cover border border-border shrink-0"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-terracotta-subtle text-terracotta-cta text-xs font-semibold flex items-center justify-center shrink-0">
                        {initials || "AH"}
                      </div>
                    )}

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-ink truncate">
                          {conv.counterparty.fullName}
                        </p>
                        <span className="text-[11px] text-ink-muted shrink-0">
                          {formatRelativeTimeVi(conv.lastMessageAt)}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-medium text-terracotta-cta truncate">
                          {formatConversationContextLabel(conv.contextType)}
                        </span>
                        {conv.myUnreadCount > 0 && (
                          <span className="px-1.5 py-0.5 rounded-full bg-terracotta-cta text-white text-[10px] font-semibold leading-none">
                            {conv.myUnreadCount}
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-ink-secondary truncate">
                        {conv.lastMessagePreview?.messageType === "IMAGE"
                          ? "Đã gửi một hình ảnh"
                          : conv.lastMessagePreview?.content ||
                            conv.contextTitle ||
                            "Mở để xem tin nhắn"}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Right Detail Pane (#FFFFFF): Active Conversation & Context Header */}
        <section
          className={cn(
            "md:col-span-8 lg:col-span-8 bg-[#FFFFFF] flex-col min-h-0",
            mobileDetailOpen ? "flex" : "hidden md:flex"
          )}
        >
          {!activeConversation ? (
            <div className="flex-1 flex items-center justify-center p-8">
              <EmptyState
                icon={<MessageCircle className="w-5 h-5" />}
                title="Chọn một cuộc trò chuyện"
                description="Mọi trao đổi với Phòng Lab hoặc người bán máy ảnh sẽ xuất hiện gọn gàng tại đây."
                className="border-0 bg-transparent"
              />
            </div>
          ) : (
            <>
              {/* Top Header (No duplicate context label!) */}
              <div className="px-4 sm:px-5 py-3.5 border-b border-border flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={handleBackToMobileList}
                    className="md:hidden inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-pill border border-border text-xs font-medium text-ink hover:text-terracotta-cta shrink-0 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Hội thoại</span>
                  </button>

                  <div className="min-w-0">
                    <p className="font-serif text-base sm:text-lg font-semibold text-ink truncate">
                      {activeConversation.counterparty.fullName}
                    </p>
                    <p className="text-[11px] text-ink-muted truncate">
                      Hoạt động {formatRelativeTimeVi(activeConversation.lastMessageAt)}
                    </p>
                  </div>
                </div>

                <Badge variant="neutral" size="sm">
                  {formatConversationContextLabel(activeConversation.contextType)}
                </Badge>
              </div>

              {/* Sticky Product / Order Context Bar */}
              {activeConversation.contextType === "MARKET_LISTING" ? (
                contextListingQuery.data ? (
                  <div className="px-4 sm:px-5 py-3 bg-surface border-b border-border flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {contextListingQuery.data.images[0]?.imageUrl ? (
                        <img
                          src={contextListingQuery.data.images[0].imageUrl}
                          alt={contextListingQuery.data.title}
                          className="w-11 h-11 rounded-xl object-cover border border-border shrink-0"
                        />
                      ) : (
                        <div className="w-11 h-11 rounded-xl bg-canvas border border-border flex items-center justify-center text-ink-muted shrink-0">
                          <Camera className="w-5 h-5" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-semibold text-ink truncate">
                          {contextListingQuery.data.title}
                        </p>
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-semibold text-terracotta-cta">
                            {formatVnd(contextListingQuery.data.priceVnd)}
                          </span>
                          <span className="text-ink-muted">·</span>
                          <span className="text-ink-secondary truncate">
                            {formatConditionGradeLabel(
                              contextListingQuery.data.conditionGrade
                            )}
                          </span>
                        </div>
                      </div>
                    </div>

                    <Link
                      to={`/marketplace/${contextListingQuery.data.slug || contextListingQuery.data.id}`}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-terracotta-cta hover:underline shrink-0"
                    >
                      <span>Xem máy</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                ) : activeConversation.contextTitle ? (
                  <div className="px-4 sm:px-5 py-2.5 bg-surface border-b border-border flex items-center gap-2 text-xs text-ink-secondary">
                    <Camera className="w-4 h-4 text-terracotta-cta shrink-0" />
                    <span className="truncate font-medium text-ink">
                      {activeConversation.contextTitle}
                    </span>
                  </div>
                ) : null
              ) : (
                <div className="px-4 sm:px-5 py-2.5 bg-surface border-b border-border flex items-center justify-between gap-3 text-xs text-ink-secondary">
                  <span className="inline-flex items-center gap-2 truncate">
                    <Film className="w-4 h-4 text-terracotta-cta shrink-0" />
                    <span className="truncate font-medium text-ink">
                      {activeConversation.contextTitle ||
                        "Trao đổi trực tiếp về đơn hàng của bạn"}
                    </span>
                  </span>
                  <Link
                    to="/orders-wallet"
                    className="font-semibold text-terracotta-cta hover:underline shrink-0"
                  >
                    Theo dõi đơn →
                  </Link>
                </div>
              )}

              {/* Message Feed */}
              <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 bg-[#FFFFFF]">
                {messagesQuery.isLoading ? (
                  <div className="space-y-3">
                    <Skeleton className="h-14 w-2/3" />
                    <Skeleton className="h-14 w-1/2 ml-auto" />
                  </div>
                ) : (
                  displayedMessages.map((msg) => {
                    const isOwn = msg.senderUserId === currentViewerId;

                    if (msg.messageType === "OFFER_CARD") {
                      return (
                        <OfferCardBubble
                          key={msg.messageId}
                          message={msg}
                          isOwnMessage={isOwn}
                          isResponding={respondOfferMutation.isPending}
                          onRespondOffer={async (offerId, input) => {
                            await respondOfferMutation.mutateAsync({ offerId, input });
                          }}
                        />
                      );
                    }

                    if (msg.messageType === "SYSTEM_NOTICE") {
                      return (
                        <div key={msg.messageId} className="flex justify-center">
                          <span className="px-3.5 py-1.5 rounded-full bg-surface border border-border text-xs text-ink-secondary">
                            {msg.content}
                          </span>
                        </div>
                      );
                    }

                    if (msg.messageType === "IMAGE") {
                      const imgUrl =
                        typeof msg.metadataPayload?.imageUrl === "string"
                          ? msg.metadataPayload.imageUrl
                          : msg.content;
                      const hasCaption =
                        msg.content && msg.content !== imgUrl ? msg.content : null;

                      return (
                        <div
                          key={msg.messageId}
                          className={cn(
                            "flex flex-col gap-1 max-w-[78%] sm:max-w-[65%]",
                            isOwn ? "ml-auto items-end" : "mr-auto items-start"
                          )}
                        >
                          <div className="rounded-2xl overflow-hidden border border-border bg-surface shadow-[var(--shadow-editorial-sm)]">
                            <img
                              src={imgUrl}
                              alt="Ảnh đính kèm trong hội thoại"
                              className="max-h-72 w-auto object-cover block"
                            />
                            {hasCaption && (
                              <p className="px-3.5 py-2 text-xs sm:text-sm text-ink border-t border-border">
                                {hasCaption}
                              </p>
                            )}
                          </div>
                          <span className="text-[11px] text-ink-muted px-1">
                            {msg.pending
                              ? "Đang tải ảnh..."
                              : formatDateTimeVi(msg.createdAt)}
                          </span>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={msg.messageId}
                        className={cn(
                          "flex flex-col gap-1 max-w-[82%] sm:max-w-[72%]",
                          isOwn ? "ml-auto items-end" : "mr-auto items-start"
                        )}
                      >
                        <div
                          className={cn(
                            "rounded-2xl px-4 py-2.5 text-sm leading-relaxed",
                            isOwn
                              ? "bg-terracotta-cta text-white rounded-br-sm"
                              : "bg-surface border border-border text-ink rounded-bl-sm"
                          )}
                        >
                          {msg.content}
                        </div>
                        <span className="text-[11px] text-ink-muted px-1">
                          {msg.pending
                            ? "Đang gửi..."
                            : formatDateTimeVi(msg.createdAt)}
                        </span>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Image Preview Strip before sending */}
              {pendingImageFile && pendingImagePreviewUrl && (
                <div className="px-4 py-2.5 border-t border-border bg-surface flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <img
                      src={pendingImagePreviewUrl}
                      alt={pendingImageFile.name}
                      className="w-12 h-12 rounded-xl object-cover border border-border shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-ink truncate">
                        {pendingImageFile.name}
                      </p>
                      <p className="text-[11px] text-ink-muted">
                        Sẵn sàng tải lên trực tiếp &amp; gửi
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="Xóa ảnh đính kèm"
                    onClick={clearPendingImage}
                    className="p-1.5 rounded-full text-ink-muted hover:text-ink hover:bg-pill cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* Message Composer */}
              <form
                onSubmit={(e) => void handleSendMessage(e)}
                className="p-3 sm:p-4 border-t border-border bg-[#FAFAFA] flex items-center gap-2"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePickImage}
                  className="hidden"
                />
                <button
                  type="button"
                  aria-label="Đính kèm ảnh"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-10 h-10 rounded-full bg-canvas border border-border-strong flex items-center justify-center text-ink-secondary hover:text-terracotta-cta hover:border-terracotta transition-colors shrink-0 cursor-pointer"
                >
                  <ImagePlus className="w-4 h-4" />
                </button>

                <input
                  type="text"
                  placeholder="Nhập tin nhắn trao đổi..."
                  value={composerText}
                  onChange={(e) => setComposerText(e.target.value)}
                  className="flex-1 h-10 px-4 rounded-full bg-[#FFFFFF] border border-border-strong text-sm text-ink placeholder-ink-muted focus:outline-none focus:border-terracotta focus:ring-1 focus:ring-terracotta"
                />
                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  isLoading={isUploadingImage}
                  disabled={!composerText.trim() && !pendingImageFile}
                  rightIcon={<Send className="w-4 h-4" />}
                >
                  Gửi
                </Button>
              </form>
            </>
          )}
        </section>
      </div>
    </div>
  );
}

export default function MessagesPage() {
  return (
    <RoleGuard>
      <MessagesWorkspace />
    </RoleGuard>
  );
}
