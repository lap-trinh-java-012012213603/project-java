import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../../../core/network/api_envelope.dart';
import '../../../../core/theme/analog_colors.dart';
import '../../../../core/theme/analog_theme.dart';
import '../../../../core/utils/formatters.dart';
import '../../../../core/widgets/widgets.dart';
import '../../models/archive_models.dart';
import '../controllers/archive_controllers.dart';
import 'archive_frame_lightbox_screen.dart';

/// Màn hình Chi tiết Cuộn phim (`MOB-06`).
///
/// Đồng bộ Stitch `2f9e4d15dac2436aabdb289fa80e04d6`:
/// - Header thông số cuộn phim (dòng phim, quy trình, máy chụp, ống kính, máy scan, hạn lưu gốc)
///   + sửa ghi chú cuộn phim.
/// - Chuyển đổi mượt giữa **Lưới ảnh giữ nguyên tỉ lệ gốc `3:2` / `1:1`** (không cắt dọc mất ảnh ngang!)
///   và **Bảng Contact Sheet nền tối buồng tối** kèm nút tạo lại Contact Sheet.
class ArchiveRollDetailScreen extends ConsumerWidget {
  const ArchiveRollDetailScreen({super.key, required this.rollId});

  final String rollId;

  Future<void> _openEditMetadataSheet(
    BuildContext context,
    WidgetRef ref,
    ArchiveRoll roll,
  ) async {
    final titleCtrl = TextEditingController(text: roll.rollTitle);
    final camCtrl = TextEditingController(text: roll.cameraModel ?? '');
    final lensCtrl = TextEditingController(text: roll.lensModel ?? '');
    final isoCtrl = TextEditingController(
      text: roll.shotIso != null ? '${roll.shotIso}' : '',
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
                  'Cập nhật thông số cuộn phim',
                  style: AnalogTheme.editorialStyle(
                    fontSize: 20,
                    fontWeight: FontWeight.w600,
                  ),
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: titleCtrl,
                  decoration: const InputDecoration(labelText: 'Tên cuộn phim'),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: camCtrl,
                  decoration: const InputDecoration(
                    labelText: 'Máy ảnh sử dụng',
                    hintText: 'Nikon FM2n, Leica M6...',
                  ),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: lensCtrl,
                  decoration: const InputDecoration(
                    labelText: 'Ống kính',
                    hintText: 'Nikkor 50mm f/1.4 AI-S...',
                  ),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: isoCtrl,
                  keyboardType: TextInputType.number,
                  decoration: const InputDecoration(labelText: 'ISO chụp'),
                ),
                const SizedBox(height: 16),
                AnalogButton(
                  label: 'Lưu thông số',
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
                                    rollId,
                                  ).notifier,
                                )
                                .updateRollMetadata(
                                  rollTitle: titleCtrl.text,
                                  cameraModel: camCtrl.text,
                                  lensModel: lensCtrl.text,
                                  shotIso: int.tryParse(isoCtrl.text.trim()),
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

    titleCtrl.dispose();
    camCtrl.dispose();
    lensCtrl.dispose();
    isoCtrl.dispose();
  }

  void _openLightbox(BuildContext context, ArchiveRoll roll, int initialIndex) {
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => ArchiveFrameLightboxScreen(
          rollId: roll.id,
          initialIndex: initialIndex,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final state = ref.watch(archiveRollDetailControllerProvider(rollId));
    final notifier = ref.read(
      archiveRollDetailControllerProvider(rollId).notifier,
    );

    if (state.isLoading && state.roll == null) {
      return const Scaffold(
        body: Center(
          child: CircularProgressIndicator(color: AnalogColors.terracottaCta),
        ),
      );
    }

    if (state.errorMessage != null && state.roll == null) {
      return Scaffold(
        appBar: AppBar(title: const Text('Chi tiết cuộn phim')),
        body: Padding(
          padding: const EdgeInsets.all(20),
          child: ErrorRetryView(
            message: state.errorMessage!,
            onRetry: notifier.load,
          ),
        ),
      );
    }

    final roll = state.roll!;
    final isContactSheet = state.viewMode == RollViewMode.contactSheet;

    return Scaffold(
      backgroundColor: isContactSheet
          ? const Color(0xFF141414)
          : AnalogColors.canvas,
      appBar: AppBar(
        backgroundColor: isContactSheet
            ? const Color(0xFF141414)
            : AnalogColors.canvas,
        foregroundColor: isContactSheet ? Colors.white : AnalogColors.ink,
        title: Text(
          roll.rollTitle,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          style: AnalogTheme.editorialStyle(
            fontSize: 18,
            color: isContactSheet ? Colors.white : AnalogColors.ink,
          ),
        ),
        actions: [
          IconButton(
            key: const Key('archive_edit_roll_metadata_btn'),
            tooltip: 'Sửa thông tin cuộn phim',
            onPressed: () => _openEditMetadataSheet(context, ref, roll),
            icon: const Icon(Icons.edit_note_rounded),
          ),
        ],
      ),
      body: RefreshIndicator(
        color: AnalogColors.terracottaCta,
        onRefresh: () => notifier.load(silent: true),
        child: ListView(
          padding: const EdgeInsets.fromLTRB(16, 14, 16, 28),
          children: [
            // 1. Header thông số cuộn phim
            Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: isContactSheet
                    ? const Color(0xFF1E1E1E)
                    : AnalogColors.surface,
                borderRadius: BorderRadius.circular(AnalogRadii.card),
                border: Border.all(
                  color: isContactSheet
                      ? const Color(0xFF2F2F2F)
                      : AnalogColors.border,
                ),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Wrap(
                    spacing: 6,
                    runSpacing: 6,
                    children: [
                      if (roll.processType != null)
                        AnalogBadge(
                          label: formatProcessLabel(roll.processType),
                          variant: AnalogBadgeVariant.terracotta,
                          compact: true,
                        ),
                      if (roll.scanScannerModel != null)
                        AnalogBadge(
                          label: formatScannerLabel(roll.scanScannerModel),
                          variant: AnalogBadgeVariant.neutral,
                          compact: true,
                        ),
                      if (roll.rawExpiresAt != null)
                        AnalogBadge(
                          label: formatDaysRemainingVi(roll.rawExpiresAt),
                          variant: AnalogBadgeVariant.amber,
                          compact: true,
                        ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  Text(
                    [
                      if (roll.cameraModel != null) 'Máy: ${roll.cameraModel}',
                      if (roll.lensModel != null) 'Ống kính: ${roll.lensModel}',
                      if (roll.shotIso != null) 'ISO ${roll.shotIso}',
                    ].join(' · '),
                    style: Theme.of(context).textTheme.bodySmall?.copyWith(
                      color: isContactSheet
                          ? Colors.white70
                          : AnalogColors.inkSecondary,
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 14),

            // 2. Chuyển đổi chế độ: Lưới tỉ lệ gốc vs Bảng Contact Sheet buồng tối
            Row(
              children: [
                Expanded(
                  child: ChoiceChip(
                    key: const Key('archive_mode_natural_grid'),
                    label: const Text('Lưới tỉ lệ gốc'),
                    selected: !isContactSheet,
                    onSelected: (_) =>
                        notifier.setViewMode(RollViewMode.naturalGrid),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: ChoiceChip(
                    key: const Key('archive_mode_contact_sheet'),
                    label: const Text('Contact Sheet'),
                    selected: isContactSheet,
                    onSelected: (_) =>
                        notifier.setViewMode(RollViewMode.contactSheet),
                  ),
                ),
              ],
            ),

            if (isContactSheet) ...[
              const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(
                    child: Text(
                      'Bảng Contact Sheet buồng tối · ${roll.frames.length} khung',
                      style: Theme.of(context).textTheme.labelMedium?.copyWith(
                        color: const Color(0xFFD9B99B),
                      ),
                    ),
                  ),
                  AnalogButton(
                    key: const Key('archive_regenerate_contact_sheet_btn'),
                    label: 'Tạo lại bảng',
                    size: AnalogButtonSize.sm,
                    variant: AnalogButtonVariant.secondary,
                    isLoading: state.isRegeneratingContactSheet,
                    onPressed: state.isRegeneratingContactSheet
                        ? null
                        : () async {
                            try {
                              await notifier.regenerateContactSheet();
                              if (context.mounted) {
                                ScaffoldMessenger.of(context).showSnackBar(
                                  const SnackBar(
                                    content: Text(
                                      'Đã gửi yêu cầu tạo lại Contact Sheet.',
                                    ),
                                  ),
                                );
                              }
                            } catch (error) {
                              if (context.mounted) {
                                ScaffoldMessenger.of(context).showSnackBar(
                                  SnackBar(content: Text(parseApiError(error))),
                                );
                              }
                            }
                          },
                  ),
                ],
              ),
              const SizedBox(height: 12),
              _DarkroomContactSheetView(
                frames: roll.frames,
                onTapFrame: (idx) => _openLightbox(context, roll, idx),
              ),
            ] else ...[
              const SizedBox(height: 14),
              // 3. Lưới ảnh giữ nguyên tỉ lệ gốc (3:2 / 1:1 — KHÔNG cắt dọc mất ảnh ngang!)
              for (int i = 0; i < roll.frames.length; i++) ...[
                _NaturalAspectFrameCard(
                  frame: roll.frames[i],
                  onTap: () => _openLightbox(context, roll, i),
                  onToggleFavorite: () =>
                      notifier.toggleFavorite(roll.frames[i]),
                ),
                const SizedBox(height: 14),
              ],
            ],
          ],
        ),
      ),
    );
  }
}

class _NaturalAspectFrameCard extends StatelessWidget {
  const _NaturalAspectFrameCard({
    required this.frame,
    required this.onTap,
    required this.onToggleFavorite,
  });

  final ArchiveFrame frame;
  final VoidCallback onTap;
  final VoidCallback onToggleFavorite;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: AnalogColors.canvas,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(AnalogRadii.card),
        side: const BorderSide(color: AnalogColors.border),
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        key: Key('natural_frame_card_${frame.id}'),
        onTap: onTap,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Container(
              color: AnalogColors.surface,
              child: AspectRatio(
                key: Key('natural_frame_aspect_${frame.id}'),
                aspectRatio: frame.naturalAspectRatio,
                child: frame.previewThumbUrl.isNotEmpty
                    ? CachedNetworkImage(
                        imageUrl: frame.previewThumbUrl,
                        fit: BoxFit.contain,
                        placeholder: (_, _) =>
                            Container(color: AnalogColors.pill),
                        errorWidget: (_, _, _) => const Center(
                          child: Icon(
                            Icons.broken_image_outlined,
                            color: AnalogColors.inkMuted,
                          ),
                        ),
                      )
                    : const Center(
                        child: Icon(
                          Icons.photo_outlined,
                          color: AnalogColors.inkMuted,
                        ),
                      ),
              ),
            ),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
              child: Row(
                children: [
                  Text(
                    'Khung ${frame.frameLabel}',
                    style: Theme.of(context).textTheme.labelMedium?.copyWith(
                      color: AnalogColors.ink,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  if (frame.widthPx != null && frame.heightPx != null) ...[
                    const SizedBox(width: 8),
                    Text(
                      '${frame.widthPx}×${frame.heightPx}',
                      style: Theme.of(context).textTheme.labelSmall,
                    ),
                  ],
                  const Spacer(),
                  if (!frame.exifNotes.isEmpty)
                    const Padding(
                      padding: EdgeInsets.only(right: 6),
                      child: AnalogBadge(
                        label: 'Exif',
                        variant: AnalogBadgeVariant.neutral,
                        compact: true,
                      ),
                    ),
                  IconButton(
                    key: Key('frame_fav_btn_${frame.id}'),
                    visualDensity: VisualDensity.compact,
                    onPressed: onToggleFavorite,
                    icon: Icon(
                      frame.isFavorite
                          ? Icons.favorite_rounded
                          : Icons.favorite_border_rounded,
                      size: 20,
                      color: frame.isFavorite
                          ? AnalogColors.terracottaCta
                          : AnalogColors.inkMuted,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _DarkroomContactSheetView extends StatelessWidget {
  const _DarkroomContactSheetView({
    required this.frames,
    required this.onTapFrame,
  });

  final List<ArchiveFrame> frames;
  final ValueChanged<int> onTapFrame;

  @override
  Widget build(BuildContext context) {
    return Container(
      key: const Key('darkroom_contact_sheet_surface'),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: const Color(0xFF0E0E0E),
        borderRadius: BorderRadius.circular(AnalogRadii.card),
        border: Border.all(color: const Color(0xFF2B2B2B)),
      ),
      child: GridView.builder(
        shrinkWrap: true,
        physics: const NeverScrollableScrollPhysics(),
        itemCount: frames.length,
        gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
          crossAxisCount: 2,
          crossAxisSpacing: 10,
          mainAxisSpacing: 12,
          childAspectRatio: 1.28,
        ),
        itemBuilder: (context, idx) {
          final frame = frames[idx];
          return GestureDetector(
            key: Key('contact_sheet_frame_${frame.id}'),
            onTap: () => onTapFrame(idx),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  '${frame.frameLabel}  ANALOGHUB SAFETY FILM',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    color: Color(0xFFE09F3E),
                    fontSize: 9.5,
                    fontWeight: FontWeight.w700,
                    letterSpacing: 0.7,
                  ),
                ),
                const SizedBox(height: 4),
                Expanded(
                  child: Container(
                    width: double.infinity,
                    color: Colors.black,
                    padding: const EdgeInsets.all(2),
                    child: frame.previewThumbUrl.isNotEmpty
                        ? CachedNetworkImage(
                            imageUrl: frame.previewThumbUrl,
                            fit: BoxFit.contain,
                          )
                        : const Center(
                            child: Icon(
                              Icons.photo_outlined,
                              color: Colors.white38,
                            ),
                          ),
                  ),
                ),
              ],
            ),
          );
        },
      ),
    );
  }
}
