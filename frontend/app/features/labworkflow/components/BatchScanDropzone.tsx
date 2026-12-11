import React, { useRef, useState } from "react";
import { CheckCircle2, FileImage, Loader2, Trash2, UploadCloud } from "lucide-react";
import { Badge } from "@/shared/components/ui/Badge";
import { Button } from "@/shared/components/ui/Button";
import { Select } from "@/shared/components/ui/Select";
import { cn } from "@/shared/utils/cn";

export interface QueuedScanFile {
  id: string;
  file: File;
  frameNumber: number;
  previewUrl: string;
  progressPct: number;
  status: "queued" | "uploading" | "uploaded" | "error";
  errorMessage?: string;
}

export interface BatchScanDropzoneProps {
  files: QueuedScanFile[];
  scannerModel: string;
  onScannerModelChange: (model: string) => void;
  onAddFiles: (incoming: File[]) => void;
  onRemoveFile: (fileId: string) => void;
  onStartUpload: () => void;
  isUploading: boolean;
}

const SCANNER_MODEL_OPTIONS = [
  { value: "NORITSU_HS1800", label: "Noritsu HS-1800" },
  { value: "FRONTIER_SP3000", label: "Fuji Frontier SP-3000" },
  { value: "NORITSU_LS600", label: "Noritsu LS-600" },
  { value: "HASSELBLAD_FLEXTIGHT", label: "Hasselblad Flextight X5" },
];

export const BatchScanDropzone: React.FC<BatchScanDropzoneProps> = ({
  files,
  scannerModel,
  onScannerModelChange,
  onAddFiles,
  onRemoveFile,
  onStartUpload,
  isUploading,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  const handleFilesSelected = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const valid = Array.from(fileList).filter(
      (f) => f.type.startsWith("image/") || /\.(jpe?g|png|tiff?|webp)$/i.test(f.name)
    );
    if (valid.length > 0) {
      onAddFiles(valid);
    }
  };

  return (
    <section className="rounded-[var(--radius-card)] bg-surface border border-border p-5 sm:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-serif text-xl font-semibold text-ink">
            1. Tải lên lô ảnh scan gốc (Direct S3 PUT)
          </h2>
          <p className="text-xs text-ink-secondary">
            Ảnh được đẩy thẳng lên bộ nhớ S3/MinIO qua Presigned URL để giữ nguyên độ phân giải gốc.
          </p>
        </div>

        <div className="w-full sm:w-64">
          <Select
            label="Dòng máy scan sử dụng"
            value={scannerModel}
            options={SCANNER_MODEL_OPTIONS}
            onChange={(e) => onScannerModelChange(e.target.value)}
            disabled={isUploading}
          />
        </div>
      </div>

      {/* Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragOver(true);
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragOver(false);
          handleFilesSelected(e.dataTransfer.files);
        }}
        className={cn(
          "rounded-[var(--radius-card)] border-2 border-dashed p-8 text-center transition-colors space-y-3 bg-canvas",
          isDragOver ? "border-terracotta bg-terracotta-subtle/30" : "border-border-strong"
        )}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          accept="image/*,.tif,.tiff"
          aria-label="Chọn nhiều ảnh scan gốc"
          className="hidden"
          onChange={(e) => {
            handleFilesSelected(e.target.files);
            e.target.value = "";
          }}
        />

        <div className="w-12 h-12 rounded-2xl bg-terracotta-subtle text-terracotta-cta flex items-center justify-center mx-auto">
          <UploadCloud className="w-6 h-6" />
        </div>

        <div className="space-y-1">
          <p className="text-sm font-semibold text-ink">
            Kéo thả trọn bộ 36 khung ảnh JPEG / TIFF vào đây
          </p>
          <p className="text-xs text-ink-secondary">
            Hỗ trợ tải đồng thời nhiều ảnh kèm tự động đánh số khung hình &amp; kiểm định AI QC 2 tầng.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={isUploading}
          onClick={() => inputRef.current?.click()}
        >
          Chọn tệp ảnh từ máy tính
        </Button>
      </div>

      {/* Per-File Upload Progress Queue */}
      {files.length > 0 && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold text-ink">
              Danh sách tệp chờ tải ({files.length} khung hình)
            </p>
            <Button
              type="button"
              variant="primary"
              size="sm"
              isLoading={isUploading}
              leftIcon={<UploadCloud className="w-4 h-4" />}
              onClick={onStartUpload}
            >
              Tải lên S3 &amp; Chạy kiểm định AI QC
            </Button>
          </div>

          <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
            {files.map((item) => (
              <div
                key={item.id}
                className="rounded-xl bg-canvas border border-border p-3 flex items-center gap-3"
              >
                <div className="w-12 h-9 rounded-lg bg-surface border border-border overflow-hidden flex items-center justify-center shrink-0">
                  {item.previewUrl ? (
                    <img
                      src={item.previewUrl}
                      alt={item.file.name}
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <FileImage className="w-4 h-4 text-ink-muted" />
                  )}
                </div>

                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-ink truncate">
                      #{String(item.frameNumber).padStart(2, "0")} · {item.file.name}
                    </span>
                    <span className="text-ink-muted tabular-nums shrink-0">
                      {item.progressPct}%
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-pill overflow-hidden">
                    <div
                      className={cn(
                        "h-full rounded-full transition-all duration-300",
                        item.status === "error"
                          ? "bg-brick-text"
                          : item.status === "uploaded"
                            ? "bg-sage-text"
                            : "bg-terracotta-cta"
                      )}
                      style={{ width: `${item.progressPct}%` }}
                    />
                  </div>
                  {item.errorMessage && (
                    <p className="text-[11px] text-brick-text">{item.errorMessage}</p>
                  )}
                </div>

                <div className="shrink-0">
                  {item.status === "uploaded" ? (
                    <Badge variant="sage" size="sm">
                      <CheckCircle2 className="w-3 h-3 mr-1" />
                      Đã tải
                    </Badge>
                  ) : item.status === "uploading" ? (
                    <Loader2 className="w-4 h-4 animate-spin text-terracotta-cta" />
                  ) : (
                    <button
                      type="button"
                      aria-label={`Xóa tệp ${item.file.name}`}
                      disabled={isUploading}
                      onClick={() => onRemoveFile(item.id)}
                      className="p-1.5 rounded-lg text-ink-muted hover:text-brick-text hover:bg-brick-bg/50 cursor-pointer disabled:opacity-40"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
