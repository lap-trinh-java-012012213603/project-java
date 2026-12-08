import React, { useMemo, useState } from "react";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Film,
  FolderOpen,
  FolderPlus,
  Images,
  Lock,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Users,
} from "lucide-react";
import { Link, useLocation } from "react-router";
import { archiveApi } from "@/features/archive/api/archiveApi";
import { RollCard } from "@/features/archive/components/RollCard";
import {
  CURATED_ARCHIVE_ALBUMS,
  CURATED_ARCHIVE_ROLLS,
} from "@/features/archive/data/curatedArchiveFallback";
import type { ArchiveAlbum, ArchiveRoll } from "@/features/archive/types";
import { queryKeys } from "@/shared/api/queryKeys";
import { buildLoginRedirectUrl } from "@/shared/components/auth/RoleGuard";
import { Badge } from "@/shared/components/ui/Badge";
import { Button } from "@/shared/components/ui/Button";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { Input } from "@/shared/components/ui/Input";
import { Modal } from "@/shared/components/ui/Modal";
import { Select } from "@/shared/components/ui/Select";
import { Skeleton } from "@/shared/components/ui/Skeleton";
import { Tabs } from "@/shared/components/ui/Tabs";
import { Textarea } from "@/shared/components/ui/Textarea";
import { useAuthStore } from "@/shared/stores/useAuthStore";
import { notifyError, notifySuccess } from "@/shared/stores/useToastStore";
import { cn } from "@/shared/utils/cn";
import { formatDateVi } from "@/shared/utils/formatters";

const PROCESS_FILTER_OPTIONS = [
  { value: "", label: "Tất cả quy trình tráng" },
  { value: "C41", label: "Phim màu C-41" },
  { value: "ECN2", label: "Điện ảnh ECN-2" },
  { value: "BW", label: "Đen trắng thủ công" },
  { value: "E6", label: "Phim dương bản E-6" },
];

const VISIBILITY_OPTIONS = [
  { value: "PRIVATE", label: "Riêng tư (Chỉ mình tôi)" },
  { value: "PUBLIC", label: "Chia sẻ cộng đồng" },
];

function getVisibilityLabel(visibility?: string | null): string {
  return visibility?.toUpperCase() === "PUBLIC"
    ? "Chia sẻ cộng đồng"
    : "Riêng tư (Chỉ mình tôi)";
}

export default function ArchiveOverviewPage() {
  const location = useLocation();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<"rolls" | "albums">("rolls");
  const [selectedAlbumId, setSelectedAlbumId] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [processFilter, setProcessFilter] = useState("");
  const [previewSample, setPreviewSample] = useState(false);

  // Local sample album state when viewing curated demo archive
  const [demoAlbums, setDemoAlbums] = useState<ArchiveAlbum[]>(CURATED_ARCHIVE_ALBUMS);

  // Create Album Modal state
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [newAlbumTitle, setNewAlbumTitle] = useState("");
  const [newAlbumDesc, setNewAlbumDesc] = useState("");
  const [newAlbumVisibility, setNewAlbumVisibility] = useState<"PRIVATE" | "PUBLIC">("PRIVATE");

  // Delete Album confirmation state
  const [albumToDelete, setAlbumToDelete] = useState<ArchiveAlbum | null>(null);

  const albumsQuery = useQuery({
    queryKey: queryKeys.archive.albums(),
    queryFn: archiveApi.listAlbums,
    enabled: isAuthenticated,
    retry: 1,
  });

  const rollsQuery = useQuery({
    queryKey: queryKeys.archive.rolls(),
    queryFn: archiveApi.listRolls,
    enabled: isAuthenticated,
    retry: 1,
  });

  const realRolls = rollsQuery.data || [];
  const realAlbums = albumsQuery.data || [];
  const hasRealContent = realRolls.length > 0 || realAlbums.length > 0;

  // Hydrate preview frames for up to 6 real rolls (since GET /rolls returns empty frames list)
  const previewDetailQueries = useQueries({
    queries: realRolls.slice(0, 6).map((roll) => ({
      queryKey: queryKeys.archive.roll(roll.id),
      queryFn: () => archiveApi.getRollDetail(roll.id),
      enabled: isAuthenticated && roll.frames.length === 0,
      staleTime: 5 * 60_000,
    })),
  });

  const hydratedRealRolls: ArchiveRoll[] = useMemo(() => {
    const detailMap = new Map<string, ArchiveRoll>();
    previewDetailQueries.forEach((q) => {
      if (q.data) {
        detailMap.set(q.data.id, q.data);
      }
    });
    return realRolls.map((roll) => {
      const detailed = detailMap.get(roll.id);
      if (detailed && detailed.frames.length > 0) {
        return { ...roll, frames: detailed.frames };
      }
      return roll;
    });
  }, [realRolls, previewDetailQueries]);

  const isDemoMode =
    !isAuthenticated ||
    Boolean(rollsQuery.isError && albumsQuery.isError) ||
    (!hasRealContent && previewSample);

  const activeAlbums = isDemoMode ? demoAlbums : realAlbums;
  const activeRolls = isDemoMode ? CURATED_ARCHIVE_ROLLS : hydratedRealRolls;

  const albumTitleById = useMemo(() => {
    const map = new Map<string, string>();
    activeAlbums.forEach((a) => map.set(a.id, a.title));
    return map;
  }, [activeAlbums]);

  const filteredRolls = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeRolls.filter((roll) => {
      if (selectedAlbumId !== "all" && roll.albumId !== selectedAlbumId) {
        return false;
      }
      if (processFilter && roll.processType?.toUpperCase() !== processFilter) {
        return false;
      }
      if (!q) return true;
      return (
        roll.rollTitle.toLowerCase().includes(q) ||
        (roll.cameraModel || "").toLowerCase().includes(q) ||
        (roll.lensModel || "").toLowerCase().includes(q) ||
        (roll.scanScannerModel || "").toLowerCase().includes(q)
      );
    });
  }, [activeRolls, selectedAlbumId, processFilter, searchQuery]);

  const createAlbumMutation = useMutation({
    mutationFn: async () => {
      if (isDemoMode) {
        const created: ArchiveAlbum = {
          id: `demo-album-${Date.now()}`,
          title: newAlbumTitle.trim(),
          description: newAlbumDesc.trim() || null,
          visibility: newAlbumVisibility,
          createdAt: new Date().toISOString(),
          isDemo: true,
        };
        return created;
      }
      return archiveApi.createAlbum({
        title: newAlbumTitle.trim(),
        description: newAlbumDesc.trim() || undefined,
        visibility: newAlbumVisibility,
      });
    },
    onSuccess: (created) => {
      if (isDemoMode) {
        setDemoAlbums((prev) => [created, ...prev]);
      } else {
        queryClient.invalidateQueries({ queryKey: queryKeys.archive.albums() });
      }
      setCreateModalOpen(false);
      setNewAlbumTitle("");
      setNewAlbumDesc("");
      setNewAlbumVisibility("PRIVATE");
      notifySuccess("Đã tạo bộ sưu tập mới", `Album "${created.title}" đã sẵn sàng.`);
    },
    onError: (err: Error) => {
      notifyError("Không thể tạo bộ sưu tập", err.message);
    },
  });

  const deleteAlbumMutation = useMutation({
    mutationFn: async (album: ArchiveAlbum) => {
      if (isDemoMode || album.isDemo) {
        return album;
      }
      await archiveApi.deleteAlbum(album.id);
      return album;
    },
    onSuccess: (deleted) => {
      if (isDemoMode || deleted.isDemo) {
        setDemoAlbums((prev) => prev.filter((item) => item.id !== deleted.id));
      } else {
        queryClient.invalidateQueries({ queryKey: queryKeys.archive.albums() });
      }
      if (selectedAlbumId === deleted.id) {
        setSelectedAlbumId("all");
      }
      setAlbumToDelete(null);
      notifySuccess("Đã xóa bộ sưu tập", `Album "${deleted.title}" đã được gỡ bỏ.`);
    },
    onError: (err: Error) => {
      notifyError("Không thể xóa bộ sưu tập", err.message);
    },
  });

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAlbumTitle.trim()) return;
    createAlbumMutation.mutate();
  };

  const isLoading =
    isAuthenticated && (albumsQuery.isLoading || rollsQuery.isLoading) && !isDemoMode;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8">
      {/* Editorial Header */}
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-5 pb-6 border-b border-border">
        <div className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-terracotta-cta">
            <Images className="w-4 h-4" />
            <span>Kho lưu trữ ảnh phim số</span>
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-ink tracking-tight">
            Kho ảnh số của bạn
          </h1>
          <p className="text-sm sm:text-base text-ink-secondary leading-relaxed">
            Lưu giữ từng cuộn phim đã tráng và quét từ phòng lab, sắp xếp theo bộ sưu tập và xem gợi ý ánh sáng từ Trợ lý AI.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Button
            type="button"
            variant="outline"
            onClick={() => setCreateModalOpen(true)}
            leftIcon={<FolderPlus className="w-4 h-4" />}
          >
            Tạo Album mới
          </Button>
          <Link to="/labs">
            <Button variant="primary" leftIcon={<Film className="w-4 h-4" />}>
              Gửi cuộn phim mới
            </Button>
          </Link>
        </div>
      </header>

      {/* Notice Banner for Unauthenticated / Sample Mode */}
      {isDemoMode && (
        <div className="rounded-[var(--radius-card)] bg-surface border border-border px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-terracotta-subtle text-terracotta-cta flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="text-xs sm:text-sm">
              <p className="font-semibold text-ink">
                {!isAuthenticated
                  ? "Đang xem bộ sưu tập mẫu AnalogHub"
                  : rollsQuery.isError
                    ? "Không thể kết nối máy chủ — đang hiển thị bộ sưu tập mẫu"
                    : "Đang xem bộ sưu tập mẫu AnalogHub"}
              </p>
              <p className="text-ink-secondary">
                {!isAuthenticated
                  ? "Đăng nhập để xem toàn bộ cuộn phim phòng lab đã trả ảnh và lưu album riêng tư của bạn."
                  : "Bạn có thể thử xem chi tiết khung hình, bảng Contact Sheet và trợ lý AI trước khi gửi cuộn phim đầu tiên."}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!isAuthenticated ? (
              <Link to={buildLoginRedirectUrl(location.pathname, location.search)}>
                <Button size="sm" variant="primary">
                  Đăng nhập
                </Button>
              </Link>
            ) : (
              previewSample && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setPreviewSample(false)}
                >
                  Quay lại kho của tôi
                </Button>
              )
            )}
          </div>
        </div>
      )}

      {/* Top View Switcher + Filter Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <Tabs
          value={activeTab}
          onChange={(val) => setActiveTab(val as "rolls" | "albums")}
          items={[
            { id: "rolls", label: "Tất cả cuộn phim", count: activeRolls.length },
            { id: "albums", label: "Bộ sưu tập (Album)", count: activeAlbums.length },
          ]}
        />

        {activeTab === "rolls" && (
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1 lg:max-w-xl justify-end">
            <div className="flex-1 min-w-[200px]">
              <Input
                placeholder="Tìm theo tên cuộn, máy chụp, ống kính..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                leftIcon={<Search className="w-4 h-4" />}
              />
            </div>
            <div className="w-full sm:w-52">
              <Select
                options={PROCESS_FILTER_OPTIONS}
                value={processFilter}
                onChange={(e) => setProcessFilter(e.target.value)}
                aria-label="Lọc theo quy trình hóa chất"
              />
            </div>
          </div>
        )}
      </div>

      {/* Album Filter Chips when viewing Rolls */}
      {activeTab === "rolls" && activeAlbums.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedAlbumId("all")}
            className={cn(
              "px-3.5 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer",
              selectedAlbumId === "all"
                ? "bg-terracotta-cta text-white border-terracotta-cta"
                : "bg-canvas text-ink-secondary border-border hover:border-border-strong hover:text-ink"
            )}
          >
            Tất cả cuộn ({activeRolls.length})
          </button>
          {activeAlbums.map((album) => {
            const count = activeRolls.filter((r) => r.albumId === album.id).length;
            const selected = selectedAlbumId === album.id;
            return (
              <button
                key={album.id}
                type="button"
                onClick={() => setSelectedAlbumId(album.id)}
                className={cn(
                  "px-3.5 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer inline-flex items-center gap-1.5",
                  selected
                    ? "bg-terracotta-cta text-white border-terracotta-cta"
                    : "bg-canvas text-ink-secondary border-border hover:border-border-strong hover:text-ink"
                )}
              >
                <FolderOpen className="w-3.5 h-3.5" />
                <span>{album.title}</span>
                <span className={selected ? "text-white/80" : "text-ink-muted"}>
                  ({count})
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Main Content Area */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="rounded-[var(--radius-card)] border border-border bg-canvas overflow-hidden p-4 space-y-4"
            >
              <Skeleton className="h-36 w-full" />
              <Skeleton className="h-5 w-3/4" />
              <Skeleton className="h-4 w-1/2" />
            </div>
          ))}
        </div>
      ) : activeTab === "albums" ? (
        activeAlbums.length === 0 ? (
          <EmptyState
            icon={<FolderOpen className="w-5 h-5" />}
            title="Chưa có bộ sưu tập nào"
            description="Tạo Album theo chuyến đi, dòng phim hoặc chủ đề để tìm lại ảnh nhanh hơn."
            action={
              <Button
                type="button"
                onClick={() => setCreateModalOpen(true)}
                leftIcon={<Plus className="w-4 h-4" />}
              >
                Tạo Album đầu tiên
              </Button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {activeAlbums.map((album) => {
              const rollsInAlbum = activeRolls.filter((r) => r.albumId === album.id);
              const isPublic = album.visibility?.toUpperCase() === "PUBLIC";
              return (
                <article
                  key={album.id}
                  className="rounded-[var(--radius-card)] bg-canvas border border-border p-5 flex flex-col justify-between gap-4 hover:border-border-strong hover:shadow-[var(--shadow-editorial-sm)] transition-all"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <Badge variant={isPublic ? "sage" : "neutral"} size="sm">
                        {isPublic ? (
                          <Users className="w-3 h-3 mr-1" />
                        ) : (
                          <Lock className="w-3 h-3 mr-1" />
                        )}
                        {getVisibilityLabel(album.visibility)}
                      </Badge>
                      <button
                        type="button"
                        aria-label={`Xóa album ${album.title}`}
                        onClick={() => setAlbumToDelete(album)}
                        className="p-1.5 rounded-lg text-ink-muted hover:text-brick-text hover:bg-brick-bg/50 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <h2 className="font-serif text-xl font-semibold text-ink">
                      {album.title}
                    </h2>

                    <p className="text-sm text-ink-secondary line-clamp-2 leading-relaxed">
                      {album.description || "Bộ sưu tập ảnh phim cá nhân."}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-border flex items-center justify-between text-xs">
                    <span className="text-ink-muted">
                      {rollsInAlbum.length} cuộn phim
                      {album.createdAt ? ` · Tạo ${formatDateVi(album.createdAt)}` : ""}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedAlbumId(album.id);
                        setActiveTab("rolls");
                      }}
                      className="font-medium text-terracotta-cta hover:underline cursor-pointer"
                    >
                      Xem các cuộn
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )
      ) : activeRolls.length === 0 ? (
        <EmptyState
          icon={<Film className="w-5 h-5" />}
          title="Kho ảnh số của bạn đang trống"
          description="Khi bạn đặt tráng/scan tại phòng lab trên AnalogHub, cuộn phim hoàn thiện sẽ tự động xuất hiện tại đây."
          action={
            <div className="flex flex-wrap items-center justify-center gap-3">
              <Link to="/labs">
                <Button variant="primary">Đặt lịch tráng phim ngay</Button>
              </Link>
              <Button
                type="button"
                variant="outline"
                onClick={() => setPreviewSample(true)}
              >
                Xem bộ sưu tập mẫu
              </Button>
            </div>
          }
        />
      ) : filteredRolls.length === 0 ? (
        <EmptyState
          icon={<Search className="w-5 h-5" />}
          title="Không tìm thấy cuộn phim phù hợp"
          description="Thử xóa bộ lọc tìm kiếm hoặc chọn lại tất cả bộ sưu tập để xem toàn bộ kho ảnh."
          action={
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setSearchQuery("");
                setProcessFilter("");
                setSelectedAlbumId("all");
              }}
            >
              Xóa bộ lọc
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredRolls.map((roll) => (
            <RollCard
              key={roll.id}
              roll={roll}
              albumTitle={roll.albumId ? albumTitleById.get(roll.albumId) : undefined}
            />
          ))}
        </div>
      )}

      {/* Create Album Modal */}
      <Modal
        isOpen={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        title="Tạo bộ sưu tập mới"
        description="Gom các cuộn phim cùng chuyến đi hoặc cùng chủ đề vào một album gọn gàng."
      >
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          <Input
            label="Tên bộ sưu tập"
            required
            maxLength={150}
            placeholder="Ví dụ: Đà Lạt mùa hoa dã quỳ"
            value={newAlbumTitle}
            onChange={(e) => setNewAlbumTitle(e.target.value)}
          />
          <Textarea
            label="Mô tả ngắn (tùy chọn)"
            rows={3}
            placeholder="Ghi chú về dòng phim hoặc kỷ niệm chuyến đi..."
            value={newAlbumDesc}
            onChange={(e) => setNewAlbumDesc(e.target.value)}
          />
          <Select
            label="Quyền riêng tư"
            options={VISIBILITY_OPTIONS}
            value={newAlbumVisibility}
            onChange={(e) =>
              setNewAlbumVisibility(e.target.value as "PRIVATE" | "PUBLIC")
            }
          />
          <div className="flex items-center justify-end gap-2.5 pt-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setCreateModalOpen(false)}
            >
              Hủy
            </Button>
            <Button
              type="submit"
              isLoading={createAlbumMutation.isPending}
              disabled={!newAlbumTitle.trim()}
            >
              Tạo Album
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Album Confirmation Modal */}
      <Modal
        isOpen={Boolean(albumToDelete)}
        onClose={() => setAlbumToDelete(null)}
        title="Xóa bộ sưu tập?"
        description={
          albumToDelete
            ? `Bạn chắc chắn muốn xóa album "${albumToDelete.title}"? Các cuộn phim bên trong vẫn được giữ an toàn trong mục Tất cả cuộn phim.`
            : undefined
        }
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setAlbumToDelete(null)}
            >
              Giữ lại
            </Button>
            <Button
              type="button"
              variant="danger"
              isLoading={deleteAlbumMutation.isPending}
              onClick={() => albumToDelete && deleteAlbumMutation.mutate(albumToDelete)}
            >
              Xóa Album
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-secondary">
          Thao tác này chỉ gỡ thư mục phân loại và không xóa các file ảnh đã quét của bạn.
        </p>
      </Modal>
    </div>
  );
}
