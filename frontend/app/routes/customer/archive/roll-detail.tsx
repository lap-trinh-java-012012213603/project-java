import React, { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Calendar,
  Camera,
  Check,
  CheckSquare,
  Clock,
  Disc,
  Download,
  Edit3,
  Eye,
  Film,
  Grid,
  Heart,
  LayoutGrid,
  RefreshCw,
  Sparkles,
  Square,
  X,
} from "lucide-react";
import { Link, useParams } from "react-router";
import { archiveApi } from "@/features/archive/api/archiveApi";
import { FrameInspectorDrawer } from "@/features/archive/components/FrameInspectorDrawer";
import {
  buildDemoAiFeedback,
  CURATED_ARCHIVE_ALBUMS,
  CURATED_ARCHIVE_ROLLS,
  formatFrameNumber,
} from "@/features/archive/data/curatedArchiveFallback";
import type {
  ArchiveFrame,
  ArchiveRoll,
  ConsumerAiFeedback,
  FrameDownloadLink,
  FrameExifNotes,
} from "@/features/archive/types";
import { queryKeys } from "@/shared/api/queryKeys";
import { Badge } from "@/shared/components/ui/Badge";
import { Button } from "@/shared/components/ui/Button";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { Input } from "@/shared/components/ui/Input";
import { Modal } from "@/shared/components/ui/Modal";
import { Select } from "@/shared/components/ui/Select";
import { Skeleton } from "@/shared/components/ui/Skeleton";
import { Tabs } from "@/shared/components/ui/Tabs";
import { useAuthStore } from "@/shared/stores/useAuthStore";
import { notifyError, notifyInfo, notifySuccess } from "@/shared/stores/useToastStore";
import { cn } from "@/shared/utils/cn";
import {
  formatDateVi,
  formatDaysRemainingVi,
  formatFileSizeVi,
  formatProcessLabel,
  formatScannerLabel,
} from "@/shared/utils/formatters";

const SCANNER_EDIT_OPTIONS = [
  { value: "", label: "Giữ nguyên / Tự động nhận diện" },
  { value: "NORITSU_HS1800", label: "Noritsu HS-1800" },
  { value: "NORITSU_LS600", label: "Noritsu LS-600" },
  { value: "FRONTIER_SP3000", label: "Fuji Frontier SP-3000" },
  { value: "FRONTIER_SP500", label: "Fuji Frontier SP-500" },
  { value: "HASSELBLAD_FLEXTIGHT", label: "Hasselblad Flextight X5" },
  { value: "DSLR_SCAN", label: "Số hóa chuẩn màu Full-Frame" },
];

export default function ArchiveRollDetailPage() {
  const { rollId = "" } = useParams();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const queryClient = useQueryClient();

  const initialDemoRoll = useMemo(
    () => CURATED_ARCHIVE_ROLLS.find((item) => item.id === rollId) || null,
    [rollId]
  );
  const isDemoRoll = Boolean(initialDemoRoll);

  const [demoRoll, setDemoRoll] = useState<ArchiveRoll | null>(initialDemoRoll);
  useEffect(() => {
    setDemoRoll(initialDemoRoll);
  }, [initialDemoRoll]);

  const rollQuery = useQuery({
    queryKey: queryKeys.archive.roll(rollId),
    queryFn: () => archiveApi.getRollDetail(rollId),
    enabled: Boolean(rollId) && !isDemoRoll,
    retry: 1,
  });

  const albumsQuery = useQuery({
    queryKey: queryKeys.archive.albums(),
    queryFn: archiveApi.listAlbums,
    enabled: isAuthenticated && !isDemoRoll,
    retry: 1,
  });

  const roll = isDemoRoll ? demoRoll : rollQuery.data || null;
  const albums = isDemoRoll ? CURATED_ARCHIVE_ALBUMS : albumsQuery.data || [];

  const [viewMode, setViewMode] = useState<"grid" | "contact-sheet">("grid");
  const [onlyFavorites, setOnlyFavorites] = useState(false);

  // Multi-select mode for batch favorite & quick download
  const [multiSelectMode, setMultiSelectMode] = useState(false);
  const [selectedFrameIds, setSelectedFrameIds] = useState<string[]>([]);
  const [isBatchProcessing, setIsBatchProcessing] = useState(false);

  // Frame Inspector + Lightbox state
  const [selectedFrameId, setSelectedFrameId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  // Cached AI diagnostic feedback per frameId
  const [aiFeedbackByFrameId, setAiFeedbackByFrameId] = useState<
    Record<string, ConsumerAiFeedback>
  >({});

  // Edit roll metadata modal
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editAlbumId, setEditAlbumId] = useState("");
  const [editCamera, setEditCamera] = useState("");
  const [editLens, setEditLens] = useState("");
  const [editIso, setEditIso] = useState("");
  const [editShotDate, setEditShotDate] = useState("");
  const [editScanner, setEditScanner] = useState("");

  // Batch download modal
  const [batchModalOpen, setBatchModalOpen] = useState(false);
  const [batchLinks, setBatchLinks] = useState<FrameDownloadLink[]>([]);

  useEffect(() => {
    if (!roll || !editModalOpen) return;
    setEditTitle(roll.rollTitle || "");
    setEditAlbumId(roll.albumId || "");
    setEditCamera(roll.cameraModel || "");
    setEditLens(roll.lensModel || "");
    setEditIso(roll.shotIso ? String(roll.shotIso) : "");
    setEditShotDate(roll.shotDate ? roll.shotDate.slice(0, 10) : "");
    setEditScanner(roll.scanScannerModel || "");
  }, [roll, editModalOpen]);

  const allFrames = roll?.frames || [];
  const visibleFrames = useMemo(() => {
    if (!onlyFavorites) return allFrames;
    return allFrames.filter((f) => f.isFavorite);
  }, [allFrames, onlyFavorites]);

  const selectedFrame = useMemo(() => {
    if (!selectedFrameId) return null;
    return allFrames.find((f) => f.id === selectedFrameId) || null;
  }, [allFrames, selectedFrameId]);

  const favoriteCount = useMemo(
    () => allFrames.filter((f) => f.isFavorite).length,
    [allFrames]
  );

  const albumOptions = useMemo(
    () => [
      { value: "", label: "Không thuộc album nào" },
      ...albums.map((a) => ({ value: a.id, label: a.title })),
    ],
    [albums]
  );

  // Mutations
  const toggleFavoriteMutation = useMutation({
    mutationFn: async (frame: ArchiveFrame) => {
      const nextFav = !frame.isFavorite;
      if (isDemoRoll) {
        return { ...frame, isFavorite: nextFav };
      }
      return archiveApi.updateFrame(frame.id, { isFavorite: nextFav });
    },
    onSuccess: (updated) => {
      if (isDemoRoll) {
        setDemoRoll((prev) =>
          prev
            ? {
                ...prev,
                frames: prev.frames.map((f) => (f.id === updated.id ? updated : f)),
              }
            : prev
        );
      } else {
        queryClient.setQueryData<ArchiveRoll | undefined>(
          queryKeys.archive.roll(rollId),
          (old) =>
            old
              ? {
                  ...old,
                  frames: old.frames.map((f) => (f.id === updated.id ? updated : f)),
                }
              : old
        );
      }
      notifySuccess(
        updated.isFavorite ? "Đã thêm vào ảnh yêu thích" : "Đã bỏ khỏi ảnh yêu thích"
      );
    },
    onError: (err: Error) => {
      notifyError("Không thể cập nhật trạng thái yêu thích", err.message);
    },
  });

  const saveExifMutation = useMutation({
    mutationFn: async ({
      frameId,
      notes,
    }: {
      frameId: string;
      notes: FrameExifNotes;
    }) => {
      if (isDemoRoll) {
        const target = allFrames.find((f) => f.id === frameId);
        return {
          ...(target || { id: frameId, frameNumber: 1, isFavorite: false }),
          exifMetadata: notes,
        };
      }
      return archiveApi.updateFrame(frameId, { exifMetadata: notes });
    },
    onSuccess: (updated) => {
      if (isDemoRoll) {
        setDemoRoll((prev) =>
          prev
            ? {
                ...prev,
                frames: prev.frames.map((f) => (f.id === updated.id ? updated : f)),
              }
            : prev
        );
      } else {
        queryClient.setQueryData<ArchiveRoll | undefined>(
          queryKeys.archive.roll(rollId),
          (old) =>
            old
              ? {
                  ...old,
                  frames: old.frames.map((f) => (f.id === updated.id ? updated : f)),
                }
              : old
        );
      }
      notifySuccess("Đã lưu ghi chú khung hình");
    },
    onError: (err: Error) => {
      notifyError("Không thể lưu ghi chú khung hình", err.message);
    },
  });

  const updateRollMetadataMutation = useMutation({
    mutationFn: async () => {
      const parsedIso = editIso.trim() ? Number(editIso.trim()) : null;
      const payload = {
        rollTitle: editTitle.trim() || undefined,
        albumId: editAlbumId || null,
        cameraModel: editCamera.trim() || undefined,
        lensModel: editLens.trim() || undefined,
        shotIso: parsedIso && Number.isFinite(parsedIso) ? parsedIso : null,
        shotDate: editShotDate || null,
        scanScannerModel: editScanner || undefined,
      };
      if (isDemoRoll && demoRoll) {
        return {
          ...demoRoll,
          ...payload,
          rollTitle: payload.rollTitle || demoRoll.rollTitle,
        };
      }
      return archiveApi.updateRollMetadata(rollId, payload);
    },
    onSuccess: (updated) => {
      if (isDemoRoll) {
        setDemoRoll(updated);
      } else {
        queryClient.setQueryData(queryKeys.archive.roll(rollId), updated);
        queryClient.invalidateQueries({ queryKey: queryKeys.archive.rolls() });
      }
      setEditModalOpen(false);
      notifySuccess("Đã cập nhật ghi chú cuộn phim");
    },
    onError: (err: Error) => {
      notifyError("Không thể cập nhật cuộn phim", err.message);
    },
  });

  const regenerateContactSheetMutation = useMutation({
    mutationFn: async () => {
      if (isDemoRoll) {
        return { refreshed: true };
      }
      return archiveApi.regenerateContactSheet(rollId);
    },
    onSuccess: () => {
      if (!isDemoRoll) {
        queryClient.invalidateQueries({ queryKey: queryKeys.archive.roll(rollId) });
      }
      notifySuccess("Đã cập nhật Bảng Contact Sheet mới nhất");
    },
    onError: (err: Error) => {
      notifyError("Không thể tạo lại Contact Sheet", err.message);
    },
  });

  const downloadSingleMutation = useMutation({
    mutationFn: async (frame: ArchiveFrame) => {
      if (isDemoRoll) {
        return frame.webUrl || frame.thumbUrl || "";
      }
      return archiveApi.getFrameDownloadUrl(frame.id);
    },
    onSuccess: (url, frame) => {
      if (!url) {
        notifyInfo("Chưa có file ảnh gốc cho khung hình này");
        return;
      }
      if (typeof window !== "undefined") {
        window.open(url, "_blank", "noopener,noreferrer");
      }
      notifySuccess(
        `Đang mở tải xuống khung ${formatFrameNumber(frame.frameNumber)}`
      );
    },
    onError: (err: Error) => {
      notifyError("Không thể tạo liên kết tải ảnh", err.message);
    },
  });

  const batchDownloadMutation = useMutation({
    mutationFn: async () => {
      if (isDemoRoll && roll) {
        return roll.frames.map((f) => ({
          frameNumber: f.frameNumber,
          fileName: `frame_${String(f.frameNumber).padStart(2, "0")}.jpg`,
          downloadUrl: f.webUrl || f.thumbUrl || "",
        }));
      }
      return archiveApi.getRollDownloadLinks(rollId);
    },
    onSuccess: (links) => {
      setBatchLinks(links);
      setBatchModalOpen(true);
    },
    onError: (err: Error) => {
      notifyError("Không thể lấy danh sách tải trọn bộ", err.message);
    },
  });

  const aiDiagnoseMutation = useMutation({
    mutationFn: async ({
      frame,
      symptomNote,
    }: {
      frame: ArchiveFrame;
      symptomNote?: string;
    }) => {
      if (isDemoRoll) {
        return {
          frameId: frame.id,
          feedback: buildDemoAiFeedback(frame, symptomNote),
        };
      }
      const feedback = await archiveApi.diagnoseFrameQuality(frame.id, {
        runVisionLlmStage2: true,
        forceReanalyze: Boolean(symptomNote?.trim()),
        userSymptomNote: symptomNote?.trim() || undefined,
      });
      return { frameId: frame.id, feedback };
    },
    onSuccess: ({ frameId, feedback }) => {
      setAiFeedbackByFrameId((prev) => ({ ...prev, [frameId]: feedback }));
      notifySuccess("Trợ lý AI đã hoàn tất nhận xét khung hình");
    },
    onError: (err: Error) => {
      notifyError("Trợ lý AI tạm bận", err.message);
    },
  });

  const handleOpenInspector = (frame: ArchiveFrame, openLightbox = false) => {
    setSelectedFrameId(frame.id);
    if (openLightbox) {
      setDrawerOpen(false);
      setLightboxOpen(true);
    } else {
      setLightboxOpen(false);
      setDrawerOpen(true);
    }
  };

  const toggleSelectFrame = (frameId: string) => {
    setSelectedFrameIds((prev) =>
      prev.includes(frameId) ? prev.filter((id) => id !== frameId) : [...prev, frameId]
    );
  };

  const handleBulkFavoriteSelected = async () => {
    const targets = visibleFrames.filter(
      (f) => selectedFrameIds.includes(f.id) && !f.isFavorite
    );
    if (targets.length === 0) {
      notifyInfo("Các khung hình đã chọn đều nằm trong danh sách yêu thích.");
      return;
    }
    setIsBatchProcessing(true);
    try {
      await Promise.all(targets.map((frame) => toggleFavoriteMutation.mutateAsync(frame)));
      notifySuccess(`Đã thả tim ${targets.length} khung hình đã chọn`);
      setSelectedFrameIds([]);
      setMultiSelectMode(false);
    } catch {
      // Lỗi từng khung đã được hiển thị qua mutation
    } finally {
      setIsBatchProcessing(false);
    }
  };

  const handleBulkDownloadSelected = async () => {
    const targets = visibleFrames.filter((f) => selectedFrameIds.includes(f.id));
    if (targets.length === 0) return;
    setIsBatchProcessing(true);
    try {
      const links: FrameDownloadLink[] = await Promise.all(
        targets.map(async (frame) => {
          const downloadUrl = isDemoRoll
            ? frame.webUrl || frame.thumbUrl || ""
            : await archiveApi.getFrameDownloadUrl(frame.id);
          return {
            frameNumber: frame.frameNumber,
            fileName: `frame_${String(frame.frameNumber).padStart(2, "0")}.jpg`,
            downloadUrl,
          };
        })
      );
      setBatchLinks(links.filter((l) => Boolean(l.downloadUrl)));
      setBatchModalOpen(true);
    } catch (err) {
      notifyError(
        "Không thể chuẩn bị liên kết tải các khung đã chọn",
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setIsBatchProcessing(false);
    }
  };

  if (rollQuery.isLoading && !isDemoRoll) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-28 w-full" />
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((idx) => (
            <Skeleton key={idx} className="aspect-[3/4] w-full" />
          ))}
        </div>
      </div>
    );
  }

  if (!roll) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-12">
        <EmptyState
          icon={<Film className="w-5 h-5" />}
          title="Không tìm thấy cuộn phim này"
          description="Cuộn phim có thể chưa sẵn sàng hoặc thuộc tài khoản khác. Hãy quay lại Kho ảnh số của bạn."
          action={
            <Link to="/archive">
              <Button variant="primary">Quay lại Kho ảnh số</Button>
            </Link>
          }
        />
      </div>
    );
  }

  const expiryText = formatDaysRemainingVi(roll.rawExpiresAt);
  const albumName = roll.albumId
    ? albums.find((a) => a.id === roll.albumId)?.title
    : undefined;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-7">
      {/* Back Breadcrumb */}
      <div className="flex items-center justify-between gap-4">
        <Link
          to="/archive"
          className="inline-flex items-center gap-2 text-sm font-medium text-ink-secondary hover:text-terracotta-cta transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Quay lại Kho ảnh số</span>
        </Link>

        {roll.isDemo && (
          <Badge variant="outline" size="sm">
            <Sparkles className="w-3 h-3 mr-1 text-terracotta" />
            Cuộn phim mẫu minh họa
          </Badge>
        )}
      </div>

      {/* Editorial Roll Header */}
      <section className="rounded-[var(--radius-card)] bg-surface border border-border p-5 sm:p-7 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-5">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="terracotta">{formatProcessLabel(roll.processType)}</Badge>
              {albumName && <Badge variant="neutral">{albumName}</Badge>}
              {roll.shotIso && <Badge variant="outline">ISO {roll.shotIso}</Badge>}
            </div>

            <h1 className="font-serif text-2xl sm:text-4xl font-semibold text-ink tracking-tight">
              {roll.rollTitle}
            </h1>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs sm:text-sm text-ink-secondary">
              {(roll.cameraModel || roll.lensModel) && (
                <span className="inline-flex items-center gap-1.5">
                  <Camera className="w-4 h-4 text-ink-muted" />
                  {[roll.cameraModel, roll.lensModel].filter(Boolean).join(" · ")}
                </span>
              )}
              {roll.scanScannerModel && (
                <span className="inline-flex items-center gap-1.5">
                  <Disc className="w-4 h-4 text-ink-muted" />
                  {formatScannerLabel(roll.scanScannerModel)}
                </span>
              )}
              {(roll.shotDate || roll.createdAt) && (
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-ink-muted" />
                  Chụp {formatDateVi(roll.shotDate || roll.createdAt)}
                </span>
              )}
              {expiryText && (
                <span className="inline-flex items-center gap-1.5 text-sage-text font-medium">
                  <Clock className="w-4 h-4" />
                  {expiryText}
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setEditModalOpen(true)}
              leftIcon={<Edit3 className="w-4 h-4" />}
            >
              Sửa ghi chú cuộn phim
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              isLoading={batchDownloadMutation.isPending}
              onClick={() => batchDownloadMutation.mutate()}
              leftIcon={<Download className="w-4 h-4" />}
            >
              Tải trọn bộ ({roll.frameCount || allFrames.length} tấm)
            </Button>
          </div>
        </div>
      </section>

      {/* Toolbar: View Mode Tabs + Favorites Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <Tabs
            value={viewMode}
            onChange={(val) => setViewMode(val as "grid" | "contact-sheet")}
            items={[
              { id: "grid", label: "Lưới khung hình", count: allFrames.length },
              { id: "contact-sheet", label: "Bảng Contact Sheet" },
            ]}
          />

          {viewMode === "grid" && (
            <>
              <button
                type="button"
                onClick={() => setOnlyFavorites((prev) => !prev)}
                className={cn(
                  "inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer",
                  onlyFavorites
                    ? "bg-terracotta-subtle border-terracotta/40 text-terracotta-cta"
                    : "bg-canvas border-border text-ink-secondary hover:border-border-strong hover:text-ink"
                )}
              >
                <Heart className={cn("w-3.5 h-3.5", onlyFavorites && "fill-current")} />
                <span>Ảnh yêu thích ({favoriteCount})</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMultiSelectMode((prev) => {
                    if (prev) setSelectedFrameIds([]);
                    return !prev;
                  });
                }}
                className={cn(
                  "inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer",
                  multiSelectMode
                    ? "bg-ink text-white border-ink"
                    : "bg-canvas border-border text-ink-secondary hover:border-border-strong hover:text-ink"
                )}
              >
                <CheckSquare className="w-3.5 h-3.5" />
                <span>{multiSelectMode ? "Đang chọn nhiều ảnh" : "Chọn nhiều khung hình"}</span>
              </button>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 text-xs text-ink-muted">
          {roll.totalSizeBytes ? (
            <span>Tổng dung lượng: {formatFileSizeVi(roll.totalSizeBytes)}</span>
          ) : null}
          {viewMode === "contact-sheet" && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              isLoading={regenerateContactSheetMutation.isPending}
              onClick={() => regenerateContactSheetMutation.mutate()}
              leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
            >
              Tạo lại Bảng Contact Sheet
            </Button>
          )}
        </div>
      </div>

      {/* Multi-Select Batch Action Toolbar */}
      {viewMode === "grid" && multiSelectMode && (
        <div
          role="region"
          aria-label="Thanh thao tác chọn nhiều khung hình"
          className="rounded-[var(--radius-card)] bg-surface border border-terracotta/30 px-4 py-3 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3 text-xs sm:text-sm">
            <span className="font-semibold text-ink">
              Đã chọn {selectedFrameIds.length} / {visibleFrames.length} khung hình
            </span>
            <button
              type="button"
              onClick={() =>
                setSelectedFrameIds(
                  selectedFrameIds.length === visibleFrames.length
                    ? []
                    : visibleFrames.map((f) => f.id)
                )
              }
              className="text-xs font-medium text-terracotta-cta hover:underline cursor-pointer"
            >
              {selectedFrameIds.length === visibleFrames.length ? "Bỏ chọn tất cả" : "Chọn tất cả"}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={selectedFrameIds.length === 0}
              isLoading={isBatchProcessing}
              leftIcon={<Heart className="w-3.5 h-3.5" />}
              onClick={() => void handleBulkFavoriteSelected()}
            >
              Thả tim ({selectedFrameIds.length})
            </Button>
            <Button
              type="button"
              size="sm"
              variant="primary"
              disabled={selectedFrameIds.length === 0}
              isLoading={isBatchProcessing}
              leftIcon={<Download className="w-3.5 h-3.5" />}
              onClick={() => void handleBulkDownloadSelected()}
            >
              Tải {selectedFrameIds.length} ảnh đã chọn
            </Button>
            <button
              type="button"
              aria-label="Thoát chế độ chọn nhiều"
              onClick={() => {
                setSelectedFrameIds([]);
                setMultiSelectMode(false);
              }}
              className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-pill cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Main Roll Content */}
      {viewMode === "grid" ? (
        visibleFrames.length === 0 ? (
          <EmptyState
            icon={<LayoutGrid className="w-5 h-5" />}
            title={
              onlyFavorites
                ? "Chưa có khung hình yêu thích nào"
                : "Cuộn phim chưa có khung hình số hóa"
            }
            description={
              onlyFavorites
                ? "Nhấn biểu tượng trái tim ở góc khung hình để gom nhanh những tấm ưng ý nhất."
                : "Phòng lab đang hoàn tất tải ảnh lên kho lưu trữ của bạn."
            }
            action={
              onlyFavorites ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setOnlyFavorites(false)}
                >
                  Hiển thị tất cả khung hình
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
            {visibleFrames.map((frame) => {
              const imgUrl = frame.thumbUrl || frame.webUrl;
              const frameLabel = formatFrameNumber(frame.frameNumber);
              const isMultiSelected = selectedFrameIds.includes(frame.id);
              return (
                <article
                  key={frame.id}
                  className={cn(
                    "group bg-canvas border rounded-[var(--radius-card)] overflow-hidden transition-all flex flex-col",
                    isMultiSelected
                      ? "border-terracotta ring-2 ring-terracotta/30 shadow-[var(--shadow-editorial-sm)]"
                      : "border-border hover:border-border-strong hover:shadow-[var(--shadow-editorial-sm)]"
                  )}
                >
                  {/* Giữ nguyên tỉ lệ ảnh gốc (3:2 ngang hoặc dọc đều không bị cắt biên) */}
                  <div className="relative aspect-[3/2] bg-[#1F1D1B] overflow-hidden flex items-center justify-center">
                    <button
                      type="button"
                      onClick={() =>
                        multiSelectMode
                          ? toggleSelectFrame(frame.id)
                          : handleOpenInspector(frame, false)
                      }
                      className="w-full h-full flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracotta"
                      aria-label={
                        multiSelectMode
                          ? `Chọn khung ${frameLabel}`
                          : `Mở chi tiết khung ${frameLabel}`
                      }
                    >
                      {imgUrl ? (
                        <img
                          src={imgUrl}
                          alt={`${roll.rollTitle} ${frameLabel}`}
                          loading="lazy"
                          className="w-full h-full object-contain transition-transform duration-300 group-hover:scale-[1.02]"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-white/40">
                          <Film className="w-6 h-6" />
                        </div>
                      )}
                    </button>

                    {multiSelectMode ? (
                      <button
                        type="button"
                        aria-label={
                          isMultiSelected
                            ? `Bỏ chọn khung ${frameLabel}`
                            : `Đánh dấu chọn khung ${frameLabel}`
                        }
                        onClick={() => toggleSelectFrame(frame.id)}
                        className={cn(
                          "absolute top-2.5 left-2.5 w-7 h-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer shadow-sm",
                          isMultiSelected
                            ? "bg-terracotta-cta text-white"
                            : "bg-black/65 text-white hover:bg-black/80"
                        )}
                      >
                        {isMultiSelected ? (
                          <Check className="w-4 h-4" />
                        ) : (
                          <Square className="w-4 h-4" />
                        )}
                      </button>
                    ) : (
                      <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-full bg-black/65 text-white text-[11px] font-medium pointer-events-none">
                        {frameLabel}
                      </span>
                    )}

                    <button
                      type="button"
                      aria-label={
                        frame.isFavorite
                          ? `Bỏ thích khung ${frameLabel}`
                          : `Thả tim khung ${frameLabel}`
                      }
                      onClick={() => toggleFavoriteMutation.mutate(frame)}
                      className={cn(
                        "absolute top-2.5 right-2.5 w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer shadow-sm",
                        frame.isFavorite
                          ? "bg-terracotta-cta text-white"
                          : "bg-black/55 text-white hover:bg-black/75"
                      )}
                    >
                      <Heart
                        className={cn("w-4 h-4", frame.isFavorite && "fill-current")}
                      />
                    </button>

                    <button
                      type="button"
                      aria-label={`Xem ảnh lớn khung ${frameLabel}`}
                      onClick={() => handleOpenInspector(frame, true)}
                      className="absolute bottom-2.5 right-2.5 px-2.5 py-1 rounded-full bg-canvas/90 text-ink text-[11px] font-medium opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity inline-flex items-center gap-1 cursor-pointer shadow-sm"
                    >
                      <Eye className="w-3 h-3 text-terracotta-cta" />
                      <span>Phóng to</span>
                    </button>
                  </div>

                  <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => handleOpenInspector(frame, false)}
                      className="font-medium text-ink hover:text-terracotta-cta truncate text-left cursor-pointer"
                    >
                      {frame.exifMetadata?.locationNote
                        ? String(frame.exifMetadata.locationNote)
                        : `Khung ${frameLabel}`}
                    </button>

                    <button
                      type="button"
                      aria-label={`Tải khung ${frameLabel}`}
                      onClick={() => downloadSingleMutation.mutate(frame)}
                      className="p-1.5 rounded-lg text-ink-muted hover:text-terracotta-cta hover:bg-surface transition-colors cursor-pointer shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )
      ) : (
        /* Darkroom Contact Sheet View */
        <section className="rounded-[var(--radius-card)] bg-[#1A1816] text-white p-5 sm:p-8 border border-[#322E2A] space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/15 pb-4">
            <div>
              <p className="text-[11px] uppercase tracking-[0.18em] text-amber-300/80 font-medium">
                ANALOGHUB CONTACT SHEET
              </p>
              <h2 className="font-serif text-xl sm:text-2xl font-semibold text-white mt-1">
                {roll.rollTitle}
              </h2>
            </div>
            <div className="text-xs text-white/70 space-y-0.5 sm:text-right">
              <p>
                {[roll.cameraModel, roll.lensModel].filter(Boolean).join(" · ") ||
                  "Máy phim cá nhân"}
              </p>
              <p>
                {formatProcessLabel(roll.processType)} ·{" "}
                {roll.shotIso ? `ISO ${roll.shotIso}` : `${allFrames.length} khung`}
              </p>
            </div>
          </div>

          {roll.contactSheetUrl && (
            <div className="rounded-xl overflow-hidden border border-white/15 bg-black/40">
              <img
                src={roll.contactSheetUrl}
                alt={`Contact sheet của ${roll.rollTitle}`}
                className="w-full max-h-[420px] object-contain mx-auto"
              />
            </div>
          )}

          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-3">
            {allFrames.map((frame) => {
              const imgUrl = frame.thumbUrl || frame.webUrl;
              const frameLabel = formatFrameNumber(frame.frameNumber);
              return (
                <button
                  key={frame.id}
                  type="button"
                  onClick={() => handleOpenInspector(frame, false)}
                  className="text-left group space-y-1.5 focus-visible:outline-none cursor-pointer"
                >
                  <div className="relative aspect-[3/2] rounded-[4px] overflow-hidden border border-white/15 bg-[#2A2622] flex items-center justify-center">
                    {imgUrl ? (
                      <img
                        src={imgUrl}
                        alt={`${roll.rollTitle} ${frameLabel}`}
                        loading="lazy"
                        className="w-full h-full object-contain group-hover:scale-[1.03] transition-transform"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-white/30">
                        <Grid className="w-4 h-4" />
                      </div>
                    )}
                    {frame.isFavorite && (
                      <Heart className="w-3.5 h-3.5 text-terracotta fill-current absolute top-1.5 right-1.5" />
                    )}
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-white/70 font-mono">
                    <span>{frameLabel}</span>
                    <span>{frame.exifMetadata?.aperture || ""}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Frame Inspector Drawer + Lightbox */}
      <FrameInspectorDrawer
        roll={roll}
        frame={selectedFrame}
        frames={allFrames}
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        onSelectFrame={(next) => setSelectedFrameId(next.id)}
        onToggleFavorite={(frame) => toggleFavoriteMutation.mutate(frame)}
        isTogglingFavorite={toggleFavoriteMutation.isPending}
        onDownloadFrame={(frame) => downloadSingleMutation.mutate(frame)}
        isDownloadingFrame={downloadSingleMutation.isPending}
        onSaveExifNotes={async (frameId, notes) => {
          await saveExifMutation.mutateAsync({ frameId, notes });
        }}
        isSavingNotes={saveExifMutation.isPending}
        aiFeedback={selectedFrame ? aiFeedbackByFrameId[selectedFrame.id] || null : null}
        isAnalyzingAi={aiDiagnoseMutation.isPending}
        onAnalyzeFrame={async (frame, symptomNote) => {
          await aiDiagnoseMutation.mutateAsync({ frame, symptomNote });
        }}
        lightboxOpen={lightboxOpen}
        onLightboxOpenChange={setLightboxOpen}
      />

      {/* Edit Roll Metadata Modal */}
      <Modal
        isOpen={editModalOpen}
        onClose={() => setEditModalOpen(false)}
        title="Sửa ghi chú cuộn phim"
        description="Cập nhật thông tin máy chụp, ống kính và ngày chụp để dễ tìm lại sau này."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            updateRollMetadataMutation.mutate();
          }}
          className="space-y-4"
        >
          <Input
            label="Tên cuộn phim"
            required
            value={editTitle}
            onChange={(e) => setEditTitle(e.target.value)}
          />

          <Select
            label="Thuộc bộ sưu tập (Album)"
            options={albumOptions}
            value={editAlbumId}
            onChange={(e) => setEditAlbumId(e.target.value)}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Thân máy chụp"
              placeholder="Ví dụ: Nikon FM2n"
              value={editCamera}
              onChange={(e) => setEditCamera(e.target.value)}
            />
            <Input
              label="Ống kính sử dụng"
              placeholder="Ví dụ: 50mm f/1.4"
              value={editLens}
              onChange={(e) => setEditLens(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="ISO chụp thực tế"
              type="number"
              min={1}
              max={12800}
              placeholder="400"
              value={editIso}
              onChange={(e) => setEditIso(e.target.value)}
            />
            <Input
              label="Ngày chụp"
              type="date"
              value={editShotDate}
              onChange={(e) => setEditShotDate(e.target.value)}
            />
          </div>

          <Select
            label="Dòng máy quét ảnh"
            options={SCANNER_EDIT_OPTIONS}
            value={editScanner}
            onChange={(e) => setEditScanner(e.target.value)}
          />

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setEditModalOpen(false)}
            >
              Hủy
            </Button>
            <Button type="submit" isLoading={updateRollMetadataMutation.isPending}>
              Lưu thay đổi
            </Button>
          </div>
        </form>
      </Modal>

      {/* Batch Download Links Modal */}
      <Modal
        isOpen={batchModalOpen}
        onClose={() => setBatchModalOpen(false)}
        title="Tải trọn bộ cuộn phim"
        description="Chọn từng khung hình để tải bản gốc chất lượng cao về thiết bị."
        maxWidth="lg"
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setBatchModalOpen(false)}
            >
              Đóng
            </Button>
            {batchLinks.length > 0 && (
              <Button
                type="button"
                variant="primary"
                onClick={() => {
                  batchLinks.slice(0, 5).forEach((link) => {
                    if (link.downloadUrl && typeof window !== "undefined") {
                      window.open(link.downloadUrl, "_blank", "noopener,noreferrer");
                    }
                  });
                  notifyInfo(
                    batchLinks.length > 5
                      ? "Đã mở 5 liên kết tải đầu tiên để tránh trình duyệt chặn popup. Bạn có thể bấm từng tấm còn lại bên dưới."
                      : "Đang mở liên kết tải toàn bộ khung hình."
                  );
                }}
              >
                Mở tải nhanh
              </Button>
            )}
          </>
        }
      >
        <div className="max-h-80 overflow-y-auto divide-y divide-border pr-1">
          {batchLinks.map((item) => (
            <div
              key={`${item.frameNumber}-${item.fileName}`}
              className="py-2.5 flex items-center justify-between gap-3 text-sm"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Badge variant="neutral" size="sm">
                  {formatFrameNumber(item.frameNumber)}
                </Badge>
                <span className="text-ink truncate">{item.fileName}</span>
              </div>
              {item.downloadUrl ? (
                <a
                  href={item.downloadUrl}
                  download={item.fileName}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-terracotta-cta hover:underline shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Tải xuống</span>
                </a>
              ) : (
                <span className="text-xs text-ink-muted">Đang xử lý</span>
              )}
            </div>
          ))}
        </div>
      </Modal>
    </div>
  );
}
