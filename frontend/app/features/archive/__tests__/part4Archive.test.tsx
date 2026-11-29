import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { httpClient } from "@/shared/api/httpClient";
import { archiveApi, mapToConsumerAiFeedback } from "../api/archiveApi";
import { FrameInspectorDrawer } from "../components/FrameInspectorDrawer";
import { RollCard } from "../components/RollCard";
import type { ArchiveFrame, ArchiveRoll, RawScanDiagnosticResponse } from "../types";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const SAMPLE_UUID_1 = "0194f000-1111-7222-8333-aaaaaaaaaaaa";
const SAMPLE_UUID_2 = "0194f000-2222-7333-9444-bbbbbbbbbbbb";
const SAMPLE_FRAME_UUID = "0194f000-3333-7444-a555-cccccccccccc";

const sampleFrames: ArchiveFrame[] = [
  {
    id: SAMPLE_FRAME_UUID,
    frameNumber: 1,
    thumbUrl: "https://example.com/thumb-1.jpg",
    webUrl: "https://example.com/web-1.jpg",
    widthPx: 3600,
    heightPx: 2400,
    sizeBytes: 6_200_000,
    qcStatus: "PASSED",
    isFavorite: false,
    exifMetadata: {
      aperture: "f/2.8",
      shutterSpeed: "1/250s",
      locationNote: "Hồ Xuân Hương",
    },
  },
  {
    id: "0194f000-4444-7555-b666-dddddddddddd",
    frameNumber: 2,
    thumbUrl: "https://example.com/thumb-2.jpg",
    webUrl: "https://example.com/web-2.jpg",
    widthPx: 3600,
    heightPx: 2400,
    sizeBytes: 5_800_000,
    qcStatus: "NEEDS_ATTENTION",
    isFavorite: true,
  },
];

const sampleRoll: ArchiveRoll = {
  id: SAMPLE_UUID_1,
  albumId: SAMPLE_UUID_2,
  rollTitle: "Kodak Portra 400 — Sáng Đà Lạt",
  cameraModel: "Nikon FM2n",
  lensModel: "50mm f/1.4",
  shotIso: 400,
  shotDate: "2026-10-12",
  processType: "C41",
  scanScannerModel: "NORITSU_HS1800",
  contactSheetUrl: null,
  frameCount: 36,
  totalSizeBytes: 210_000_000,
  rawExpiresAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(),
  createdAt: "2026-10-15T08:00:00Z",
  frames: sampleFrames,
};

describe("Part 4 — Digital Film Archive & Frame Inspector", () => {
  it("renders RollCard with natural Vietnamese labels and zero UUIDs or raw enum codes", () => {
    const { container } = render(
      <MemoryRouter>
        <RollCard roll={sampleRoll} albumTitle="Đà Lạt mùa thu" />
      </MemoryRouter>
    );

    const text = container.textContent || "";
    expect(text).toContain("Kodak Portra 400 — Sáng Đà Lạt");
    expect(text).toContain("Nikon FM2n · 50mm f/1.4");
    expect(text).toContain("Phim màu C-41");
    expect(text).toContain("Noritsu HS-1800");
    expect(text).toContain("Đà Lạt mùa thu");
    expect(text).toMatch(/Lưu bản gốc thêm \d+ ngày/);
    expect(text).toContain("#01");
    expect(text).toContain("#02");

    // Strict consumer privacy checks
    expect(text).not.toContain(SAMPLE_UUID_1);
    expect(text).not.toContain(SAMPLE_UUID_2);
    expect(text).not.toContain(SAMPLE_FRAME_UUID);
    expect(text).not.toContain("C41");
    expect(text).not.toContain("NORITSU_HS1800");
    expect(text).not.toContain("PASSED");
    expect(text).not.toContain("NEEDS_ATTENTION");
  });

  it("maps ScanDiagnosticResponse into human-friendly Vietnamese feedback without exposing raw CV metrics", () => {
    const rawResponse: RawScanDiagnosticResponse = {
      reportId: "0194f000-5555-7666-c777-eeeeeeeeeeee",
      archiveFrameId: SAMPLE_FRAME_UUID,
      archiveRollId: SAMPLE_UUID_1,
      frameNumber: 1,
      labId: "0194f000-6666-7777-d888-ffffffffffff",
      stage1ClassicalCvMetrics: {
        laplacianSharpnessScore: 94.5,
        exposureMeanLuminance: 42.1,
        darkPixelRatio: 0.62,
        brightPixelRatio: 0.04,
        dustScratchBlobCount: 1,
        colorCastCieScore: 4.2,
        stage1ExecutionTimeMs: 184,
      },
      stage2VisionDiagnostic: {
        executed: true,
        visionModelUsed: "gemini-2.5-flash",
        detectedDefect: "UNDEREXPOSED_SHADOWS",
        defectAttribution: "CAMERA_EXPOSURE",
        attributionConfidence: 0.91,
        visionCritiqueVi:
          "Vùng tối hơi chìm nhẹ nhưng sắc da và ánh sáng buổi sớm vẫn giữ được độ chuyển mượt mà.",
        recommendedActionVi:
          "Cuộn sau khi chụp ngược sáng sớm, bạn có thể bù thêm một nấc sáng để giữ chi tiết hậu cảnh.",
      },
      overallQualityScore: 81.4,
      updatedArchiveQcStatus: "NEEDS_ATTENTION",
      analyzedAt: "2026-10-16T09:30:00Z",
    };

    const feedback = mapToConsumerAiFeedback(rawResponse);
    const serialized = JSON.stringify(feedback);

    expect(feedback.summaryLabel).toBe("Có gợi ý chỉnh sáng nhẹ");
    expect(feedback.visionCritiqueVi).toContain("Vùng tối hơi chìm nhẹ");
    expect(feedback.recommendedActionVi).toContain("bù thêm một nấc sáng");
    expect(feedback.originHintVi).toContain("đo sáng");

    expect(serialized).not.toContain("94.5");
    expect(serialized).not.toContain("0.62");
    expect(serialized).not.toContain("184");
    expect(serialized).not.toContain("81.4");
    expect(serialized).not.toContain("0.91");
    expect(serialized).not.toContain("laplacian");
    expect(serialized).not.toContain("gemini");
    expect(serialized).not.toContain("CAMERA_EXPOSURE");
    expect(serialized).not.toContain("NEEDS_ATTENTION");
    expect(serialized).not.toContain(SAMPLE_FRAME_UUID);
  });

  it("renders FrameInspectorDrawer AI card cleanly and triggers favorite & AI callbacks", async () => {
    const onAnalyzeFrame = vi.fn().mockResolvedValue(undefined);
    const onToggleFavorite = vi.fn();

    const aiFeedback = mapToConsumerAiFeedback({
      stage1ClassicalCvMetrics: {
        laplacianSharpnessScore: 91.2,
        exposureMeanLuminance: 122,
        darkPixelRatio: 0.14,
        brightPixelRatio: 0.08,
        dustScratchBlobCount: 1,
        colorCastCieScore: 3.1,
        stage1ExecutionTimeMs: 145,
      },
      stage2VisionDiagnostic: {
        executed: true,
        visionModelUsed: "gemini-2.5-pro",
        defectAttribution: "LAB_SCANNER",
        visionCritiqueVi:
          "Ánh sáng buổi sáng lên chi tiết rất đều, màu xanh lá giữ được độ dịu tự nhiên.",
        recommendedActionVi: "Bạn có thể tải bản gốc để rửa ảnh khổ lớn.",
      },
      updatedArchiveQcStatus: "EXCELLENT",
    });

    const { container } = render(
      <FrameInspectorDrawer
        roll={sampleRoll}
        frame={sampleFrames[0]}
        frames={sampleFrames}
        isOpen={true}
        onClose={vi.fn()}
        onSelectFrame={vi.fn()}
        onToggleFavorite={onToggleFavorite}
        onDownloadFrame={vi.fn()}
        onSaveExifNotes={vi.fn()}
        aiFeedback={aiFeedback}
        onAnalyzeFrame={onAnalyzeFrame}
        lightboxOpen={false}
        onLightboxOpenChange={vi.fn()}
      />
    );

    const text = container.textContent || "";
    expect(text).toContain("Gợi ý từ Trợ lý AI");
    expect(text).toContain("Ánh sáng buổi sáng lên chi tiết rất đều");
    expect(text).toContain("Khung hình chất lượng cao");

    // Ensure no raw CV metrics or model/enum names appear in drawer DOM
    expect(text).not.toContain("91.2");
    expect(text).not.toContain("145");
    expect(text).not.toContain("gemini");
    expect(text).not.toContain("EXCELLENT");
    expect(text).not.toContain("LAB_SCANNER");
    expect(text).not.toContain(SAMPLE_FRAME_UUID);

    fireEvent.click(screen.getByRole("button", { name: /Yêu thích/i }));
    expect(onToggleFavorite).toHaveBeenCalledWith(sampleFrames[0]);

    const noteInput = screen.getByLabelText(/Ghi chú thêm cho AI/i);
    fireEvent.change(noteInput, { target: { value: "Góc trái hơi tối" } });
    fireEvent.click(screen.getByRole("button", { name: /Nhận xét lại khung hình/i }));

    await waitFor(() => {
      expect(onAnalyzeFrame).toHaveBeenCalledWith(sampleFrames[0], "Góc trái hơi tối");
    });
  });

  it("calls backend DigitalArchive & AI Scan Diagnostics endpoints with expected paths", async () => {
    const patchSpy = vi.spyOn(httpClient, "patch").mockResolvedValue({
      data: {
        id: SAMPLE_FRAME_UUID,
        frameNumber: 1,
        isFavorite: true,
      },
    } as never);

    const postSpy = vi.spyOn(httpClient, "post").mockResolvedValue({
      data: {
        success: true,
        data: {
          stage1ClassicalCvMetrics: {
            laplacianSharpnessScore: 88,
            exposureMeanLuminance: 120,
            darkPixelRatio: 0.1,
            brightPixelRatio: 0.05,
            dustScratchBlobCount: 0,
            colorCastCieScore: 4,
            stage1ExecutionTimeMs: 110,
          },
          stage2VisionDiagnostic: {
            executed: true,
            visionModelUsed: "gemini-2.5-flash",
            visionCritiqueVi: "Ảnh sắc nét và có chiều sâu tốt.",
            recommendedActionVi: "Sẵn sàng để lưu trữ dài hạn.",
          },
          updatedArchiveQcStatus: "PASSED",
        },
      },
    } as never);

    const updated = await archiveApi.updateFrame(SAMPLE_FRAME_UUID, {
      isFavorite: true,
    });
    expect(updated.isFavorite).toBe(true);
    expect(patchSpy).toHaveBeenCalledWith(
      `/api/v1/archive/frames/${SAMPLE_FRAME_UUID}`,
      undefined,
      { params: { isFavorite: true } }
    );

    const ai = await archiveApi.diagnoseFrameQuality(SAMPLE_FRAME_UUID, {
      userSymptomNote: "Kiểm tra độ nét",
    });
    expect(ai.visionCritiqueVi).toBe("Ảnh sắc nét và có chiều sâu tốt.");
    expect(postSpy).toHaveBeenCalledWith(
      `/api/v1/ai/scan-diagnostics/${SAMPLE_FRAME_UUID}`,
      {
        runVisionLlmStage2: true,
        userSymptomNote: "Kiểm tra độ nét",
      }
    );
  });
});
