import React, { useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Bold,
  Code,
  Heading2,
  ImagePlus,
  Italic,
  List,
  Quote,
  Save,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { useNavigate } from "react-router";
import { parseApiError } from "@/shared/api/handleApiError";
import { queryKeys } from "@/shared/api/queryKeys";
import { Badge } from "@/shared/components/ui/Badge";
import { Button } from "@/shared/components/ui/Button";
import { MarkdownContent } from "@/shared/components/ui/MarkdownContent";
import { useAuthStore } from "@/shared/stores/useAuthStore";
import { notifyError, notifySuccess } from "@/shared/stores/useToastStore";
import { cn } from "@/shared/utils/cn";
import { formatArticleCategoryLabel } from "@/shared/utils/formatters";
import { ssrSafeLocalStorage } from "@/shared/utils/storage";
import { communityApi } from "../api/communityApi";

const EXPERT_CATEGORIES = [
  { value: "DARKROOM_TECHNIQUE", label: "Buồng tối & Hóa chất" },
  { value: "FILM_REVIEW", label: "Đánh giá dòng phim" },
  { value: "CAMERA_REPAIR", label: "Bảo dưỡng & Cơ tốc máy" },
  { value: "BEGINNER_GUIDE", label: "Nhập môn chụp phim" },
];

const DEFAULT_SAMPLE_MARKDOWN = [
  "## 1. Chuẩn bị hóa chất D-76 Stock",
  "",
  "Khi push Kodak Tri-X 400 lên 2 stops (ISO 1600), việc sử dụng dung dịch **D-76 nguyên chất (Stock)** giúp giữ lại độ mịn của hạt phim và kiểm soát độ tương phản vùng tối tốt hơn so với pha loãng 1:1.",
  "",
  "- Nhiệt độ tiêu chuẩn: **20°C** (sai số không quá 0.5°C)",
  "- Thời gian hiện hình khuyến nghị: **9 phút 30 giây**",
  "- Thuốc hãm (Stop bath) và thuốc định hình (Fixer): 5 phút",
  "",
  "> Mẹo buồng tối: Đảo tank nhẹ nhàng 30 giây đầu, sau đó đảo 3 lần mỗi phút để tránh bọt khí bám vào mép lỗ phim và giữ chi tiết vùng sáng mượt mà.",
].join("\n");

const DRAFT_STORAGE_KEY = "analoghub_expert_article_draft_v1";

export const ExpertMarkdownEditor: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);

  const [title, setTitle] = useState(
    "Hướng dẫn Push phim Kodak Tri-X 400 lên 1600 với thuốc D-76"
  );
  const [category, setCategory] = useState("DARKROOM_TECHNIQUE");
  const [contentMarkdown, setContentMarkdown] = useState(DEFAULT_SAMPLE_MARKDOWN);
  const [coverImageKey, setCoverImageKey] = useState<string | null>(null);
  const [coverPreviewUrl, setCoverPreviewUrl] = useState<string | null>(null);
  const [isUploadingCover, setIsUploadingCover] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);
  const inlineImgInputRef = useRef<HTMLInputElement>(null);

  const insertSnippet = (prefix: string, suffix = "", placeholder = "") => {
    const el = textareaRef.current;
    if (!el) {
      setContentMarkdown((prev) => `${prev}\n${prefix}${placeholder}${suffix}`);
      return;
    }
    const start = el.selectionStart ?? contentMarkdown.length;
    const end = el.selectionEnd ?? contentMarkdown.length;
    const selected = contentMarkdown.slice(start, end) || placeholder;
    const next =
      contentMarkdown.slice(0, start) +
      prefix +
      selected +
      suffix +
      contentMarkdown.slice(end);
    setContentMarkdown(next);
    requestAnimationFrame(() => {
      el.focus();
      const cursor = start + prefix.length + selected.length;
      el.setSelectionRange(cursor, cursor);
    });
  };

  const handleUploadCover = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingCover(true);
    try {
      const res = await communityApi.uploadArticleCoverToS3(file);
      setCoverImageKey(res.objectKey);
      setCoverPreviewUrl(res.previewUrl);
      notifySuccess("Đã tải ảnh bìa lên kho lưu trữ");
    } catch (err) {
      notifyError("Không thể tải ảnh bìa", parseApiError(err));
    } finally {
      setIsUploadingCover(false);
      e.target.value = "";
    }
  };

  const handleUploadInlineImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingCover(true);
    try {
      const res = await communityApi.uploadArticleCoverToS3(file);
      insertSnippet(`\n![${file.name}](${res.previewUrl})\n`, "");
      notifySuccess("Đã chèn ảnh vào bài viết Markdown");
    } catch (err) {
      notifyError("Không thể tải ảnh minh họa", parseApiError(err));
    } finally {
      setIsUploadingCover(false);
      e.target.value = "";
    }
  };

  const saveDraftLocal = () => {
    try {
      ssrSafeLocalStorage.setItem(
        DRAFT_STORAGE_KEY,
        JSON.stringify({
          title,
          category,
          contentMarkdown,
          coverImageKey,
          coverPreviewUrl,
          savedAt: new Date().toISOString(),
        })
      );
      notifySuccess("Đã lưu bản nháp vào hồ sơ Chuyên gia của bạn");
    } catch {
      notifyError("Không thể lưu bản nháp cục bộ");
    }
  };

  const publishMutation = useMutation({
    mutationFn: (publishNow: boolean) =>
      communityApi.createArticle({
        title: title.trim(),
        category,
        coverImageKey: coverImageKey || undefined,
        contentMarkdown: contentMarkdown.trim(),
        publishNow,
      }),
    onSuccess: (created, publishNow) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.community.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.expert.all });
      if (publishNow) {
        notifySuccess(
          "Đã xuất bản cẩm nang & đồng bộ AI RAG",
          "Bài viết đã được đưa vào hàng đợi tri thức Trợ lý Nhiếp ảnh AI."
        );
        navigate(`/community/articles/${created.slug || created.id}`);
      } else {
        notifySuccess("Đã lưu bản nháp lên máy chủ");
      }
    },
    onError: (err) => {
      notifyError("Chưa thể xuất bản bài viết", parseApiError(err));
    },
  });

  const handlePublish = (publishNow: boolean) => {
    if (title.trim().length < 15) {
      notifyError("Tiêu đề cẩm nang cần từ 15 đến 200 ký tự.");
      return;
    }
    if (contentMarkdown.trim().length < 300) {
      notifyError(
        `Nội dung chuyên sâu cần tối thiểu 300 ký tự (hiện tại: ${contentMarkdown.trim().length} ký tự).`
      );
      return;
    }
    publishMutation.mutate(publishNow);
  };

  return (
    <div className="space-y-5">
      {/* Action Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-surface border border-border rounded-[var(--radius-card)] px-5 py-3.5">
        <p className="text-xs sm:text-sm text-ink-secondary">
          Độ dài hiện tại:{" "}
          <strong className="text-ink">{contentMarkdown.trim().length}</strong> ký tự
          (yêu cầu tối thiểu 300 ký tự để đồng bộ tri thức AI)
        </p>
        <div className="flex items-center gap-2.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            leftIcon={<Save className="w-3.5 h-3.5" />}
            onClick={saveDraftLocal}
          >
            Lưu nháp
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            isLoading={publishMutation.isPending}
            leftIcon={<Upload className="w-3.5 h-3.5" />}
            onClick={() => handlePublish(true)}
          >
            Xuất bản &amp; Đồng bộ AI
          </Button>
        </div>
      </div>

      {/* 50/50 Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* LEFT PANE: Markdown Editor */}
        <div className="rounded-[var(--radius-card)] bg-surface border border-border p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-ink-secondary">
              Trình soạn thảo Markdown
            </span>
            <span className="text-xs text-ink-muted">Hỗ trợ GFM &amp; Bảng thông số</span>
          </div>

          {/* Title */}
          <div className="space-y-1.5">
            <label
              htmlFor="expert-article-title"
              className="block text-xs font-medium text-ink-secondary"
            >
              Tiêu đề cẩm nang *
            </label>
            <input
              id="expert-article-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Nhập tiêu đề cẩm nang chuyên sâu (tối thiểu 15 ký tự)..."
              className="w-full px-3.5 py-2.5 rounded-[var(--radius-control)] bg-canvas border border-border-strong font-serif text-lg font-medium text-ink focus:outline-none focus:border-terracotta focus:ring-1 focus:ring-terracotta"
            />
          </div>

          {/* Category Pills */}
          <div className="space-y-2">
            <span className="block text-xs font-medium text-ink-secondary">
              Chuyên mục
            </span>
            <div className="flex flex-wrap gap-2">
              {EXPERT_CATEGORIES.map((cat) => {
                const active = category === cat.value;
                return (
                  <button
                    key={cat.value}
                    type="button"
                    onClick={() => setCategory(cat.value)}
                    className={cn(
                      "px-3 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer",
                      active
                        ? "bg-terracotta-subtle border-terracotta text-terracotta-cta"
                        : "bg-canvas border-border text-ink-secondary hover:text-ink"
                    )}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* S3 Cover Image Uploader */}
          <div className="rounded-xl bg-canvas border border-border p-3.5 flex items-center justify-between gap-4">
            <input
              ref={coverInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => void handleUploadCover(e)}
              className="hidden"
            />
            <div className="flex items-center gap-3 min-w-0">
              {coverPreviewUrl ? (
                <img
                  src={coverPreviewUrl}
                  alt="Ảnh bìa cẩm nang"
                  className="w-20 h-14 rounded-lg object-cover border border-border shrink-0"
                />
              ) : (
                <div className="w-20 h-14 rounded-lg bg-surface border border-border flex items-center justify-center text-ink-muted shrink-0">
                  <ImagePlus className="w-5 h-5" />
                </div>
              )}
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-medium text-ink truncate">
                  {coverPreviewUrl ? "Đã tải ảnh bìa bài viết" : "Ảnh bìa bài viết (S3)"}
                </p>
                <p className="text-[11px] text-ink-muted truncate">
                  Tỷ lệ khuyến nghị 4:3 · Tối ưu cho tạp chí
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                isLoading={isUploadingCover}
                onClick={() => coverInputRef.current?.click()}
              >
                {coverPreviewUrl ? "Đổi ảnh bìa" : "Tải ảnh bìa"}
              </Button>
              {coverPreviewUrl && (
                <button
                  type="button"
                  aria-label="Xóa ảnh bìa"
                  onClick={() => {
                    setCoverImageKey(null);
                    setCoverPreviewUrl(null);
                  }}
                  className="p-1.5 rounded-lg text-brick-text hover:bg-brick-bg cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* Formatting Toolbar + Markdown Textarea */}
          <div className="rounded-xl bg-canvas border border-border-strong overflow-hidden">
            <input
              ref={inlineImgInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => void handleUploadInlineImage(e)}
              className="hidden"
            />
            <div className="px-3 py-2 bg-surface border-b border-border flex items-center gap-1 flex-wrap">
              <button
                type="button"
                title="Tiêu đề H2"
                onClick={() => insertSnippet("\n## ", "", "Tiêu đề mục")}
                className="px-2 py-1 rounded text-xs font-semibold text-ink-secondary hover:bg-pill hover:text-ink inline-flex items-center gap-1 cursor-pointer"
              >
                <Heading2 className="w-3.5 h-3.5" />
                <span>H2</span>
              </button>
              <button
                type="button"
                title="In đậm"
                onClick={() => insertSnippet("**", "**", "văn bản in đậm")}
                className="p-1.5 rounded text-ink-secondary hover:bg-pill hover:text-ink cursor-pointer"
              >
                <Bold className="w-4 h-4" />
              </button>
              <button
                type="button"
                title="In nghiêng"
                onClick={() => insertSnippet("*", "*", "văn bản nghiêng")}
                className="p-1.5 rounded text-ink-secondary hover:bg-pill hover:text-ink cursor-pointer"
              >
                <Italic className="w-4 h-4" />
              </button>
              <span className="w-px h-4 bg-border mx-1" />
              <button
                type="button"
                title="Danh sách"
                onClick={() => insertSnippet("\n- ", "", "Mục danh sách")}
                className="p-1.5 rounded text-ink-secondary hover:bg-pill hover:text-ink cursor-pointer"
              >
                <List className="w-4 h-4" />
              </button>
              <button
                type="button"
                title="Trích dẫn mẹo buồng tối"
                onClick={() => insertSnippet("\n> ", "", "Mẹo thực hành buồng tối...")}
                className="p-1.5 rounded text-ink-secondary hover:bg-pill hover:text-ink cursor-pointer"
              >
                <Quote className="w-4 h-4" />
              </button>
              <button
                type="button"
                title="Chèn ảnh S3"
                onClick={() => inlineImgInputRef.current?.click()}
                className="p-1.5 rounded text-ink-secondary hover:bg-pill hover:text-ink cursor-pointer"
              >
                <ImagePlus className="w-4 h-4" />
              </button>
              <button
                type="button"
                title="Công thức / Mã"
                onClick={() => insertSnippet("`", "`", "D-76 1:1 @ 20°C")}
                className="p-1.5 rounded text-ink-secondary hover:bg-pill hover:text-ink cursor-pointer"
              >
                <Code className="w-4 h-4" />
              </button>
            </div>

            <textarea
              ref={textareaRef}
              aria-label="Nội dung Markdown"
              rows={15}
              value={contentMarkdown}
              onChange={(e) => setContentMarkdown(e.target.value)}
              placeholder="Viết nội dung cẩm nang bằng Markdown..."
              className="w-full p-4 text-sm font-mono text-ink bg-canvas focus:outline-none leading-relaxed resize-y"
            />
          </div>
        </div>

        {/* RIGHT PANE: Live Rendered Magazine Preview + Sage RAG Banner */}
        <div className="rounded-[var(--radius-card)] bg-canvas border border-border shadow-[var(--shadow-editorial-sm)] overflow-hidden flex flex-col">
          <div className="px-5 py-3 bg-sage-bg border-b border-sage-text/20 flex items-center gap-2.5 text-sage-text">
            <Sparkles className="w-4 h-4 shrink-0" />
            <span className="text-xs sm:text-sm font-medium">
              Tự động đồng bộ vào kho tri thức Trợ lý AI RAG sau khi xuất bản
            </span>
          </div>

          <article className="p-6 sm:p-8 space-y-5">
            <div>
              <Badge variant="terracotta" size="sm">
                {formatArticleCategoryLabel(category)}
              </Badge>
            </div>

            <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-ink leading-snug">
              {title.trim() || "Tiêu đề cẩm nang sẽ hiển thị tại đây"}
            </h2>

            <div className="pb-3 border-b border-border text-xs text-ink-secondary flex items-center justify-between">
              <span>
                Tác giả:{" "}
                <strong className="text-ink">
                  {user?.fullName || "Chuyên gia AnalogHub"}
                </strong>
              </span>
              <span>Bản xem trước trực tiếp</span>
            </div>

            {coverPreviewUrl && (
              <figure className="rounded-xl overflow-hidden border border-border">
                <img
                  src={coverPreviewUrl}
                  alt={title}
                  className="w-full h-56 object-cover"
                />
              </figure>
            )}

            <MarkdownContent content={contentMarkdown} />
          </article>
        </div>
      </div>
    </div>
  );
};
