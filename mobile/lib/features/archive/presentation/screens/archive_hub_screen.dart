import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../../core/network/api_envelope.dart';
import '../../../../core/router/app_routes.dart';
import '../../../../core/theme/analog_colors.dart';
import '../../../../core/theme/analog_theme.dart';
import '../../../../core/utils/formatters.dart';
import '../../../../core/widgets/widgets.dart';
import '../../models/archive_models.dart';
import '../controllers/archive_controllers.dart';

/// Màn hình Tổng quan Kho ảnh số (`MOB-06`).
///
/// Đồng bộ Stitch `2f9e4d15dac2436aabdb289fa80e04d6`:
/// Chip lọc ngang theo Album, tìm cuộn phim theo tên/máy/ống kính/quy trình,
/// tạo/sửa/xóa Album và sao chép link chia sẻ Album `PUBLIC`.
class ArchiveHubScreen extends ConsumerStatefulWidget {
  const ArchiveHubScreen({super.key});

  @override
  ConsumerState<ArchiveHubScreen> createState() => _ArchiveHubScreenState();
}

class _ArchiveHubScreenState extends ConsumerState<ArchiveHubScreen> {
  final TextEditingController _searchCtrl = TextEditingController();

  @override
  void dispose() {
    _searchCtrl.dispose();
    super.dispose();
  }

  Future<void> _copyPublicAlbumLink(ArchiveAlbum album) async {
    final link = buildPublicAlbumShareUrl(album.id);
    await Clipboard.setData(ClipboardData(text: link));
    if (mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Đã sao chép liên kết chia sẻ "${album.title}".')),
      );
    }
  }

  Future<void> _openAlbumEditor({ArchiveAlbum? editing}) async {
    final titleCtrl = TextEditingController(text: editing?.title ?? '');
    final descCtrl = TextEditingController(text: editing?.description ?? '');
    String visibility = editing?.visibility ?? 'PRIVATE';
    bool saving = false;
    String? errorMsg;

    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (sheetCtx) {
        return StatefulBuilder(
          builder: (ctx, setSheetState) {
            final inset = MediaQuery.of(ctx).viewInsets.bottom;
            return Padding(
              padding: EdgeInsets.fromLTRB(20, 16, 20, inset + 24),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(
                    editing == null ? 'Tạo Album mới' : 'Chỉnh sửa Album',
                    style: AnalogTheme.editorialStyle(
                      fontSize: 20,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    key: const Key('archive_album_title_field'),
                    controller: titleCtrl,
                    decoration: const InputDecoration(
                      labelText: 'Tên Album',
                      hintText: 'Ví dụ: Sài Gòn nắng chiều 2026',
                    ),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: descCtrl,
                    maxLines: 2,
                    decoration: const InputDecoration(
                      labelText: 'Mô tả ngắn (tùy chọn)',
                    ),
                  ),
                  const SizedBox(height: 10),
                  SwitchListTile.adaptive(
                    contentPadding: EdgeInsets.zero,
                    activeThumbColor: AnalogColors.terracottaCta,
                    title: const Text('Cho phép chia sẻ công khai (PUBLIC)'),
                    subtitle: const Text(
                      'Bạn bè có thể xem bộ ảnh thông qua liên kết chia sẻ.',
                    ),
                    value: visibility == 'PUBLIC',
                    onChanged: (isPub) => setSheetState(
                      () => visibility = isPub ? 'PUBLIC' : 'PRIVATE',
                    ),
                  ),
                  if (errorMsg != null) ...[
                    const SizedBox(height: 6),
                    Text(
                      errorMsg!,
                      style: Theme.of(
                        ctx,
                      ).textTheme.bodySmall?.copyWith(color: AnalogColors.brick),
                    ),
                  ],
                  const SizedBox(height: 14),
                  AnalogButton(
                    key: const Key('archive_album_save_btn'),
                    label: editing == null ? 'Tạo Album' : 'Lưu thay đổi',
                    fullWidth: true,
                    size: AnalogButtonSize.lg,
                    isLoading: saving,
                    onPressed: saving
                        ? null
                        : () async {
                            if (titleCtrl.text.trim().length < 2) {
                              setSheetState(
                                () => errorMsg =
                                    'Tên Album cần tối thiểu 2 ký tự.',
                              );
                              return;
                            }
                            setSheetState(() {
                              saving = true;
                              errorMsg = null;
                            });
                            try {
                              final notifier = ref.read(
                                archiveHubControllerProvider.notifier,
                              );
                              if (editing == null) {
                                await notifier.createAlbum(
                                  title: titleCtrl.text,
                                  description: descCtrl.text,
                                  visibility: visibility,
                                );
                              } else {
                                await notifier.updateAlbum(
                                  albumId: editing.id,
                                  title: titleCtrl.text,
                                  description: descCtrl.text,
                                  visibility: visibility,
                                );
                              }
                              if (ctx.mounted) Navigator.of(ctx).pop();
                            } catch (error) {
                              setSheetState(() {
                                saving = false;
                                errorMsg = parseApiError(error);
                              });
                            }
                          },
                  ),
                  if (editing != null) ...[
                    const SizedBox(height: 8),
                    AnalogButton(
                      label: 'Xóa Album này',
                      variant: AnalogButtonVariant.ghost,
                      fullWidth: true,
                      onPressed: saving
                          ? null
                          : () async {
                              try {
                                await ref
                                    .read(archiveHubControllerProvider.notifier)
                                    .deleteAlbum(editing.id);
                                if (ctx.mounted) Navigator.of(ctx).pop();
                              } catch (error) {
                                setSheetState(
                                  () => errorMsg = parseApiError(error),
                                );
                              }
                            },
                    ),
                  ],
                ],
              ),
            );
          },
        );
      },
    );

    titleCtrl.dispose();
    descCtrl.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(archiveHubControllerProvider);
    final notifier = ref.read(archiveHubControllerProvider.notifier);
    final filteredRolls = state.filteredRolls;
    final activeAlbum = state.selectedAlbum;

    return Scaffold(
      backgroundColor: AnalogColors.canvas,
      body: SafeArea(
        bottom: false,
        child: RefreshIndicator(
          color: AnalogColors.terracottaCta,
          onRefresh: notifier.load,
          child: CustomScrollView(
            physics: const AlwaysScrollableScrollPhysics(),
            slivers: [
              // Top Header
              SliverToBoxAdapter(
                child: Container(
                  padding: const EdgeInsets.fromLTRB(16, 12, 12, 10),
                  decoration: const BoxDecoration(
                    color: AnalogColors.canvas,
                    border: Border(
                      bottom: BorderSide(color: AnalogColors.border),
                    ),
                  ),
                  child: Row(
                    children: [
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              'Kho ảnh số',
                              style: AnalogTheme.editorialStyle(
                                fontSize: 22,
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                            Text(
                              '${state.rolls.length} cuộn phim · Giữ nguyên tỉ lệ khung gốc',
                              style: Theme.of(context).textTheme.bodySmall,
                            ),
                          ],
                        ),
                      ),
                      AnalogButton(
                        key: const Key('archive_create_album_btn'),
                        label: '+ Album',
                        size: AnalogButtonSize.sm,
                        variant: AnalogButtonVariant.outline,
                        onPressed: () => _openAlbumEditor(),
                      ),
                    ],
                  ),
                ),
              ),

              // Search input
              SliverToBoxAdapter(
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(16, 14, 16, 0),
                  child: TextField(
                    key: const Key('archive_search_field'),
                    controller: _searchCtrl,
                    onChanged: notifier.setSearchQuery,
                    decoration: InputDecoration(
                      hintText: 'Tìm theo tên cuộn, máy ảnh, ống kính, C-41...',
                      prefixIcon: const Icon(Icons.search_rounded, size: 20),
                      suffixIcon: state.searchQuery.isNotEmpty
                          ? IconButton(
                              onPressed: () {
                                _searchCtrl.clear();
                                notifier.setSearchQuery('');
                              },
                              icon: const Icon(Icons.close_rounded, size: 18),
                            )
                          : null,
                    ),
                  ),
                ),
              ),

              // Horizontal Album Filter Chips
              SliverToBoxAdapter(
                child: Padding(
                  padding: const EdgeInsets.only(top: 12),
                  child: SizedBox(
                    height: 38,
                    child: ListView(
                      scrollDirection: Axis.horizontal,
                      padding: const EdgeInsets.symmetric(horizontal: 16),
                      children: [
                        ChoiceChip(
                          key: const Key('album_chip_all'),
                          label: const Text('Tất cả cuộn phim'),
                          selected: state.selectedAlbumId == null,
                          onSelected: (_) => notifier.selectAlbum(null),
                        ),
                        const SizedBox(width: 8),
                        for (final album in state.albums) ...[
                          ChoiceChip(
                            key: Key('album_chip_${album.id}'),
                            avatar: album.isPublic
                                ? const Icon(
                                    Icons.public_rounded,
                                    size: 14,
                                    color: AnalogColors.sage,
                                  )
                                : null,
                            label: Text(album.title),
                            selected: state.selectedAlbumId == album.id,
                            onSelected: (_) => notifier.selectAlbum(album.id),
                          ),
                          const SizedBox(width: 8),
                        ],
                      ],
                    ),
                  ),
                ),
              ),

              // Active Album Action Banner (Edit + Copy Public Share Link)
              if (activeAlbum != null)
                SliverToBoxAdapter(
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(16, 12, 16, 0),
                    child: Container(
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: AnalogColors.surface,
                        borderRadius: BorderRadius.circular(AnalogRadii.card),
                        border: Border.all(color: AnalogColors.border),
                      ),
                      child: Row(
                        children: [
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Row(
                                  children: [
                                    Flexible(
                                      child: Text(
                                        activeAlbum.title,
                                        style: Theme.of(
                                          context,
                                        ).textTheme.titleSmall,
                                        overflow: TextOverflow.ellipsis,
                                      ),
                                    ),
                                    const SizedBox(width: 6),
                                    AnalogBadge(
                                      label: activeAlbum.isPublic
                                          ? 'Công khai'
                                          : 'Riêng tư',
                                      variant: activeAlbum.isPublic
                                          ? AnalogBadgeVariant.sage
                                          : AnalogBadgeVariant.neutral,
                                      compact: true,
                                    ),
                                  ],
                                ),
                                if (activeAlbum.description != null) ...[
                                  const SizedBox(height: 2),
                                  Text(
                                    activeAlbum.description!,
                                    style: Theme.of(
                                      context,
                                    ).textTheme.bodySmall,
                                  ),
                                ],
                              ],
                            ),
                          ),
                          if (activeAlbum.isPublic)
                            IconButton(
                              key: const Key('archive_copy_album_link_btn'),
                              tooltip: 'Sao chép link chia sẻ Album',
                              onPressed: () =>
                                  _copyPublicAlbumLink(activeAlbum),
                              icon: const Icon(
                                Icons.link_rounded,
                                color: AnalogColors.terracottaCta,
                              ),
                            ),
                          IconButton(
                            key: const Key('archive_edit_album_btn'),
                            tooltip: 'Chỉnh sửa Album',
                            onPressed: () =>
                                _openAlbumEditor(editing: activeAlbum),
                            icon: const Icon(Icons.edit_outlined, size: 19),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),

              // Rolls list
              if (state.isLoading)
                const SliverFillRemaining(
                  hasScrollBody: false,
                  child: Center(
                    child: CircularProgressIndicator(
                      color: AnalogColors.terracottaCta,
                    ),
                  ),
                )
              else if (state.errorMessage != null && state.rolls.isEmpty)
                SliverFillRemaining(
                  hasScrollBody: false,
                  child: Padding(
                    padding: const EdgeInsets.all(20),
                    child: ErrorRetryView(
                      message: state.errorMessage!,
                      onRetry: notifier.load,
                    ),
                  ),
                )
              else if (filteredRolls.isEmpty)
                SliverFillRemaining(
                  hasScrollBody: false,
                  child: Padding(
                    padding: const EdgeInsets.all(20),
                    child: EmptyStateView(
                      icon: Icons.photo_library_outlined,
                      title: 'Chưa có cuộn phim nào',
                      description:
                          'Khi Phòng Lab hoàn tất quét ảnh, toàn bộ cuộn phim của bạn sẽ tự động xuất hiện tại đây.',
                      actionLabel: state.selectedAlbumId != null
                          ? 'Xem tất cả cuộn'
                          : null,
                      onAction: state.selectedAlbumId != null
                          ? () => notifier.selectAlbum(null)
                          : null,
                    ),
                  ),
                )
              else
                SliverPadding(
                  padding: const EdgeInsets.fromLTRB(16, 16, 16, 28),
                  sliver: SliverList.separated(
                    itemCount: filteredRolls.length,
                    separatorBuilder: (_, _) => const SizedBox(height: 14),
                    itemBuilder: (context, idx) {
                      final roll = filteredRolls[idx];
                      return _ArchiveRollCard(
                        roll: roll,
                        onTap: () => context.push(
                          AppRoutes.archiveRollDetailPath(roll.id),
                        ),
                      );
                    },
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}

class _ArchiveRollCard extends StatelessWidget {
  const _ArchiveRollCard({required this.roll, required this.onTap});

  final ArchiveRoll roll;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final firstFrame = roll.frames.isNotEmpty ? roll.frames.first : null;
    final coverRatio = firstFrame?.naturalAspectRatio ?? 1.5;

    return Material(
      color: AnalogColors.canvas,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(AnalogRadii.card),
        side: const BorderSide(color: AnalogColors.border),
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        key: Key('archive_roll_card_${roll.id}'),
        onTap: onTap,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // Cover image preserving natural aspect ratio (no aggressive vertical crop)
            Container(
              color: AnalogColors.surface,
              child: AspectRatio(
                aspectRatio: coverRatio.clamp(1.0, 1.8),
                child: roll.coverThumbUrl != null &&
                        roll.coverThumbUrl!.isNotEmpty
                    ? CachedNetworkImage(
                        imageUrl: roll.coverThumbUrl!,
                        fit: BoxFit.contain,
                        placeholder: (_, _) =>
                            Container(color: AnalogColors.pill),
                        errorWidget: (_, _, _) => const Center(
                          child: Icon(
                            Icons.photo_outlined,
                            size: 32,
                            color: AnalogColors.inkMuted,
                          ),
                        ),
                      )
                    : const Center(
                        child: Icon(
                          Icons.camera_roll_outlined,
                          size: 34,
                          color: AnalogColors.inkMuted,
                        ),
                      ),
              ),
            ),
            Padding(
              padding: const EdgeInsets.all(14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      if (roll.processType != null)
                        AnalogBadge(
                          label: formatProcessLabel(roll.processType),
                          variant: AnalogBadgeVariant.terracotta,
                          compact: true,
                        ),
                      const SizedBox(width: 6),
                      AnalogBadge(
                        label: '${roll.frameCount} khung hình',
                        variant: AnalogBadgeVariant.neutral,
                        compact: true,
                      ),
                      const Spacer(),
                      if (roll.rawExpiresAt != null)
                        Text(
                          formatDaysRemainingVi(roll.rawExpiresAt),
                          style: Theme.of(context).textTheme.labelSmall
                              ?.copyWith(color: AnalogColors.amber),
                        ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  Text(
                    roll.rollTitle,
                    style: AnalogTheme.editorialStyle(
                      fontSize: 18,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    [
                      if (roll.cameraModel != null) roll.cameraModel!,
                      if (roll.lensModel != null) roll.lensModel!,
                      if (roll.scanScannerModel != null)
                        formatScannerLabel(roll.scanScannerModel),
                    ].join(' · '),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: Theme.of(context).textTheme.bodySmall,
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
