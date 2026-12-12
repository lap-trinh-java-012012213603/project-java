import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import 'package:photo_view/photo_view.dart';
import 'package:share_plus/share_plus.dart';

import '../../../../core/network/api_envelope.dart';
import '../../../../core/theme/analog_colors.dart';
import '../../../../core/theme/analog_theme.dart';
import '../../../../core/utils/formatters.dart';
import '../../../../core/widgets/widgets.dart';
import '../../models/archive_models.dart';
import '../controllers/archive_controllers.dart';

/// Xem ảnh toàn màn hình bằng `PhotoView` kèm Exif, Yêu thích, Lưu vào Thư viện (`gal`),
/// Chia sẻ (`share_plus`) và Nhận xét AI Scan QC (`MOB-06`).
class ArchiveFrameLightboxScreen extends ConsumerStatefulWidget {
  const ArchiveFrameLightboxScreen({
    super.key,
    required this.rollId,
    required this.initialIndex,
  });

  final String rollId;
  final int initialIndex;

  @override
  ConsumerState<ArchiveFrameLightboxScreen> createState() =>
      _ArchiveFrameLightboxScreenState();
}

class _ArchiveFrameLightboxScreenState
    extends ConsumerState<ArchiveFrameLightboxScreen> {
  late final PageController _pageController;
  late int _currentIndex;
  bool _isSavingGallery = false;
  bool _isAnalyzingAi = false;

  @override
  void initState() {
    super.initState();
    _currentIndex = widget.initialIndex;
    _pageController = PageController(initialPage: widget.initialIndex);
  }

  @override
  void dispose() {
    _pageController.dispose();
    super.dispose();
  }

  Future<void> _saveToGallery(ArchiveFrame frame) async {
    setState(() => _isSavingGallery = true);
    try {
      await ref
          .read(archiveRollDetailControllerProvider(widget.rollId).notifier)
          .saveFrameToGallery(frame);
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              'Đã lưu ảnh gốc khung ${frame.frameLabel} vào Thư viện ảnh.',
            ),
          ),
        );
      }
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(parseApiError(error))));
      }
    } finally {
      if (mounted) setState(() => _isSavingGallery = false);
    }
  }

  Future<void> _shareFrame(ArchiveRoll roll, ArchiveFrame frame) async {
    final box = context.findRenderObject() as RenderBox?;
    final origin = box != null ? box.localToGlobal(Offset.zero) & box.size : null;
    await SharePlus.instance.share(
      ShareParams(
        title: '${roll.rollTitle} · ${frame.frameLabel}',
        text:
            'Khung ${frame.frameLabel} từ cuộn "${roll.rollTitle}" trên AnalogHub: ${frame.displayImageUrl}',
        sharePositionOrigin: origin,
      ),
    );
  }

  Future<void> _openExifSheet(ArchiveFrame frame) async {
    final apertureCtrl = TextEditingController(
      text: frame.exifNotes.aperture ?? '',
    );
    final shutterCtrl = TextEditingController(
      text: frame.exifNotes.shutterSpeed ?? '',
    );
    final locCtrl = TextEditingController(
      text: frame.exifNotes.locationNote ?? '',
    );
    final noteCtrl = TextEditingController(
      text: frame.exifNotes.personalNote ?? '',
    );
    bool saving = false;

    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (sheetCtx) => StatefulBuilder(
        builder: (ctx, setSheetState) {
          final inset = MediaQuery.of(ctx).viewInsets.bottom;
          return Padding(
            padding: EdgeInsets.fromLTRB(20, 16, 20, inset + 24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  'Ghi chú Exif · Khung ${frame.frameLabel}',
                  style: AnalogTheme.editorialStyle(
                    fontSize: 20,
                    fontWeight: FontWeight.w600,
                  ),
                ),
                const SizedBox(height: 12),
                Row(
                  children: [
                    Expanded(
                      child: TextField(
                        key: const Key('exif_aperture_field'),
                        controller: apertureCtrl,
                        decoration: const InputDecoration(
                          labelText: 'Khẩu độ',
                          hintText: 'f/2.8',
                        ),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: TextField(
                        key: const Key('exif_shutter_field'),
                        controller: shutterCtrl,
                        decoration: const InputDecoration(
                          labelText: 'Tốc độ màn trập',
                          hintText: '1/250s',
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: locCtrl,
                  decoration: const InputDecoration(
                    labelText: 'Địa điểm chụp',
                    hintText: 'Quận 1, TP. Hồ Chí Minh',
                  ),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: noteCtrl,
                  maxLines: 2,
                  decoration: const InputDecoration(
                    labelText: 'Ghi chú cá nhân',
                  ),
                ),
                const SizedBox(height: 16),
                AnalogButton(
                  key: const Key('exif_save_btn'),
                  label: 'Lưu ghi chú Exif',
                  fullWidth: true,
                  size: AnalogButtonSize.lg,
                  isLoading: saving,
                  onPressed: saving
                      ? null
                      : () async {
                          setSheetState(() => saving = true);
                          try {
                            await ref
                                .read(
                                  archiveRollDetailControllerProvider(
                                    widget.rollId,
                                  ).notifier,
                                )
                                .saveExifNotes(
                                  frame,
                                  FrameExifNotes(
                                    aperture: apertureCtrl.text,
                                    shutterSpeed: shutterCtrl.text,
                                    locationNote: locCtrl.text,
                                    personalNote: noteCtrl.text,
                                  ),
                                );
                            if (ctx.mounted) Navigator.of(ctx).pop();
                          } catch (error) {
                            setSheetState(() => saving = false);
                            if (ctx.mounted) {
                              ScaffoldMessenger.of(ctx).showSnackBar(
                                SnackBar(content: Text(parseApiError(error))),
                              );
                            }
                          }
                        },
                ),
              ],
            ),
          );
        },
      ),
    );

    apertureCtrl.dispose();
    shutterCtrl.dispose();
    locCtrl.dispose();
    noteCtrl.dispose();
  }

  Future<void> _openAiScanCritique(ArchiveFrame frame) async {
    setState(() => _isAnalyzingAi = true);
    try {
      final report = await ref
          .read(archiveRollDetailControllerProvider(widget.rollId).notifier)
          .runAiScanCritique(frame);
      if (!mounted) return;
      await showModalBottomSheet<void>(
        context: context,
        isScrollControlled: true,
        useSafeArea: true,
        builder: (sheetCtx) => _ScanQualityReportSheet(
          frameLabel: frame.frameLabel,
          report: report,
        ),
      );
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(parseApiError(error))));
      }
    } finally {
      if (mounted) setState(() => _isAnalyzingAi = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(archiveRollDetailControllerProvider(widget.rollId));
    final roll = state.roll;
    if (roll == null || roll.frames.isEmpty) {
      return const Scaffold(backgroundColor: Colors.black);
    }

    final safeIdx = _currentIndex.clamp(0, roll.frames.length - 1);
    final activeFrame = roll.frames[safeIdx];

    return Scaffold(
      backgroundColor: Colors.black,
      appBar: AppBar(
        backgroundColor: Colors.black,
        foregroundColor: Colors.white,
        shape: const Border(),
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Khung ${activeFrame.frameLabel} (${safeIdx + 1}/${roll.frames.length})',
              style: const TextStyle(color: Colors.white, fontSize: 16),
            ),
            if (activeFrame.sizeBytes != null)
              Text(
                '${activeFrame.widthPx ?? ''}×${activeFrame.heightPx ?? ''} · ${formatFileSizeVi(activeFrame.sizeBytes)}',
                style: const TextStyle(color: Colors.white60, fontSize: 11),
              ),
          ],
        ),
        actions: [
          IconButton(
            tooltip: 'Chia sẻ khung hình',
            onPressed: () => _shareFrame(roll, activeFrame),
            icon: const Icon(Icons.share_outlined),
          ),
        ],
      ),
      body: PageView.builder(
        controller: _pageController,
        itemCount: roll.frames.length,
        onPageChanged: (idx) => setState(() => _currentIndex = idx),
        itemBuilder: (context, idx) {
          final frame = roll.frames[idx];
          return PhotoView(
            imageProvider: CachedNetworkImageProvider(frame.displayImageUrl),
            backgroundDecoration: const BoxDecoration(color: Colors.black),
            initialScale: PhotoViewComputedScale.contained,
            minScale: PhotoViewComputedScale.contained * 0.85,
            maxScale: PhotoViewComputedScale.covered * 3.0,
          );
        },
      ),
      bottomNavigationBar: SafeArea(
        top: false,
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 10),
          decoration: const BoxDecoration(
            color: Color(0xFF141414),
            border: Border(top: BorderSide(color: Color(0xFF2B2B2B))),
          ),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.spaceAround,
            children: [
              _LightboxActionButton(
                key: const Key('lightbox_fav_btn'),
                icon: activeFrame.isFavorite
                    ? Icons.favorite_rounded
                    : Icons.favorite_border_rounded,
                label: 'Yêu thích',
                activeColor: activeFrame.isFavorite
                    ? AnalogColors.terracottaAccent
                    : Colors.white,
                onTap: () => ref
                    .read(
                      archiveRollDetailControllerProvider(
                        widget.rollId,
                      ).notifier,
                    )
                    .toggleFavorite(activeFrame),
              ),
              _LightboxActionButton(
                key: const Key('lightbox_exif_btn'),
                icon: Icons.tune_rounded,
                label: 'Exif',
                onTap: () => _openExifSheet(activeFrame),
              ),
              _LightboxActionButton(
                key: const Key('lightbox_save_gallery_btn'),
                icon: Icons.download_rounded,
                label: _isSavingGallery ? 'Đang lưu...' : 'Lưu ảnh gốc',
                onTap: _isSavingGallery
                    ? null
                    : () => _saveToGallery(activeFrame),
              ),
              _LightboxActionButton(
                key: const Key('lightbox_ai_critique_btn'),
                icon: Icons.auto_awesome_rounded,
                label: _isAnalyzingAi ? 'Đang chấm...' : 'Nhận xét AI',
                activeColor: AnalogColors.terracottaAccent,
                onTap: _isAnalyzingAi
                    ? null
                    : () => _openAiScanCritique(activeFrame),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _LightboxActionButton extends StatelessWidget {
  const _LightboxActionButton({
    super.key,
    required this.icon,
    required this.label,
    required this.onTap,
    this.activeColor = Colors.white,
  });

  final IconData icon;
  final String label;
  final VoidCallback? onTap;
  final Color activeColor;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      borderRadius: BorderRadius.circular(AnalogRadii.control),
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, size: 22, color: activeColor),
            const SizedBox(height: 4),
            Text(
              label,
              style: TextStyle(
                color: activeColor,
                fontSize: 11,
                fontWeight: FontWeight.w500,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _ScanQualityReportSheet extends StatelessWidget {
  const _ScanQualityReportSheet({
    required this.frameLabel,
    required this.report,
  });

  final String frameLabel;
  final ScanQualityReport report;

  @override
  Widget build(BuildContext context) {
    return SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(20, 16, 20, 28),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const Icon(
                Icons.auto_awesome_rounded,
                color: AnalogColors.terracottaCta,
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  'Nhận xét AI · Khung $frameLabel',
                  style: AnalogTheme.editorialStyle(
                    fontSize: 20,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ),
              IconButton(
                onPressed: () => Navigator.of(context).pop(),
                icon: const Icon(Icons.close_rounded),
              ),
            ],
          ),
          const SizedBox(height: 8),
          AnalogBadge(
            label: report.summaryLabel,
            variant: AnalogBadgeVariant.sage,
          ),
          const SizedBox(height: 14),
          GridView.count(
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            crossAxisCount: 2,
            crossAxisSpacing: 10,
            mainAxisSpacing: 10,
            childAspectRatio: 1.32,
            children: [
              _QcMetricCard(title: 'Độ nét', body: report.sharpnessVi),
              _QcMetricCard(title: 'Phơi sáng', body: report.exposureVi),
              _QcMetricCard(title: 'Màu sắc', body: report.colorVi),
              _QcMetricCard(title: 'Bề mặt phim', body: report.surfaceVi),
            ],
          ),
          const SizedBox(height: 14),
          Text(
            'Đánh giá tổng quan',
            style: Theme.of(context).textTheme.titleSmall,
          ),
          const SizedBox(height: 4),
          Text(
            report.visionCritiqueVi,
            style: Theme.of(
              context,
            ).textTheme.bodyMedium?.copyWith(color: AnalogColors.ink),
          ),
          const SizedBox(height: 10),
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: AnalogColors.terracottaSubtle,
              borderRadius: BorderRadius.circular(AnalogRadii.control),
            ),
            child: Text(
              'Gợi ý xử lý: ${report.recommendedActionVi}',
              style: Theme.of(
                context,
              ).textTheme.bodySmall?.copyWith(color: AnalogColors.ink),
            ),
          ),
          if (report.originHintVi != null) ...[
            const SizedBox(height: 8),
            Text(
              report.originHintVi!,
              style: Theme.of(context).textTheme.bodySmall,
            ),
          ],
        ],
      ),
    );
  }
}

class _QcMetricCard extends StatelessWidget {
  const _QcMetricCard({required this.title, required this.body});

  final String title;
  final String body;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(11),
      decoration: BoxDecoration(
        color: AnalogColors.surface,
        borderRadius: BorderRadius.circular(AnalogRadii.control),
        border: Border.all(color: AnalogColors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            title,
            style: Theme.of(context).textTheme.labelMedium?.copyWith(
              color: AnalogColors.terracottaCta,
              fontWeight: FontWeight.w700,
            ),
          ),
          const SizedBox(height: 4),
          Expanded(
            child: Text(
              body,
              maxLines: 4,
              overflow: TextOverflow.ellipsis,
              style: Theme.of(
                context,
              ).textTheme.bodySmall?.copyWith(color: AnalogColors.ink),
            ),
          ),
        ],
      ),
    );
  }
}
