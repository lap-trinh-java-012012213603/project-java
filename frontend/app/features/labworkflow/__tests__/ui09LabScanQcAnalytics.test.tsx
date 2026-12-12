import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  labWorkflowApi,
  PREVIEW_ANALYTICS,
  PREVIEW_KANBAN_ROLLS,
  PREVIEW_LAB_PACKAGES,
} from "@/features/labworkflow/api/labWorkflowApi";
import { ordersWalletApi } from "@/features/payment/api/ordersWalletApi";
import LabPortalAnalyticsPage from "@/routes/lab-portal/analytics";
import LabPortalPackagesPage from "@/routes/lab-portal/packages";
import LabPortalScanUploadPage from "@/routes/lab-portal/scan-upload";
import { httpClient } from "@/shared/api/httpClient";
import * as presignedUploadModule from "@/shared/utils/presignedUpload";

function renderWithProviders(ui: React.ReactNode, initialEntries: string[] = ["/"]) {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
    </QueryClientProvider>
  );
}

describe("UI-09 Film Lab Owner Portal — Batch Scan S3 + AI QC, Packages/Capacity & Revenue SVG Analytics", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    if (!URL.createObjectURL) {
      Object.defineProperty(URL, "createObjectURL", {
        writable: true,
        value: vi.fn(() => "blob:http://localhost/scan-preview"),
      });
    } else {
      vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:http://localhost/scan-preview");
    }
  });

  it("executes presign -> direct S3 PUT -> confirm flow and renders 2-stage AI QC Lab vs User attribution", async () => {
    vi.spyOn(labWorkflowApi, "getKanbanRolls").mockResolvedValue(PREVIEW_KANBAN_ROLLS);
    const presignSpy = vi.spyOn(labWorkflowApi, "presignScanBatch").mockResolvedValue({
      batchId: "batch-01",
      rollId: "roll-104",
      items: [
        {
          frameNumber: 1,
          fileName: "frame-01.jpg",
          objectKey: "labs/lab-1/frame-01.jpg",
          uploadUrl: "https://minio.local/presigned/frame-01.jpg",
        },
        {
          frameNumber: 2,
          fileName: "frame-02.jpg",
          objectKey: "labs/lab-1/frame-02.jpg",
          uploadUrl: "https://minio.local/presigned/frame-02.jpg",
        },
      ],
    });
    const putSpy = vi
      .spyOn(presignedUploadModule, "uploadFileToPresignedUrl")
      .mockResolvedValue(undefined);
    const confirmSpy = vi.spyOn(labWorkflowApi, "confirmScanBatch").mockResolvedValue({
      batchId: "batch-01",
      rollId: "roll-104",
      scannerModel: "NORITSU_HS1800",
      overallScore: 94,
      passedFrames: 1,
      totalFrames: 2,
      frames: [
        {
          frameNumber: 1,
          fileName: "frame-01.jpg",
          previewUrl: "blob:http://localhost/scan-preview",
          score: 96,
          passed: true,
          defectOwner: "USER_CAMERA",
          defectTitle: "Lỗi người chụp — Hơi thiếu sáng",
          detailNote: "Âm bản hơi mỏng.",
        },
        {
          frameNumber: 2,
          fileName: "frame-02.jpg",
          previewUrl: "blob:http://localhost/scan-preview",
          score: 62,
          passed: false,
          defectOwner: "LAB_SCANNER",
          defectTitle: "Lỗi Scanner Lab — Sọc bụi dọc",
          detailNote: "Cần vệ sinh cảm biến và scan lại.",
        },
      ],
    });

    renderWithProviders(<LabPortalScanUploadPage />, ["/lab-portal/scan-upload?rollId=roll-104"]);

    const fileInput = screen.getByLabelText("Chọn nhiều ảnh scan gốc") as HTMLInputElement;
    const f1 = new File(["img1"], "frame-01.jpg", { type: "image/jpeg" });
    const f2 = new File(["img2"], "frame-02.jpg", { type: "image/jpeg" });
    fireEvent.change(fileInput, { target: { files: [f1, f2] } });

    expect(screen.getByText(/Danh sách tệp chờ tải \(2 khung hình\)/i)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Tải lên S3 & Chạy kiểm định AI QC/i }));

    await waitFor(() => {
      expect(presignSpy).toHaveBeenCalledTimes(1);
      expect(putSpy).toHaveBeenCalledTimes(2);
      expect(confirmSpy).toHaveBeenCalledTimes(1);
      expect(screen.getByText("1/2 khung đạt chuẩn — 94/100")).toBeTruthy();
    });

    expect(screen.getByText("Lỗi Scanner Lab")).toBeTruthy();
    expect(screen.getByText("Lỗi người chụp")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Scan lại khung lỗi" })).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Xác nhận bàn giao vào Kho ảnh khách" })
    ).toBeTruthy();
  });

  it("manages service packages, toggles package status, adds a package and saves daily capacity", async () => {
    vi.spyOn(labWorkflowApi, "getOwnerPackages").mockResolvedValue(PREVIEW_LAB_PACKAGES);
    const capacitySpy = vi.spyOn(labWorkflowApi, "updateDailyCapacity").mockResolvedValue({
      dailyCapacityMax: 60,
      isAcceptingOrders: true,
    });
    const createSpy = vi.spyOn(labWorkflowApi, "createOwnerPackage").mockResolvedValue({
      id: "pkg-new",
      categoryCode: "DEV_AND_SCAN",
      name: "Tráng & Scan 120 Pro",
      filmFormat: "FMT_120",
      processType: "C41",
      scanResolution: "PRO_TIFF",
      unitPriceVnd: 130000,
      estimatedHours: 24,
      isActive: true,
    });

    renderWithProviders(<LabPortalPackagesPage />, ["/lab-portal/packages"]);

    await waitFor(() => {
      expect(screen.getByText(/In ảnh giấy 10×15 cm/i)).toBeTruthy();
    });

    // Update capacity slider and save
    fireEvent.change(screen.getByLabelText("Công suất tối đa mỗi ngày"), {
      target: { value: "60" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Lưu công suất" }));

    await waitFor(() => {
      expect(capacitySpy).toHaveBeenCalledWith("saigon-analog-lab", 60, true);
    });

    // Open Add Package modal
    fireEvent.click(screen.getByRole("button", { name: "Thêm gói dịch vụ" }));
    fireEvent.change(screen.getByLabelText(/Tên gói dịch vụ/i), {
      target: { value: "Tráng & Scan 120 Pro" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Lưu gói dịch vụ" }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledTimes(1);
    });
  });

  it("renders SSR-safe 7-day SVG RevenueChart and submits payout request from Lab Wallet", async () => {
    vi.spyOn(labWorkflowApi, "getAnalyticsDashboard").mockResolvedValue(PREVIEW_ANALYTICS);
    vi.spyOn(ordersWalletApi, "getMyWallet").mockResolvedValue({
      walletId: "w-lab-01",
      availableBalanceVnd: 18_420_000,
      lockedBalanceVnd: 0,
      totalBalanceVnd: 18_420_000,
      pendingEscrowReceivableVnd: 6_180_000,
      currency: "VND",
    });
    const payoutSpy = vi.spyOn(ordersWalletApi, "requestPayout").mockResolvedValue({
      payoutId: "po-01",
      amountVnd: 2_000_000,
      bankCode: "VCB",
      bankAccountNo: "0071001234567",
      bankAccountName: "NGUYEN QUOC HUY",
      status: "PENDING",
      availableBalanceAfterVnd: 16_420_000,
      lockedBalanceAfterVnd: 2_000_000,
    });

    renderWithProviders(<LabPortalAnalyticsPage />, ["/lab-portal/analytics"]);

    await waitFor(() => {
      expect(
        screen.getByRole("img", { name: "Biểu đồ sản lượng cuộn phim và doanh thu 7 ngày" })
      ).toBeTruthy();
      expect(screen.getByText("18.420.000 ₫")).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: "Yêu cầu rút tiền" }));
    fireEvent.change(screen.getByLabelText(/Số tài khoản ngân hàng/i), {
      target: { value: "0071001234567" },
    });
    fireEvent.change(screen.getByLabelText(/Tên chủ tài khoản/i), {
      target: { value: "NGUYEN QUOC HUY" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Gửi yêu cầu rút tiền" }));

    await waitFor(() => {
      expect(payoutSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          amountVnd: 2_000_000,
          bankCode: "VCB",
          bankAccountNo: "0071001234567",
        })
      );
    });
  });

  it("sends InitiateScanBatchRequest frames payload and normalizes backend InitiateScanBatchResponse", async () => {
    const labId = "b0000001-0000-4000-8000-000000000002";
    const rollId = "8f4be2f6-97fa-49cf-aaf7-01454fa2d60b";
    const postSpy = vi.spyOn(httpClient, "post").mockResolvedValue({
      data: {
        success: true,
        data: {
          batchId: "batch-uuid-1",
          filmRollId: rollId,
          status: "PRESIGNED_ISSUED",
          expectedFrameCount: 1,
          s3Prefix: "private/tenants/lab/orders/ord/rolls/roll/frames",
          frameUploadUrls: [
            {
              frameNumber: 1,
              s3KeyOriginal: "private/tenants/lab/orders/ord/rolls/roll/frames/01_original.jpg",
              uploadPutUrl: "http://localhost:9000/analoghub-media/presigned-01",
              expiresInSeconds: 900,
            },
          ],
        },
      },
    } as never);

    const res = await labWorkflowApi.presignScanBatch(
      labId,
      rollId,
      [
        {
          frameNumber: 1,
          fileName: "scan-01.jpg",
          contentType: "image/jpeg",
          sizeBytes: 204800,
        },
      ],
      "NORITSU_HS1800"
    );

    expect(postSpy).toHaveBeenCalledWith(
      `/api/v1/labs/${labId}/rolls/${rollId}/scan-batches/presign`,
      {
        frames: [
          {
            frameNumber: 1,
            fileName: "scan-01.jpg",
            contentType: "image/jpeg",
            fileSizeBytes: 204800,
          },
        ],
      }
    );
    expect(res).toEqual({
      batchId: "batch-uuid-1",
      rollId,
      items: [
        {
          frameNumber: 1,
          fileName: "scan-01.jpg",
          objectKey: "private/tenants/lab/orders/ord/rolls/roll/frames/01_original.jpg",
          uploadUrl: "http://localhost:9000/analoghub-media/presigned-01",
        },
      ],
    });
  });

  it("sends ConfirmScanBatchRequest metadata and avoids fabricating defect cards on UUID backend 200 null", async () => {
    const labId = "b0000001-0000-4000-8000-000000000002";
    const rollId = "8f4be2f6-97fa-49cf-aaf7-01454fa2d60b";
    const batchId = "batch-uuid-1";
    const postSpy = vi.spyOn(httpClient, "post").mockResolvedValue({
      data: {
        success: true,
        message: "Xác nhận tải lên lô ảnh scan thành công",
        data: null,
      },
    } as never);

    const report = await labWorkflowApi.confirmScanBatch(
      labId,
      rollId,
      batchId,
      "NORITSU_HS1800",
      [
        {
          frameNumber: 1,
          fileName: "scan-01.jpg",
          previewUrl: "blob:http://localhost/01",
          objectKey: "private/tenants/lab/frames/01_original.jpg",
          sizeBytes: 100000,
        },
        {
          frameNumber: 2,
          fileName: "scan-02.png",
          previewUrl: "blob:http://localhost/02",
          objectKey: "private/tenants/lab/frames/02_original.png",
          sizeBytes: 250000,
        },
      ]
    );

    expect(postSpy).toHaveBeenCalledWith(
      `/api/v1/labs/${labId}/rolls/${rollId}/scan-batches/${batchId}/confirm`,
      {
        frames: [
          {
            frameNumber: 1,
            s3KeyOriginal: "private/tenants/lab/frames/01_original.jpg",
            widthPx: null,
            heightPx: null,
            sizeBytes: 100000,
            sha256Checksum: null,
          },
          {
            frameNumber: 2,
            s3KeyOriginal: "private/tenants/lab/frames/02_original.png",
            widthPx: null,
            heightPx: null,
            sizeBytes: 250000,
            sha256Checksum: null,
          },
        ],
      }
    );
    expect(report.passedFrames).toBe(2);
    expect(report.totalFrames).toBe(2);
    expect(report.frames.every((f) => f.passed && f.defectOwner === "NONE")).toBe(true);
  });

  it("calls completeRollDelivery (targetStatus COMPLETED) when confirming delivery to Digital Archive", async () => {
    const labId = "b0000001-0000-4000-8000-000000000002";
    const rollId = "8f4be2f6-97fa-49cf-aaf7-01454fa2d60b";
    const patchSpy = vi.spyOn(httpClient, "patch").mockResolvedValue({
      data: { success: true },
    } as never);

    const result = await labWorkflowApi.completeRollDelivery(labId, rollId);
    expect(patchSpy).toHaveBeenCalledWith(
      `/api/v1/my-labs/${labId}/rolls/${rollId}/status`,
      {
        targetStatus: "COMPLETED",
        note: "Đã kiểm định AI QC và bàn giao vào Kho ảnh số khách hàng",
      }
    );
    expect(result).toEqual({ rollId, status: "COMPLETED" });

    vi.spyOn(labWorkflowApi, "getKanbanRolls").mockResolvedValue(PREVIEW_KANBAN_ROLLS);
    vi.spyOn(labWorkflowApi, "presignScanBatch").mockResolvedValue({
      batchId: "batch-deliver",
      rollId: "roll-104",
      items: [
        {
          frameNumber: 1,
          fileName: "frame-01.jpg",
          objectKey: "labs/lab-1/frame-01.jpg",
          uploadUrl: "https://minio.local/presigned/frame-01.jpg",
        },
      ],
    });
    const putSpy = vi
      .spyOn(presignedUploadModule, "uploadFileToPresignedUrl")
      .mockResolvedValue(undefined);
    vi.spyOn(labWorkflowApi, "confirmScanBatch").mockResolvedValue({
      batchId: "batch-deliver",
      rollId: "roll-104",
      scannerModel: "NORITSU_HS1800",
      overallScore: 95,
      passedFrames: 1,
      totalFrames: 1,
      frames: [
        {
          frameNumber: 1,
          fileName: "frame-01.jpg",
          previewUrl: "blob:http://localhost/scan-preview",
          score: 95,
          passed: true,
          defectOwner: "NONE",
          defectTitle: "Đạt chuẩn AI QC",
          detailNote: "Đạt chuẩn",
        },
      ],
    });
    const deliverSpy = vi
      .spyOn(labWorkflowApi, "completeRollDelivery")
      .mockResolvedValue({ rollId: "roll-104", status: "COMPLETED" });

    renderWithProviders(
      <Routes>
        <Route path="/lab-portal/scan-upload" element={<LabPortalScanUploadPage />} />
        <Route path="/lab-portal" element={<div>Kanban Destination</div>} />
      </Routes>,
      ["/lab-portal/scan-upload?rollId=roll-104"]
    );

    const fileInput = screen.getByLabelText("Chọn nhiều ảnh scan gốc") as HTMLInputElement;
    fireEvent.change(fileInput, {
      target: { files: [new File(["img"], "frame-01.jpg", { type: "image/jpeg" })] },
    });
    fireEvent.click(screen.getByRole("button", { name: /Tải lên S3 & Chạy kiểm định AI QC/i }));

    await waitFor(() => {
      expect(putSpy).toHaveBeenCalledWith(
        "https://minio.local/presigned/frame-01.jpg",
        expect.any(File),
        "image/jpeg"
      );
      expect(
        screen.getByRole("button", { name: "Xác nhận bàn giao vào Kho ảnh khách" })
      ).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: "Xác nhận bàn giao vào Kho ảnh khách" }));
    await waitFor(() => {
      expect(deliverSpy).toHaveBeenCalledTimes(1);
      expect(deliverSpy).toHaveBeenCalledWith("saigon-analog-lab", "roll-104");
      expect(screen.getByText("Bàn giao thành công vào Kho ảnh số của khách hàng!")).toBeTruthy();
      const deliveredBtn = screen.getByRole("button", {
        name: "Đã bàn giao vào Kho ảnh khách",
      }) as HTMLButtonElement;
      expect(deliveredBtn.disabled).toBe(true);
    });

    await waitFor(
      () => {
        expect(screen.getByText("Kanban Destination")).toBeTruthy();
      },
      { timeout: 3000 }
    );
  });
});
