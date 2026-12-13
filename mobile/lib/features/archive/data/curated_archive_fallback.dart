import '../models/archive_models.dart';

/// Dữ liệu Kho ảnh số mẫu giữ nguyên tỉ lệ gốc `3:2` và `1:1` dùng khi
/// người dùng chưa có cuộn phim trả về hoặc backend đang offline.
final List<ArchiveAlbum> curatedArchiveAlbums = [
  ArchiveAlbum(
    id: 'album-saigon-2026',
    title: 'Sài Gòn nắng chiều',
    description: 'Những cuộn phim 35mm chụp quanh Quận 1 & Quận 3.',
    visibility: 'PUBLIC',
    createdAt: DateTime(2026, 11, 15),
  ),
  ArchiveAlbum(
    id: 'album-dalat-2026',
    title: 'Đà Lạt sương sớm',
    description: 'Khổ trung 120 và ECN-2 điện ảnh.',
    visibility: 'PRIVATE',
    createdAt: DateTime(2026, 11, 28),
  ),
];

final List<ArchiveRoll> curatedArchiveRolls = [
  ArchiveRoll(
    id: 'roll-portra-400-sg',
    albumId: 'album-saigon-2026',
    rollTitle: 'Kodak Portra 400 — Sài Gòn cuối thu',
    cameraModel: 'Nikon FM2n',
    lensModel: 'Nikkor 50mm f/1.4 AI-S',
    shotIso: 400,
    shotDate: '2026-11-24',
    processType: 'C41',
    scanScannerModel: 'NORITSU_HS1800',
    frameCount: 4,
    totalSizeBytes: 58400000,
    rawExpiresAt: DateTime.now().add(const Duration(days: 24)),
    createdAt: DateTime(2026, 11, 25, 18, 20),
    frames: const [
      ArchiveFrame(
        id: 'frame-sg-01',
        frameNumber: 1,
        webUrl:
            'https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=1200&q=85',
        thumbUrl:
            'https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=600&q=80',
        widthPx: 3000,
        heightPx: 2000, // 3:2 landscape
        sizeBytes: 14800000,
        qcStatus: 'PASSED',
        isFavorite: true,
        exifNotes: FrameExifNotes(
          aperture: 'f/2.8',
          shutterSpeed: '1/500s',
          locationNote: 'Đường Nguyễn Huệ, Quận 1',
          personalNote: 'Nắng chiều chiếu xiên rất mềm.',
        ),
      ),
      ArchiveFrame(
        id: 'frame-sg-02',
        frameNumber: 2,
        webUrl:
            'https://images.unsplash.com/photo-1492691527719-9d1e07e534b4?auto=format&fit=crop&w=1200&q=85',
        thumbUrl:
            'https://images.unsplash.com/photo-1492691527719-9d1e07e534b4?auto=format&fit=crop&w=600&q=80',
        widthPx: 3000,
        heightPx: 2000, // 3:2 landscape
        sizeBytes: 15100000,
        qcStatus: 'PASSED',
        exifNotes: FrameExifNotes(
          aperture: 'f/4',
          shutterSpeed: '1/250s',
          locationNote: 'Chung cư cũ Tôn Thất Đạm',
        ),
      ),
      ArchiveFrame(
        id: 'frame-sg-03',
        frameNumber: 3,
        webUrl:
            'https://images.unsplash.com/photo-1519501025264-65ba15a82390?auto=format&fit=crop&w=1200&q=85',
        thumbUrl:
            'https://images.unsplash.com/photo-1519501025264-65ba15a82390?auto=format&fit=crop&w=600&q=80',
        widthPx: 2400,
        heightPx: 2400, // 1:1 square
        sizeBytes: 13900000,
        qcStatus: 'PASSED',
        exifNotes: FrameExifNotes(
          aperture: 'f/2',
          shutterSpeed: '1/125s',
          locationNote: 'Phố đi bộ lúc lên đèn',
        ),
      ),
      ArchiveFrame(
        id: 'frame-sg-04',
        frameNumber: 4,
        webUrl:
            'https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?auto=format&fit=crop&w=1200&q=85',
        thumbUrl:
            'https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?auto=format&fit=crop&w=600&q=80',
        widthPx: 3000,
        heightPx: 2000,
        sizeBytes: 14600000,
        qcStatus: 'WARNING',
      ),
    ],
  ),
  ArchiveRoll(
    id: 'roll-vision3-500t-dl',
    albumId: 'album-dalat-2026',
    rollTitle: 'Kodak Vision3 500T — Đêm Đà Lạt',
    cameraModel: 'Hasselblad 500C/M',
    lensModel: 'Planar 80mm f/2.8',
    shotIso: 500,
    shotDate: '2026-11-29',
    processType: 'ECN2',
    scanScannerModel: 'FRONTIER_SP3000',
    frameCount: 2,
    totalSizeBytes: 34200000,
    rawExpiresAt: DateTime.now().add(const Duration(days: 28)),
    createdAt: DateTime(2026, 11, 30, 10, 15),
    frames: const [
      ArchiveFrame(
        id: 'frame-dl-01',
        frameNumber: 1,
        webUrl:
            'https://images.unsplash.com/photo-1501785888041-af3ef285b470?auto=format&fit=crop&w=1200&q=85',
        thumbUrl:
            'https://images.unsplash.com/photo-1501785888041-af3ef285b470?auto=format&fit=crop&w=600&q=80',
        widthPx: 2400,
        heightPx: 2400, // 1:1 medium format
        sizeBytes: 17100000,
        qcStatus: 'PASSED',
        isFavorite: true,
      ),
      ArchiveFrame(
        id: 'frame-dl-02',
        frameNumber: 2,
        webUrl:
            'https://images.unsplash.com/photo-1469474968028-56623f02e42e?auto=format&fit=crop&w=1200&q=85',
        thumbUrl:
            'https://images.unsplash.com/photo-1469474968028-56623f02e42e?auto=format&fit=crop&w=600&q=80',
        widthPx: 3000,
        heightPx: 2000,
        sizeBytes: 17100000,
        qcStatus: 'PASSED',
      ),
    ],
  ),
];
