import React, { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  ArrowUp,
  BookOpen,
  Camera,
  Check,
  Film,
  Image as ImageIcon,
  Loader2,
  MapPin,
  Menu,
  MessageSquarePlus,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { Link, useSearchParams } from "react-router";
import { aiAssistantApi } from "@/features/aiassistant/api/aiAssistantApi";
import type {
  AiAssistantMode,
  AiChatTurn,
  AiSessionThread,
  FilmFormatCode,
  LightingConditionCode,
  PreferredColorToneCode,
} from "@/features/aiassistant/types";
import { archiveApi } from "@/features/archive/api/archiveApi";
import {
  buildDemoAiFeedback,
  CURATED_ARCHIVE_ROLLS,
  formatFrameNumber,
} from "@/features/archive/data/curatedArchiveFallback";
import { parseApiError } from "@/shared/api/handleApiError";
import { queryKeys } from "@/shared/api/queryKeys";
import { AnalogMark } from "@/shared/components/ui/AnalogLogo";
import { Badge } from "@/shared/components/ui/Badge";
import { MarkdownContent } from "@/shared/components/ui/MarkdownContent";
import { Select } from "@/shared/components/ui/Select";
import { useAuthStore } from "@/shared/stores/useAuthStore";
import { notifyError } from "@/shared/stores/useToastStore";
import { cn } from "@/shared/utils/cn";
import { formatVnd } from "@/shared/utils/formatters";
import { ssrSafeLocalStorage } from "@/shared/utils/storage";

const THREADS_STORAGE_KEY = "analoghub_ai_assistant_threads_v1";

const MODE_OPTIONS: Array<{
  id: AiAssistantMode;
  label: string;
  placeholder: string;
}> = [
  {
    id: "FILM_ADVISOR",
    label: "Tư vấn chọn phim",
    placeholder:
      "Mô tả buổi chụp của bạn (ví dụ: Chụp chân dung ngoại cảnh ở Đà Lạt trời râm nhẹ...)",
  },
  {
    id: "SCAN_CRITIQUE",
    label: "Nhận xét ảnh scan",
    placeholder:
      "Ghi chú thêm điều bạn muốn Trợ lý AI kiểm tra trên khung hình này (tùy chọn)...",
  },
  {
    id: "HYBRID_QA",
    label: "Hỏi đáp & Tìm kiếm thông minh",
    placeholder:
      "Hỏi về kỹ thuật chụp, quy trình tráng, tìm tiệm hoặc máy ảnh phù hợp...",
  },
];

const LIGHTING_OPTIONS: Array<{ value: LightingConditionCode; label: string }> = [
  { value: "BRIGHT_SUNLIGHT", label: "Nắng đẹp ban ngày" },
  { value: "OVERCAST_SHADE", label: "Trời râm / Bóng râm" },
  { value: "GOLDEN_HOUR", label: "Hoàng hôn / Nắng chiều" },
  { value: "INDOOR_WARM", label: "Trong nhà ánh đèn vàng" },
  { value: "NIGHT_NEON", label: "Đêm phố đèn neon" },
  { value: "MIXED_LIGHTING", label: "Ánh sáng hỗn hợp" },
];

const FORMAT_OPTIONS: Array<{ value: FilmFormatCode; label: string }> = [
  { value: "FMT_135", label: "Phim 35mm thông dụng" },
  { value: "FMT_120", label: "Khổ trung 120" },
  { value: "FMT_SHEET", label: "Phim tấm khổ lớn" },
];

const TONE_OPTIONS: Array<{ value: PreferredColorToneCode | ""; label: string }> = [
  { value: "", label: "Tông màu tự nhiên hài hòa" },
  { value: "WARM_PASTEL", label: "Ấm áp dịu mắt (kiểu Portra)" },
  { value: "VINTAGE_GREEN", label: "Hoài cổ ngả xanh (kiểu Fuji)" },
  { value: "VIVID_SATURATED", label: "Rực rỡ nổi bật (kiểu Ektar)" },
  { value: "CINEMATIC_TUNGSTEN", label: "Điện ảnh ánh đèn (CineStill)" },
  { value: "HIGH_CONTRAST_BW", label: "Đen trắng tương phản mạnh" },
  { value: "FINE_GRAIN_BW", label: "Đen trắng hạt mịn" },
];

const STARTER_PROMPTS: Array<{
  mode: AiAssistantMode;
  title: string;
  prompt: string;
}> = [
  {
    mode: "FILM_ADVISOR",
    title: "Chọn phim chụp phố & cà phê",
    prompt: "Chụp dạo phố và cà phê buổi chiều nắng nhẹ với ngân sách dưới 350k",
  },
  {
    mode: "HYBRID_QA",
    title: "Tìm hiểu đo sáng ngược nắng",
    prompt: "Cách đo sáng khi chụp chân dung ngược nắng trên máy phim cơ",
  },
  {
    mode: "SCAN_CRITIQUE",
    title: "Nhận xét một khung hình trong Kho ảnh số",
    prompt: "Kiểm tra giúp mình ánh sáng và độ nét của khung hình này nhé",
  },
];

function createEmptyThread(mode: AiAssistantMode = "FILM_ADVISOR"): AiSessionThread {
  return {
    id: `ai-thread-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: "Cuộc trò chuyện mới",
    mode,
    updatedAt: new Date().toISOString(),
    turns: [],
  };
}

export default function AiAssistantPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, isAuthenticated } = useAuthStore();

  const [threads, setThreads] = useState<AiSessionThread[]>(() => [
    createEmptyThread("FILM_ADVISOR"),
  ]);
  const [activeThreadId, setActiveThreadId] = useState<string>(
    () => threads[0].id
  );
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  // Greeting defaults safely on SSR, updates smoothly on client
  const [greetingPrefix, setGreetingPrefix] = useState("Chào buổi tối");

  // Composer & mode state
  const [mode, setMode] = useState<AiAssistantMode>("FILM_ADVISOR");
  const [inputValue, setInputValue] = useState("");

  // Mode 1: Film Advisor options
  const [lightingCondition, setLightingCondition] =
    useState<LightingConditionCode>("GOLDEN_HOUR");
  const [filmFormat, setFilmFormat] = useState<FilmFormatCode>("FMT_135");
  const [preferredTone, setPreferredTone] = useState<
    PreferredColorToneCode | ""
  >("WARM_PASTEL");
  const [maxBudget, setMaxBudget] = useState("350000");

  // Mode 2: Archive roll & frame selector
  const [selectedRollId, setSelectedRollId] = useState(
    CURATED_ARCHIVE_ROLLS[0].id
  );
  const [selectedFrameId, setSelectedFrameId] = useState(
    CURATED_ARCHIVE_ROLLS[0].frames[0].id
  );

  // Mode 3: Search scope
  const [hybridScope, setHybridScope] = useState<
    "ALL" | "KNOWLEDGE" | "LABS" | "LISTINGS"
  >("ALL");

  const didLoadFromStorage = useRef(false);
  const didConsumeUrlQuery = useRef(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const threadsRef = useRef<AiSessionThread[]>(threads);
  threadsRef.current = threads;

  useEffect(() => {
    const hour = new Date().getHours();
    if (hour >= 5 && hour < 12) setGreetingPrefix("Chào buổi sáng");
    else if (hour >= 12 && hour < 18) setGreetingPrefix("Chào buổi chiều");
    else setGreetingPrefix("Chào buổi tối");

    if (!didLoadFromStorage.current) {
      didLoadFromStorage.current = true;
      try {
        const raw = ssrSafeLocalStorage.getItem(THREADS_STORAGE_KEY);
        if (typeof raw === "string" && raw) {
          const parsed = JSON.parse(raw) as AiSessionThread[];
          if (Array.isArray(parsed) && parsed.length > 0) {
            setThreads(parsed);
            setActiveThreadId(parsed[0].id);
            setMode(parsed[0].mode || "FILM_ADVISOR");
          }
        }
      } catch {
        // Bỏ qua dữ liệu lưu trữ cũ không hợp lệ
      }
    }
  }, []);

  useEffect(() => {
    if (!didLoadFromStorage.current) return;
    try {
      ssrSafeLocalStorage.setItem(
        THREADS_STORAGE_KEY,
        JSON.stringify(threads.slice(0, 15))
      );
    } catch {
      // Bỏ qua giới hạn dung lượng localStorage
    }
  }, [threads]);

  // Đồng bộ lịch sử hội thoại AI từ Backend nếu sẵn sàng (fallback an toàn về ssrSafeLocalStorage)
  const serverSessionsQuery = useQuery({
    queryKey: queryKeys.ai.chatSessions(),
    queryFn: () => aiAssistantApi.listChatSessions(),
    enabled: isAuthenticated,
    staleTime: 60_000,
    retry: false,
  });

  useEffect(() => {
    const remoteSessions = serverSessionsQuery.data?.items;
    if (!remoteSessions || remoteSessions.length === 0) return;
    setThreads((prev) => {
      const existingBackendIds = new Set(
        prev.map((t) => t.backendSessionId).filter((x): x is string => Boolean(x))
      );
      const additions: AiSessionThread[] = remoteSessions
        .filter((s) => s.sessionId && !existingBackendIds.has(s.sessionId))
        .map((s) => ({
          id: `srv-${s.sessionId}`,
          backendSessionId: s.sessionId,
          title: s.title?.trim() || "Cuộc trò chuyện trước đó",
          mode: "HYBRID_QA",
          updatedAt: s.updatedAt || s.createdAt || new Date().toISOString(),
          turns: [],
        }));
      return additions.length > 0 ? [...prev, ...additions] : prev;
    });
  }, [serverSessionsQuery.data]);

  // Archive data for Mode 2 (Scan Critique)
  const archiveRollsQuery = useQuery({
    queryKey: queryKeys.archive.rolls(),
    queryFn: archiveApi.listRolls,
    enabled: isAuthenticated && mode === "SCAN_CRITIQUE",
  });

  const realRolls = archiveRollsQuery.data || [];
  const availableRolls =
    realRolls.length > 0 ? realRolls : CURATED_ARCHIVE_ROLLS;

  useEffect(() => {
    if (
      availableRolls.length > 0 &&
      !availableRolls.some((r) => r.id === selectedRollId)
    ) {
      setSelectedRollId(availableRolls[0].id);
    }
  }, [availableRolls, selectedRollId]);

  const rollDetailQuery = useQuery({
    queryKey: queryKeys.archive.roll(selectedRollId),
    queryFn: () => archiveApi.getRollDetail(selectedRollId),
    enabled: Boolean(selectedRollId) && mode === "SCAN_CRITIQUE",
  });

  const selectedRoll =
    rollDetailQuery.data ||
    availableRolls.find((r) => r.id === selectedRollId) ||
    CURATED_ARCHIVE_ROLLS[0];
  const rollFrames = selectedRoll?.frames || [];

  useEffect(() => {
    if (
      rollFrames.length > 0 &&
      !rollFrames.some((f) => f.id === selectedFrameId)
    ) {
      setSelectedFrameId(rollFrames[0].id);
    }
  }, [rollFrames, selectedFrameId]);

  const activeThread = useMemo(
    () => threads.find((t) => t.id === activeThreadId) || threads[0],
    [threads, activeThreadId]
  );

  useEffect(() => {
    if (typeof messagesEndRef.current?.scrollIntoView === "function") {
      messagesEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [activeThread?.turns.length]);

  const appendTurnToThread = (
    threadId: string,
    turn: AiChatTurn,
    nextTitle?: string,
    backendSessionId?: string
  ) => {
    setThreads((prev) =>
      prev.map((item) => {
        if (item.id !== threadId) return item;
        return {
          ...item,
          backendSessionId: backendSessionId || item.backendSessionId,
          mode: turn.mode,
          title:
            nextTitle && item.turns.length === 0
              ? nextTitle.slice(0, 48)
              : item.title,
          updatedAt: new Date().toISOString(),
          turns: [...item.turns, turn],
        };
      })
    );
  };

  const askMutation = useMutation({
    mutationFn: async ({
      promptText,
      runMode,
      targetThreadId,
    }: {
      promptText: string;
      runMode: AiAssistantMode;
      targetThreadId: string;
    }) => {
      const userTurn: AiChatTurn = {
        id: `turn-u-${Date.now()}`,
        role: "user",
        mode: runMode,
        text: promptText,
        createdAt: new Date().toISOString(),
      };
      appendTurnToThread(targetThreadId, userTurn, promptText);

      if (runMode === "FILM_ADVISOR") {
        const parsedBudget = maxBudget ? Number(maxBudget) : undefined;
        const advice = await aiAssistantApi.adviseFilmStocks({
          shootingScenario: promptText,
          lightingCondition,
          filmFormat,
          preferredColorTone: preferredTone || undefined,
          maxBudgetPerRollVnd:
            parsedBudget && parsedBudget >= 50000 ? parsedBudget : undefined,
        });
        return {
          targetThreadId,
          assistantTurn: {
            id: `turn-a-${Date.now()}`,
            role: "assistant" as const,
            mode: runMode,
            text: advice.advisorSummary,
            createdAt: new Date().toISOString(),
            filmAdvice: advice,
          },
        };
      }

      if (runMode === "SCAN_CRITIQUE") {
        const targetFrame =
          rollFrames.find((f) => f.id === selectedFrameId) || rollFrames[0];
        if (!targetFrame) {
          throw new Error("Cuộn phim này chưa có khung hình nào để nhận xét.");
        }

        const critique = selectedRoll.isDemo
          ? buildDemoAiFeedback(targetFrame, promptText)
          : await archiveApi.diagnoseFrameQuality(targetFrame.id, {
              runVisionLlmStage2: true,
              forceReanalyze: true,
              userSymptomNote: promptText,
            });

        return {
          targetThreadId,
          assistantTurn: {
            id: `turn-a-${Date.now()}`,
            role: "assistant" as const,
            mode: runMode,
            text: critique.visionCritiqueVi,
            createdAt: new Date().toISOString(),
            scanCritique: {
              ...critique,
              frameLabel: formatFrameNumber(targetFrame.frameNumber),
              rollTitle: selectedRoll.rollTitle,
              thumbUrl: targetFrame.thumbUrl || targetFrame.webUrl,
            },
          },
        };
      }

      const targetThread = threadsRef.current.find((t) => t.id === targetThreadId);
      const hybrid = await aiAssistantApi.askHybridRagQuestion({
        q: promptText,
        scope: hybridScope,
        sessionId: targetThread?.backendSessionId,
        isAuthenticated,
      });

      return {
        targetThreadId,
        resolvedSessionId: hybrid.sessionId,
        assistantTurn: {
          id: `turn-a-${Date.now()}`,
          role: "assistant" as const,
          mode: runMode,
          text: hybrid.answerSummaryVi,
          createdAt: new Date().toISOString(),
          hybridCitations: hybrid.citations,
          ragMeta: hybrid.ragMeta,
        },
      };
    },
    onSuccess: ({ targetThreadId, assistantTurn, resolvedSessionId }) => {
      appendTurnToThread(targetThreadId, assistantTurn, undefined, resolvedSessionId);
    },
    onError: (err) => {
      notifyError("Trợ lý AI chưa thể phản hồi lúc này", parseApiError(err));
    },
  });

  // Handle ?q= from Home page search
  useEffect(() => {
    const initialQ = searchParams.get("q")?.trim();
    if (!initialQ || didConsumeUrlQuery.current) return;
    didConsumeUrlQuery.current = true;
    setMode("HYBRID_QA");
    setSearchParams({}, { replace: true });
    askMutation.mutate({
      promptText: initialQ,
      runMode: "HYBRID_QA",
      targetThreadId: activeThreadId,
    });
  }, [searchParams, setSearchParams, activeThreadId]);

  const handleCreateNewThread = () => {
    const fresh = createEmptyThread(mode);
    setThreads((prev) => [fresh, ...prev]);
    setActiveThreadId(fresh.id);
    setMobileSidebarOpen(false);
  };

  const handleDeleteThread = (threadId: string) => {
    setThreads((prev) => {
      const remaining = prev.filter((t) => t.id !== threadId);
      if (remaining.length === 0) {
        const fresh = createEmptyThread(mode);
        setActiveThreadId(fresh.id);
        return [fresh];
      }
      if (threadId === activeThreadId) {
        setActiveThreadId(remaining[0].id);
      }
      return remaining;
    });
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    const text =
      inputValue.trim() ||
      (mode === "SCAN_CRITIQUE"
        ? "Nhận xét giúp mình độ nét, ánh sáng và màu sắc của khung hình này"
        : "");
    if (!text || askMutation.isPending) return;
    setInputValue("");
    askMutation.mutate({
      promptText: text,
      runMode: mode,
      targetThreadId: activeThread.id,
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend(e);
    }
  };

  const firstName =
    user?.fullName?.split(" ").filter(Boolean).slice(-1)[0] || "bạn";
  const currentModeMeta =
    MODE_OPTIONS.find((item) => item.id === mode) || MODE_OPTIONS[0];
  const hasTurns = activeThread.turns.length > 0;

  const sidebarContent = (
    <div className="flex flex-col h-full">
      <div className="p-3.5 border-b border-border flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={handleCreateNewThread}
          className="flex-1 inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-canvas border border-border text-xs font-medium text-ink hover:border-terracotta hover:text-terracotta-cta transition-colors cursor-pointer"
        >
          <MessageSquarePlus className="w-4 h-4 text-terracotta-cta shrink-0" />
          <span>Cuộc trò chuyện mới</span>
        </button>
        <button
          type="button"
          onClick={() => setMobileSidebarOpen(false)}
          className="md:hidden p-1.5 text-ink-muted hover:text-ink"
          aria-label="Đóng lịch sử trò chuyện"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-2.5 space-y-1">
        <p className="px-2.5 py-1 text-[11px] font-medium text-ink-muted">
          Gần đây
        </p>
        {threads.map((thread) => {
          const isCurrent = thread.id === activeThread.id;
          return (
            <div
              key={thread.id}
              className={cn(
                "group flex items-center justify-between gap-1 rounded-xl px-2.5 py-2 text-xs transition-colors",
                isCurrent
                  ? "bg-canvas border border-border text-ink font-medium shadow-[var(--shadow-editorial-sm)]"
                  : "text-ink-secondary hover:bg-canvas/70 hover:text-ink"
              )}
            >
              <button
                type="button"
                onClick={() => {
                  setActiveThreadId(thread.id);
                  setMode(thread.mode || "FILM_ADVISOR");
                  setMobileSidebarOpen(false);
                }}
                className="flex-1 text-left truncate cursor-pointer"
              >
                {thread.title}
              </button>
              <button
                type="button"
                aria-label={`Xóa hội thoại ${thread.title}`}
                onClick={() => handleDeleteThread(thread.id)}
                className="opacity-0 group-hover:opacity-100 p-1 text-ink-muted hover:text-brick-text transition-opacity cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="flex h-[calc(100vh-4rem)] bg-[#FFFFFF] overflow-hidden relative">
      {/* Desktop Claude Sidebar (260px #FAFAFA) */}
      <aside className="hidden md:flex w-[260px] shrink-0 bg-[#FAFAFA] border-r border-border flex-col">
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar Overlay */}
      {mobileSidebarOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-ink/30"
            onClick={() => setMobileSidebarOpen(false)}
          />
          <aside className="relative w-[260px] max-w-[82vw] bg-[#FAFAFA] border-r border-border h-full z-10">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Center Claude Workspace (#FFFFFF, inner 760px) */}
      <main className="flex-1 flex flex-col bg-[#FFFFFF] min-w-0 relative">
        <div className="md:hidden px-4 py-2.5 border-b border-border flex items-center justify-between bg-[#FAFAFA]">
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(true)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-ink"
          >
            <Menu className="w-4 h-4" />
            <span>Lịch sử trò chuyện</span>
          </button>
          <button
            type="button"
            onClick={handleCreateNewThread}
            className="text-xs font-medium text-terracotta-cta"
          >
            + Mới
          </button>
        </div>

        {/* Scrollable Thread Canvas */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 pt-8 pb-6">
          <div className="max-w-[760px] mx-auto w-full space-y-6">
            {!hasTurns ? (
              <div className="pt-8 sm:pt-14 pb-6 text-center space-y-6">
                <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-terracotta-subtle text-terracotta-cta mx-auto">
                  <AnalogMark className="w-6 h-6" />
                </div>

                <div className="space-y-2">
                  <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-ink tracking-tight">
                    {greetingPrefix}, {firstName}
                  </h1>
                  <p className="text-sm sm:text-base text-ink-secondary max-w-lg mx-auto leading-relaxed">
                    Trợ lý nhiếp ảnh phim luôn sẵn sàng gợi ý cuộn phim hợp nắng gió, nhận xét ảnh scan và tìm tiệm Lab uy tín giúp bạn.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-left pt-2">
                  {STARTER_PROMPTS.map((starter) => (
                    <button
                      key={starter.title}
                      type="button"
                      onClick={() => {
                        setMode(starter.mode);
                        setInputValue(starter.prompt);
                      }}
                      className="rounded-[var(--radius-card)] bg-surface border border-border p-4 hover:border-terracotta/50 hover:bg-terracotta-subtle/30 transition-all space-y-1.5 cursor-pointer"
                    >
                      <p className="text-xs font-semibold text-terracotta-cta">
                        {starter.title}
                      </p>
                      <p className="text-xs text-ink-secondary line-clamp-2 leading-relaxed">
                        &ldquo;{starter.prompt}&rdquo;
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-6">
                {activeThread.turns.map((turn) => {
                  if (turn.role === "user") {
                    return (
                      <div key={turn.id} className="flex justify-end">
                        <div className="max-w-[85%] rounded-2xl bg-surface border border-border px-4 py-3 text-sm text-ink leading-relaxed">
                          {turn.text}
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div key={turn.id} className="flex items-start gap-3.5">
                      <div className="w-8 h-8 rounded-full bg-terracotta-subtle text-terracotta-cta flex items-center justify-center shrink-0 mt-0.5">
                        <Sparkles className="w-4 h-4" />
                      </div>

                      <div className="flex-1 min-w-0 space-y-4">
                        <MarkdownContent content={turn.text} />

                        {turn.ragMeta?.safetyWarningAttached && (
                          <div className="rounded-xl bg-terracotta-subtle/60 border border-terracotta/30 p-3.5 text-xs space-y-1">
                            <p className="font-semibold text-terracotta-cta inline-flex items-center gap-1.5">
                              <ShieldAlert className="w-4 h-4 shrink-0" />
                              Lưu ý an toàn hóa chất buồng tối
                            </p>
                            <p className="text-ink leading-relaxed">
                              {turn.ragMeta.safetyNoticeVi ||
                                "Luôn đeo găng tay Nitrile, kính bảo hộ và thao tác ở nơi thông gió tốt khi pha chế hóa chất tráng phim."}
                            </p>
                          </div>
                        )}

                        {turn.ragMeta?.abstained && (
                          <div className="rounded-xl bg-surface border border-border p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="text-ink-secondary">
                              Chưa có tài liệu xác thực cho câu hỏi này — bạn có thể hỏi thêm cộng đồng nhiếp ảnh phim AnalogHub.
                            </span>
                            <Link
                              to="/community"
                              className="inline-flex items-center gap-1 font-semibold text-terracotta-cta hover:underline shrink-0"
                            >
                              Đặt câu hỏi tại Cộng đồng AnalogHub
                            </Link>
                          </div>
                        )}

                        {/* Mode 1 Output Cards: Recommended Film Stocks & Labs */}
                        {turn.filmAdvice && (
                          <div className="space-y-4">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              {turn.filmAdvice.films.map((film) => (
                                <article
                                  key={`${film.brand}-${film.name}-${film.rank}`}
                                  className="rounded-[var(--radius-card)] bg-surface border border-border p-4 space-y-2.5"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <Badge variant="terracotta" size="sm">
                                      Gợi ý #{film.rank}
                                    </Badge>
                                    <span className="text-xs font-medium text-ink-muted">
                                      ISO {film.iso} · EI khuyên dùng {film.recommendedEiRating}
                                    </span>
                                  </div>

                                  <h3 className="font-serif text-lg font-semibold text-ink">
                                    {film.brand} {film.name}
                                  </h3>

                                  <p className="text-xs text-ink-secondary">
                                    {film.filmFormatLabel} · {film.processLabel} · Scan hợp với{" "}
                                    {film.scannerPairingLabel}
                                  </p>

                                  <p className="text-xs text-ink leading-relaxed bg-canvas border border-border rounded-xl p-2.5">
                                    {film.exposureAdvice}
                                  </p>
                                </article>
                              ))}
                            </div>

                            {turn.filmAdvice.suggestedLabs.length > 0 && (
                              <div className="rounded-[var(--radius-card)] bg-surface border border-border p-4 space-y-2.5">
                                <p className="text-xs font-semibold text-ink">
                                  Phòng Lab phù hợp để gửi cuộn phim này
                                </p>
                                <div className="grid grid-cols-1 gap-2">
                                  {turn.filmAdvice.suggestedLabs.map((lab) => (
                                    <Link
                                      key={lab.slug}
                                      to={`/labs/${lab.slug}`}
                                      className="rounded-xl bg-canvas border border-border p-3 flex items-center justify-between gap-3 hover:border-terracotta/50 transition-colors"
                                    >
                                      <div className="min-w-0">
                                        <p className="text-sm font-semibold text-ink truncate">
                                          {lab.name}
                                        </p>
                                        <p className="text-xs text-ink-secondary truncate">
                                          {lab.fullAddress}
                                        </p>
                                      </div>
                                      <span className="text-xs font-semibold text-terracotta-cta shrink-0">
                                        {lab.minPriceVnd
                                          ? `Từ ${formatVnd(lab.minPriceVnd)}`
                                          : "Xem tiệm"}
                                      </span>
                                    </Link>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        )}

                        {/* Mode 2 Output Card: Human-friendly Scan Critique */}
                        {turn.scanCritique && (
                          <div className="rounded-[var(--radius-card)] bg-surface border border-border p-4 space-y-3">
                            <div className="flex items-center gap-3">
                              {turn.scanCritique.thumbUrl && (
                                <img
                                  src={turn.scanCritique.thumbUrl}
                                  alt={turn.scanCritique.frameLabel || "Khung phim"}
                                  className="w-16 h-16 rounded-xl object-cover border border-border shrink-0"
                                />
                              )}
                              <div>
                                <Badge variant="sage" size="sm">
                                  {turn.scanCritique.summaryLabel}
                                </Badge>
                                <p className="text-xs font-semibold text-ink mt-1">
                                  {turn.scanCritique.rollTitle} · Khung{" "}
                                  {turn.scanCritique.frameLabel}
                                </p>
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                              <div className="rounded-xl bg-canvas border border-border p-3">
                                <p className="font-semibold text-ink">Độ nét</p>
                                <p className="text-ink-secondary mt-0.5">
                                  {turn.scanCritique.sharpnessSummaryVi}
                                </p>
                              </div>
                              <div className="rounded-xl bg-canvas border border-border p-3">
                                <p className="font-semibold text-ink">Phơi sáng</p>
                                <p className="text-ink-secondary mt-0.5">
                                  {turn.scanCritique.exposureSummaryVi}
                                </p>
                              </div>
                              <div className="rounded-xl bg-canvas border border-border p-3">
                                <p className="font-semibold text-ink">Màu sắc</p>
                                <p className="text-ink-secondary mt-0.5">
                                  {turn.scanCritique.colorSummaryVi}
                                </p>
                              </div>
                              <div className="rounded-xl bg-canvas border border-border p-3">
                                <p className="font-semibold text-ink">Bề mặt phim</p>
                                <p className="text-ink-secondary mt-0.5">
                                  {turn.scanCritique.surfaceSummaryVi}
                                </p>
                              </div>
                            </div>

                            <div className="rounded-xl bg-terracotta-subtle/60 border border-terracotta/25 p-3 text-xs">
                              <p className="font-semibold text-terracotta-cta">
                                Gợi ý từ Trợ lý AI
                              </p>
                              <p className="text-ink mt-0.5">
                                {turn.scanCritique.recommendedActionVi}
                              </p>
                            </div>
                          </div>
                        )}

                        {/* Mode 3 Output Cards: Hybrid Knowledge + Labs + Camera Citations */}
                        {turn.hybridCitations && (
                          <div className="space-y-3">
                            {turn.hybridCitations.knowledgeItems.length > 0 && (
                              <div className="space-y-2">
                                <p className="text-xs font-semibold text-ink inline-flex items-center gap-1.5">
                                  <BookOpen className="w-3.5 h-3.5 text-terracotta-cta" />
                                  Bài viết chuyên gia liên quan
                                </p>
                                {turn.hybridCitations.knowledgeItems.map((k, idx) => (
                                  <Link
                                    key={`${k.articleSlug}-${idx}`}
                                    to={`/community/articles/${k.articleSlug}`}
                                    className="block rounded-xl bg-surface border border-border p-3.5 hover:border-terracotta/50 transition-colors space-y-1"
                                  >
                                    <p className="text-sm font-semibold text-ink">
                                      {k.title}
                                    </p>
                                    <p className="text-xs text-ink-secondary line-clamp-2">
                                      {k.snippet}
                                    </p>
                                  </Link>
                                ))}
                              </div>
                            )}

                            {turn.hybridCitations.labItems.length > 0 && (
                              <div className="space-y-2">
                                <p className="text-xs font-semibold text-ink inline-flex items-center gap-1.5">
                                  <MapPin className="w-3.5 h-3.5 text-terracotta-cta" />
                                  Phòng Lab đề xuất
                                </p>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                  {turn.hybridCitations.labItems.map((lab) => (
                                    <Link
                                      key={lab.slug}
                                      to={`/labs/${lab.slug}`}
                                      className="rounded-xl bg-surface border border-border p-3 hover:border-terracotta/50 transition-colors space-y-1"
                                    >
                                      <p className="text-sm font-semibold text-ink truncate">
                                        {lab.name}
                                      </p>
                                      <p className="text-xs text-ink-secondary truncate">
                                        {lab.fullAddress}
                                      </p>
                                      {lab.minPriceVnd && (
                                        <p className="text-xs font-medium text-terracotta-cta">
                                          Từ {formatVnd(lab.minPriceVnd)}
                                        </p>
                                      )}
                                    </Link>
                                  ))}
                                </div>
                              </div>
                            )}

                            {turn.hybridCitations.listingItems.length > 0 && (
                              <div className="space-y-2">
                                <p className="text-xs font-semibold text-ink inline-flex items-center gap-1.5">
                                  <Camera className="w-3.5 h-3.5 text-terracotta-cta" />
                                  Máy ảnh &amp; ống kính phù hợp trên Chợ
                                </p>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                  {turn.hybridCitations.listingItems.map((item) => (
                                    <Link
                                      key={item.slug}
                                      to={`/marketplace/${item.slug}`}
                                      className="rounded-xl bg-surface border border-border p-3 hover:border-terracotta/50 transition-colors space-y-1"
                                    >
                                      <p className="text-sm font-semibold text-ink truncate">
                                        {item.title}
                                      </p>
                                      <p className="text-xs text-ink-secondary">
                                        {item.conditionLabel} ·{" "}
                                        <span className="font-semibold text-terracotta-cta">
                                          {formatVnd(item.priceVnd)}
                                        </span>
                                      </p>
                                    </Link>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}

                {askMutation.isPending && (
                  <div className="flex items-center gap-3 text-xs text-ink-muted">
                    <Loader2 className="w-4 h-4 animate-spin text-terracotta-cta" />
                    <span>Trợ lý AnalogHub đang suy nghĩ câu trả lời cho bạn...</span>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>
            )}
          </div>
        </div>

        {/* Floating Claude Composer Box (Bottom Center 760px) */}
        <div className="px-4 sm:px-6 pb-5 pt-2 bg-gradient-to-t from-[#FFFFFF] via-[#FFFFFF] to-transparent">
          <div className="max-w-[760px] mx-auto w-full">
            <form
              onSubmit={handleSend}
              className="rounded-[22px] bg-[#FFFFFF] border border-border-strong shadow-[var(--shadow-editorial-float)] p-3 sm:p-4 space-y-3"
            >
              {/* 3 Mode Switcher Pills */}
              <div className="flex flex-wrap items-center gap-1.5">
                {MODE_OPTIONS.map((opt) => {
                  const active = mode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setMode(opt.id)}
                      className={cn(
                        "inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border transition-colors cursor-pointer",
                        active
                          ? "bg-terracotta-subtle border-terracotta/40 text-terracotta-cta"
                          : "bg-surface border-border text-ink-secondary hover:text-ink"
                      )}
                    >
                      {opt.id === "FILM_ADVISOR" && <Film className="w-3.5 h-3.5" />}
                      {opt.id === "SCAN_CRITIQUE" && (
                        <ImageIcon className="w-3.5 h-3.5" />
                      )}
                      {opt.id === "HYBRID_QA" && <Search className="w-3.5 h-3.5" />}
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Mode-Specific Compact Context Selectors */}
              {mode === "FILM_ADVISOR" && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <Select
                    aria-label="Điều kiện ánh sáng"
                    options={LIGHTING_OPTIONS}
                    value={lightingCondition}
                    onChange={(e) =>
                      setLightingCondition(e.target.value as LightingConditionCode)
                    }
                    className="h-8 text-xs"
                  />
                  <Select
                    aria-label="Khổ phim"
                    options={FORMAT_OPTIONS}
                    value={filmFormat}
                    onChange={(e) =>
                      setFilmFormat(e.target.value as FilmFormatCode)
                    }
                    className="h-8 text-xs"
                  />
                  <Select
                    aria-label="Tông màu yêu thích"
                    options={TONE_OPTIONS}
                    value={preferredTone}
                    onChange={(e) =>
                      setPreferredTone(
                        e.target.value as PreferredColorToneCode | ""
                      )
                    }
                    className="h-8 text-xs"
                  />
                  <Select
                    aria-label="Ngân sách mỗi cuộn"
                    options={[
                      { value: "250000", label: "Dưới 250k / cuộn" },
                      { value: "350000", label: "Dưới 350k / cuộn" },
                      { value: "500000", label: "Dưới 500k / cuộn" },
                      { value: "1000000", label: "Mọi ngân sách" },
                    ]}
                    value={maxBudget}
                    onChange={(e) => setMaxBudget(e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>
              )}

              {mode === "SCAN_CRITIQUE" && (
                <div className="space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="sm:w-64">
                      <Select
                        aria-label="Chọn cuộn phim trong Kho ảnh số"
                        options={availableRolls.map((r) => ({
                          value: r.id,
                          label: r.rollTitle,
                        }))}
                        value={selectedRollId}
                        onChange={(e) => setSelectedRollId(e.target.value)}
                        className="h-8 text-xs"
                      />
                    </div>
                    <span className="text-[11px] text-ink-muted">
                      Bấm chọn trực tiếp khung hình bạn muốn Trợ lý AI nhận xét ({rollFrames.length}{" "}
                      khung)
                    </span>
                  </div>

                  {rollFrames.length > 0 ? (
                    <div
                      role="listbox"
                      aria-label="Lưới chọn khung hình nhận xét AI"
                      className="grid grid-cols-4 sm:grid-cols-6 gap-2 max-h-36 overflow-y-auto pr-1"
                    >
                      {rollFrames.map((frame) => {
                        const isPicked = frame.id === selectedFrameId;
                        const label = formatFrameNumber(frame.frameNumber);
                        const thumb = frame.thumbUrl || frame.webUrl;
                        return (
                          <button
                            key={frame.id}
                            type="button"
                            role="option"
                            aria-selected={isPicked}
                            aria-label={`Chọn khung ${label}`}
                            onClick={() => setSelectedFrameId(frame.id)}
                            className={cn(
                              "relative aspect-[3/2] rounded-lg overflow-hidden border bg-[#1F1D1B] flex items-center justify-center transition-all cursor-pointer",
                              isPicked
                                ? "border-terracotta ring-2 ring-terracotta/40"
                                : "border-border opacity-80 hover:opacity-100 hover:border-border-strong"
                            )}
                          >
                            {thumb ? (
                              <img
                                src={thumb}
                                alt={`Khung ${label}`}
                                loading="lazy"
                                className="w-full h-full object-contain"
                              />
                            ) : (
                              <Film className="w-4 h-4 text-white/40" />
                            )}
                            <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/70 text-[10px] font-mono text-white leading-none">
                              {label}
                            </span>
                            {isPicked && (
                              <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-terracotta-cta text-white flex items-center justify-center">
                                <Check className="w-2.5 h-2.5" />
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-xs text-ink-muted">Đang tải khung hình của cuộn phim...</p>
                  )}
                </div>
              )}

              {mode === "HYBRID_QA" && (
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-ink-secondary">
                  <span>Phạm vi tìm:</span>
                  {(
                    [
                      { id: "ALL", label: "Tất cả" },
                      { id: "KNOWLEDGE", label: "Cẩm nang chuyên gia" },
                      { id: "LABS", label: "Phòng Lab" },
                      { id: "LISTINGS", label: "Máy ảnh C2C" },
                    ] as const
                  ).map((sc) => (
                    <button
                      key={sc.id}
                      type="button"
                      onClick={() => setHybridScope(sc.id)}
                      className={cn(
                        "px-2.5 py-0.5 rounded-full border cursor-pointer transition-colors",
                        hybridScope === sc.id
                          ? "bg-ink text-white border-ink"
                          : "bg-surface border-border text-ink-secondary hover:text-ink"
                      )}
                    >
                      {sc.label}
                    </button>
                  ))}
                </div>
              )}

              {/* Prompt Input + Terracotta ↑ Send Button */}
              <div className="flex items-end gap-2.5">
                <textarea
                  rows={2}
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder={currentModeMeta.placeholder}
                  className="flex-1 resize-none bg-transparent text-sm sm:text-base text-ink placeholder-ink-muted focus:outline-none py-1.5"
                />
                <button
                  type="submit"
                  aria-label="Gửi cho Trợ lý AI"
                  disabled={
                    askMutation.isPending ||
                    (mode !== "SCAN_CRITIQUE" && !inputValue.trim())
                  }
                  className="w-10 h-10 rounded-full bg-[#C6613F] hover:bg-terracotta-hover text-white flex items-center justify-center shrink-0 transition-colors disabled:opacity-45 cursor-pointer"
                >
                  {askMutation.isPending ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <ArrowUp className="w-5 h-5" />
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      </main>
    </div>
  );
}
