import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:latlong2/latlong.dart';
import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../../core/network/api_envelope.dart';
import '../../../../core/router/app_routes.dart';
import '../../../../core/storage/auth_session.dart';
import '../../../../core/theme/analog_colors.dart';
import '../../../../core/theme/analog_theme.dart';
import '../../../../core/utils/formatters.dart';
import '../../../../core/widgets/widgets.dart';
import '../../../booking/presentation/controllers/booking_controllers.dart';
import '../../../orders_wallet/presentation/controllers/orders_wallet_controllers.dart';
import '../../data/filmlab_repository.dart';
import '../../models/filmlab_models.dart';

/// Màn hình Chi tiết Phòng Lab, Bảng giá & Đánh giá (`MOB-04`).
///
/// Thiết kế đồng bộ Stitch `ba85610ecb0941499f0914a45ad65521`:
/// Gallery ảnh không gian, dải so sánh mẫu scan Noritsu HS-1800 vs Fuji Frontier,
/// mini-map Chỉ đường, dải bảo chứng hoàn 100% phí scan phim trắng, bảng giá theo tab
/// (C-41 / ECN-2 / B&W / In ảnh) chọn vào giỏ cuộn phim (có cảnh báo khi đổi Lab),
/// nút Nhắn tin Lab, và khu vực Đánh giá khách hàng + modal viết đánh giá.
class LabDetailScreen extends ConsumerStatefulWidget {
  const LabDetailScreen({super.key, required this.slugOrId});

  final String slugOrId;

  @override
  ConsumerState<LabDetailScreen> createState() => _LabDetailScreenState();
}

class _LabDetailScreenState extends ConsumerState<LabDetailScreen> {
  final PageController _galleryCtrl = PageController();
  int _galleryIndex = 0;
  int _sampleScanIndex = 0; // 0: Noritsu HS-1800, 1: Fuji Frontier SP-3000
  String _selectedPriceTab = 'C41';
  bool _onlyReviewWithPhotos = false;
  int? _ratingFilter;
  LabReviewListData? _reviews;
  bool _loadingReviews = false;
  String? _loadedReviewsLabId;

  static const List<(String, String)> _priceTabs = [
    ('C41', 'C-41'),
    ('ECN2', 'ECN-2'),
    ('BW', 'Đen trắng'),
    ('PRINTING', 'In ảnh'),
  ];

  static const List<(String, String, String)> _sampleScanComparisons = [
    (
      'Noritsu HS-1800',
      'Chi tiết sắc nét, độ tương phản cân bằng và giữ vùng tối sâu rất tốt cho Kodak Portra / Gold.',
      'https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=900&q=80',
    ),
    (
      'Fuji Frontier SP-3000',
      'Tông da hồng hào, sắc xanh lá dịu cổ điển và hạt phim mềm mịn giàu chất điện ảnh.',
      'https://images.unsplash.com/photo-1492691527719-9d1e07e534b4?auto=format&fit=crop&w=900&q=80',
    ),
  ];

  @override
  void dispose() {
    _galleryCtrl.dispose();
    super.dispose();
  }

  Future<void> _loadReviews(String labId) async {
    setState(() {
      _loadingReviews = true;
      _loadedReviewsLabId = labId;
    });
    try {
      final res = await ref
          .read(filmLabRepositoryProvider)
          .getLabReviews(
            labId,
            rating: _ratingFilter,
            hasPhotos: _onlyReviewWithPhotos ? true : null,
          );
      if (mounted) {
        setState(() {
          _reviews = res;
          _loadingReviews = false;
        });
      }
    } catch (_) {
      if (mounted) setState(() => _loadingReviews = false);
    }
  }

  Future<void> _openDirections(LabEntity lab) async {
    final lat = lab.latitude ?? 10.7769;
    final lon = lab.longitude ?? 106.7009;
    final uri = Uri.parse(
      'https://www.google.com/maps/search/?api=1&query=$lat,$lon',
    );
    if (await canLaunchUrl(uri)) {
      await launchUrl(uri, mode: LaunchMode.externalApplication);
    } else if (mounted) {
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text('Địa chỉ: ${lab.fullAddress}')));
    }
  }

  Future<void> _handleAddPackage(LabEntity lab, ServicePackageItem pkg) async {
    final cart = ref.read(bookingWizardControllerProvider);
    final notifier = ref.read(bookingWizardControllerProvider.notifier);

    if (cart.hasConflictWithLab(lab.id)) {
      final confirm = await showDialog<bool>(
        context: context,
        builder: (dialogCtx) => AlertDialog(
          title: const Text('Đổi Phòng Lab trong giỏ cuộn phim?'),
          content: Text(
            'Giỏ hiện tại đang có ${cart.totalRolls} cuộn phim tại ${cart.lab?.name ?? 'Phòng Lab khác'}. '
            'Nếu thêm gói của ${lab.name}, các gói cũ sẽ được thay thế.',
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.of(dialogCtx).pop(false),
              child: const Text('Giữ giỏ cũ'),
            ),
            ElevatedButton(
              onPressed: () => Navigator.of(dialogCtx).pop(true),
              child: const Text('Đổi sang Lab này'),
            ),
          ],
        ),
      );
      if (confirm != true || !mounted) return;
      notifier.addPackage(lab, pkg, replaceExistingLab: true);
    } else {
      notifier.addPackage(lab, pkg);
    }

    if (mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text('Đã thêm "${pkg.name}" vào giỏ cuộn phim.'),
          duration: const Duration(seconds: 2),
        ),
      );
    }
  }

  Future<void> _handleChatWithLab(LabEntity lab) async {
    final session = ref.read(authSessionProvider);
    if (!session.isAuthenticated) {
      final from = Uri.encodeQueryComponent(AppRoutes.labDetailPath(lab.slug));
      context.push('${AppRoutes.login}?from=$from');
      return;
    }
    try {
      final convId = await ref
          .read(filmLabRepositoryProvider)
          .openLabConversation(
            labId: lab.id,
            ownerUserId: lab.ownerUserId.isNotEmpty ? lab.ownerUserId : lab.id,
            labName: lab.name,
            initialMessage:
                'Chào ${lab.name}, mình muốn hỏi thêm về dịch vụ tráng và quét phim.',
          );
      if (!mounted) return;
      if (convId != null && convId.isNotEmpty) {
        context.push(
          AppRoutes.chatRoomPath(
            convId,
            counterpartyName: lab.name,
            counterpartyRole: 'Phòng Lab',
            contextTitle: lab.name,
            contextType: 'LAB_ORDER',
            contextReferenceId: lab.id,
          ),
        );
      } else {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Đã khởi tạo cuộc trò chuyện với Phòng Lab.'),
          ),
        );
      }
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(parseApiError(error))));
      }
    }
  }

  Future<void> _openWriteReviewModal(LabEntity lab) async {
    final session = ref.read(authSessionProvider);
    if (!session.isAuthenticated) {
      final from = Uri.encodeQueryComponent(AppRoutes.labDetailPath(lab.slug));
      context.push('${AppRoutes.login}?from=$from');
      return;
    }

    final commentCtrl = TextEditingController();
    int chosenRating = 5;
    bool submitting = false;
    String? formError;

    final submitted = await showModalBottomSheet<LabReviewItem>(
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
                    'Đánh giá ${lab.name}',
                    style: AnalogTheme.editorialStyle(
                      fontSize: 20,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    'Chia sẻ trải nghiệm màu scan, tốc độ trả ảnh và cách đóng gói phim âm bản.',
                    style: Theme.of(ctx).textTheme.bodySmall,
                  ),
                  const SizedBox(height: 14),
                  Center(
                    child: InteractiveStarRating(
                      rating: chosenRating.toDouble(),
                      starSize: 34,
                      onChanged: (star) =>
                          setSheetState(() => chosenRating = star),
                    ),
                  ),
                  const SizedBox(height: 14),
                  TextField(
                    key: const Key('lab_review_comment_field'),
                    controller: commentCtrl,
                    maxLines: 4,
                    decoration: const InputDecoration(
                      labelText: 'Nhận xét của bạn',
                      hintText:
                          'Màu da, độ nét ảnh scan, tốc độ trả ảnh tại phòng Lab...',
                    ),
                  ),
                  if (formError != null) ...[
                    const SizedBox(height: 8),
                    Text(
                      formError!,
                      style: Theme.of(
                        ctx,
                      ).textTheme.bodySmall?.copyWith(color: AnalogColors.brick),
                    ),
                  ],
                  const SizedBox(height: 16),
                  AnalogButton(
                    key: const Key('lab_review_submit_btn'),
                    label: 'Gửi đánh giá',
                    fullWidth: true,
                    size: AnalogButtonSize.lg,
                    isLoading: submitting,
                    onPressed: submitting
                        ? null
                        : () async {
                            if (commentCtrl.text.trim().length < 6) {
                              setSheetState(
                                () => formError =
                                    'Vui lòng nhập nhận xét tối thiểu 6 ký tự.',
                              );
                              return;
                            }
                            setSheetState(() {
                              submitting = true;
                              formError = null;
                            });
                            try {
                              final created = await ref
                                  .read(filmLabRepositoryProvider)
                                  .postLabReview(
                                    labId: lab.id,
                                    rating: chosenRating,
                                    comment: commentCtrl.text,
                                  );
                              if (ctx.mounted) Navigator.of(ctx).pop(created);
                            } catch (error) {
                              setSheetState(() {
                                submitting = false;
                                formError = parseApiError(error);
                              });
                            }
                          },
                  ),
                ],
              ),
            );
          },
        );
      },
    );

    commentCtrl.dispose();
    if (submitted != null && mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Cảm ơn bạn đã gửi đánh giá Phòng Lab!')),
      );
      await _loadReviews(lab.id);
    }
  }

  List<ServicePackageItem> _packagesForTab(
    List<ServicePackageItem> allPackages,
    String tab,
  ) {
    if (tab == 'PRINTING') {
      return allPackages.where((p) => p.isPrintingPackage).toList();
    }
    return allPackages
        .where(
          (p) =>
              !p.isPrintingPackage &&
              p.processType.toUpperCase().replaceAll('_', '') == tab,
        )
        .toList();
  }

  @override
  Widget build(BuildContext context) {
    final detailAsync = ref.watch(labDetailProvider(widget.slugOrId));
    final cart = ref.watch(bookingWizardControllerProvider);
    final tileProvider = ref.watch(mapTileProviderProvider);

    return detailAsync.when(
      loading: () => const Scaffold(
        body: Center(
          child: CircularProgressIndicator(color: AnalogColors.terracottaCta),
        ),
      ),
      error: (error, _) => Scaffold(
        appBar: AppBar(title: const Text('Chi tiết Phòng Lab')),
        body: Padding(
          padding: const EdgeInsets.all(20),
          child: ErrorRetryView(
            message: parseApiError(error),
            onRetry: () => ref.invalidate(labDetailProvider(widget.slugOrId)),
          ),
        ),
      ),
      data: (detail) {
        final lab = detail.lab;
        if (_loadedReviewsLabId != lab.id && !_loadingReviews) {
          Future.microtask(() {
            if (mounted) _loadReviews(lab.id);
          });
        }

        final gallery = lab.galleryImageUrls.isNotEmpty
            ? lab.galleryImageUrls
            : const [
                'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=900&q=80',
              ];

        final tabPackages = _packagesForTab(detail.packages, _selectedPriceTab);
        final isSameLabInCart = cart.lab?.id == lab.id && cart.items.isNotEmpty;

        return Scaffold(
          backgroundColor: AnalogColors.canvas,
          appBar: AppBar(
            title: Text(
              lab.name,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
            ),
            actions: [
              IconButton(
                key: const Key('lab_detail_chat_btn'),
                tooltip: 'Nhắn tin Phòng Lab',
                onPressed: () => _handleChatWithLab(lab),
                icon: const Icon(Icons.chat_bubble_outline_rounded),
              ),
            ],
          ),
          body: ListView(
            padding: EdgeInsets.only(bottom: isSameLabInCart ? 104 : 32),
            children: [
              // 1. Gallery ảnh không gian Lab
              SizedBox(
                height: 224,
                child: Stack(
                  children: [
                    PageView.builder(
                      controller: _galleryCtrl,
                      itemCount: gallery.length,
                      onPageChanged: (idx) =>
                          setState(() => _galleryIndex = idx),
                      itemBuilder: (_, idx) => CachedNetworkImage(
                        imageUrl: gallery[idx],
                        fit: BoxFit.cover,
                        placeholder: (_, _) =>
                            Container(color: AnalogColors.surface),
                        errorWidget: (_, _, _) => Container(
                          color: AnalogColors.surface,
                          alignment: Alignment.center,
                          child: const Icon(
                            Icons.photo_camera_outlined,
                            size: 36,
                            color: AnalogColors.inkMuted,
                          ),
                        ),
                      ),
                    ),
                    Positioned(
                      right: 12,
                      bottom: 12,
                      child: Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 10,
                          vertical: 4,
                        ),
                        decoration: BoxDecoration(
                          color: AnalogColors.ink.withValues(alpha: 0.72),
                          borderRadius: BorderRadius.circular(AnalogRadii.pill),
                        ),
                        child: Text(
                          '${_galleryIndex + 1}/${gallery.length}',
                          style: const TextStyle(
                            color: Colors.white,
                            fontSize: 11,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
              ),

              Padding(
                padding: const EdgeInsets.fromLTRB(16, 16, 16, 0),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    // 2. Tên Lab, sao, trạng thái nhận phim
                    Row(
                      children: [
                        AnalogBadge(
                          label: detail.isAcceptingAnyOrder
                              ? 'Đang nhận phim'
                              : 'Tạm đầy lịch hôm nay',
                          variant: detail.isAcceptingAnyOrder
                              ? AnalogBadgeVariant.sage
                              : AnalogBadgeVariant.amber,
                          compact: true,
                        ),
                        const SizedBox(width: 8),
                        if (lab.operatingHoursLabel != null)
                          Text(
                            lab.operatingHoursLabel!,
                            style: Theme.of(context).textTheme.bodySmall,
                          ),
                      ],
                    ),
                    const SizedBox(height: 10),
                    Text(
                      lab.name,
                      style: AnalogTheme.editorialStyle(
                        fontSize: 24,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    const SizedBox(height: 6),
                    InteractiveStarRating(
                      rating: lab.avgRating,
                      starSize: 18,
                      showNumericValue: true,
                      reviewCount: lab.reviewCount,
                    ),
                    if (lab.bio != null) ...[
                      const SizedBox(height: 10),
                      Text(
                        lab.bio!,
                        style: Theme.of(context).textTheme.bodyMedium,
                      ),
                    ],
                    const SizedBox(height: 14),

                    // 3. Dải cam kết hoàn 100% phí scan phim trắng (khớp Stitch)
                    Container(
                      key: const Key('blank_roll_refund_guarantee_banner'),
                      padding: const EdgeInsets.all(14),
                      decoration: BoxDecoration(
                        color: AnalogColors.sageBg,
                        borderRadius: BorderRadius.circular(AnalogRadii.card),
                        border: Border.all(
                          color: AnalogColors.sage.withValues(alpha: 0.25),
                        ),
                      ),
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Icon(
                            Icons.verified_user_outlined,
                            color: AnalogColors.sage,
                            size: 20,
                          ),
                          const SizedBox(width: 10),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  'Cam kết hoàn 100% phí scan cuộn phim trắng',
                                  style: Theme.of(context).textTheme.titleSmall
                                      ?.copyWith(color: AnalogColors.sage),
                                ),
                                const SizedBox(height: 2),
                                Text(
                                  'Nếu cuộn phim tuột trục hoặc không lên ảnh sau khi tráng, AnalogHub tự động hoàn toàn bộ phí quét về Ví của bạn.',
                                  style: Theme.of(context).textTheme.bodySmall
                                      ?.copyWith(color: AnalogColors.ink),
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 18),

                    // 4. Dải so sánh ảnh mẫu scan (Noritsu HS-1800 vs Fuji Frontier)
                    Text(
                      'So sánh chất màu máy quét tại Lab',
                      style: AnalogTheme.editorialStyle(
                        fontSize: 18,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    const SizedBox(height: 10),
                    Row(
                      children: [
                        for (
                          int i = 0;
                          i < _sampleScanComparisons.length;
                          i++
                        ) ...[
                          if (i > 0) const SizedBox(width: 8),
                          Expanded(
                            child: ChoiceChip(
                              key: Key('sample_scanner_tab_$i'),
                              label: Text(
                                _sampleScanComparisons[i].$1,
                                overflow: TextOverflow.ellipsis,
                              ),
                              selected: _sampleScanIndex == i,
                              onSelected: (_) =>
                                  setState(() => _sampleScanIndex = i),
                            ),
                          ),
                        ],
                      ],
                    ),
                    const SizedBox(height: 10),
                    Container(
                      clipBehavior: Clip.antiAlias,
                      decoration: BoxDecoration(
                        color: AnalogColors.surface,
                        borderRadius: BorderRadius.circular(AnalogRadii.card),
                        border: Border.all(color: AnalogColors.border),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          AspectRatio(
                            aspectRatio: 3 / 2,
                            child: CachedNetworkImage(
                              imageUrl:
                                  _sampleScanComparisons[_sampleScanIndex].$3,
                              fit: BoxFit.cover,
                              placeholder: (_, _) =>
                                  Container(color: AnalogColors.pill),
                              errorWidget: (_, _, _) => Container(
                                color: AnalogColors.pill,
                                alignment: Alignment.center,
                                child: const Icon(
                                  Icons.image_outlined,
                                  color: AnalogColors.inkMuted,
                                ),
                              ),
                            ),
                          ),
                          Padding(
                            padding: const EdgeInsets.all(12),
                            child: Text(
                              _sampleScanComparisons[_sampleScanIndex].$2,
                              style: Theme.of(context).textTheme.bodySmall
                                  ?.copyWith(color: AnalogColors.ink),
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 20),

                    // 5. Bảng giá theo tab (C-41 / ECN-2 / B&W / In ảnh)
                    Text(
                      'Bảng giá tráng, quét & in ảnh',
                      style: AnalogTheme.editorialStyle(
                        fontSize: 19,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    const SizedBox(height: 10),
                    SingleChildScrollView(
                      scrollDirection: Axis.horizontal,
                      child: Row(
                        children: [
                          for (final (code, label) in _priceTabs) ...[
                            Padding(
                              padding: const EdgeInsets.only(right: 8),
                              child: ChoiceChip(
                                key: Key('price_tab_$code'),
                                label: Text(label),
                                selected: _selectedPriceTab == code,
                                onSelected: (_) =>
                                    setState(() => _selectedPriceTab = code),
                              ),
                            ),
                          ],
                        ],
                      ),
                    ),
                    const SizedBox(height: 12),
                    if (tabPackages.isEmpty)
                      Container(
                        padding: const EdgeInsets.all(16),
                        decoration: BoxDecoration(
                          color: AnalogColors.surface,
                          borderRadius: BorderRadius.circular(AnalogRadii.card),
                          border: Border.all(color: AnalogColors.border),
                        ),
                        child: Text(
                          'Phòng Lab hiện chưa mở gói dịch vụ cho mục này.',
                          style: Theme.of(context).textTheme.bodyMedium,
                        ),
                      )
                    else
                      for (final pkg in tabPackages) ...[
                        _ServicePackageCard(
                          pkg: pkg,
                          quantityInCart: isSameLabInCart
                              ? cart.items
                                    .where((i) => i.servicePackage.id == pkg.id)
                                    .fold<int>(0, (s, i) => s + i.rollQuantity)
                              : 0,
                          onAdd: () => _handleAddPackage(lab, pkg),
                        ),
                        const SizedBox(height: 10),
                      ],
                    const SizedBox(height: 12),

                    // 6. Mini-map & Chỉ đường + Nhắn tin Lab
                    Text(
                      'Vị trí phòng Lab',
                      style: AnalogTheme.editorialStyle(
                        fontSize: 18,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    const SizedBox(height: 8),
                    Container(
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: AnalogColors.surface,
                        borderRadius: BorderRadius.circular(AnalogRadii.card),
                        border: Border.all(color: AnalogColors.border),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          ClipRRect(
                            borderRadius: BorderRadius.circular(
                              AnalogRadii.control,
                            ),
                            child: SizedBox(
                              height: 136,
                              child: FlutterMap(
                                options: MapOptions(
                                  initialCenter: LatLng(
                                    lab.latitude ?? 10.7769,
                                    lab.longitude ?? 106.7009,
                                  ),
                                  initialZoom: 14.5,
                                  interactionOptions: const InteractionOptions(
                                    flags: InteractiveFlag.none,
                                  ),
                                ),
                                children: [
                                  TileLayer(
                                    urlTemplate:
                                        'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                                    userAgentPackageName:
                                        'com.analoghub.mobile',
                                    tileProvider: tileProvider,
                                  ),
                                  MarkerLayer(
                                    markers: [
                                      Marker(
                                        point: LatLng(
                                          lab.latitude ?? 10.7769,
                                          lab.longitude ?? 106.7009,
                                        ),
                                        width: 34,
                                        height: 34,
                                        child: Container(
                                          decoration: BoxDecoration(
                                            color: AnalogColors.terracottaCta,
                                            shape: BoxShape.circle,
                                            border: Border.all(
                                              color: Colors.white,
                                              width: 2,
                                            ),
                                          ),
                                          child: const Icon(
                                            Icons.storefront_rounded,
                                            size: 16,
                                            color: Colors.white,
                                          ),
                                        ),
                                      ),
                                    ],
                                  ),
                                ],
                              ),
                            ),
                          ),
                          const SizedBox(height: 10),
                          Text(
                            lab.fullAddress,
                            style: Theme.of(context).textTheme.bodyMedium
                                ?.copyWith(color: AnalogColors.ink),
                          ),
                          const SizedBox(height: 10),
                          Row(
                            children: [
                              Expanded(
                                child: AnalogButton(
                                  key: const Key('lab_detail_directions_btn'),
                                  label: 'Chỉ đường',
                                  variant: AnalogButtonVariant.outline,
                                  size: AnalogButtonSize.sm,
                                  leadingIcon: Icons.directions_outlined,
                                  onPressed: () => _openDirections(lab),
                                ),
                              ),
                              const SizedBox(width: 10),
                              Expanded(
                                child: AnalogButton(
                                  label: 'Nhắn tin Lab',
                                  variant: AnalogButtonVariant.secondary,
                                  size: AnalogButtonSize.sm,
                                  leadingIcon: Icons.chat_bubble_outline_rounded,
                                  onPressed: () => _handleChatWithLab(lab),
                                ),
                              ),
                            ],
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 22),

                    // 7. Đánh giá từ khách hàng (biểu đồ sao + lọc có ảnh + viết đánh giá)
                    Row(
                      children: [
                        Expanded(
                          child: Text(
                            'Đánh giá từ khách hàng',
                            style: AnalogTheme.editorialStyle(
                              fontSize: 19,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                        ),
                        TextButton.icon(
                          key: const Key('lab_open_write_review_btn'),
                          onPressed: () => _openWriteReviewModal(lab),
                          icon: const Icon(Icons.rate_review_outlined, size: 17),
                          label: const Text('Viết đánh giá'),
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    if (_reviews != null)
                      _ReviewDistributionCard(reviews: _reviews!),
                    const SizedBox(height: 10),
                    SingleChildScrollView(
                      scrollDirection: Axis.horizontal,
                      child: Row(
                        children: [
                          FilterChip(
                            label: const Text('Có ảnh mẫu'),
                            selected: _onlyReviewWithPhotos,
                            onSelected: (val) {
                              setState(() => _onlyReviewWithPhotos = val);
                              _loadReviews(lab.id);
                            },
                          ),
                          const SizedBox(width: 8),
                          for (final star in [5, 4, 3]) ...[
                            FilterChip(
                              label: Text('$star sao'),
                              selected: _ratingFilter == star,
                              onSelected: (val) {
                                setState(
                                  () => _ratingFilter = val ? star : null,
                                );
                                _loadReviews(lab.id);
                              },
                            ),
                            const SizedBox(width: 8),
                          ],
                        ],
                      ),
                    ),
                    const SizedBox(height: 12),
                    if (_loadingReviews)
                      const Padding(
                        padding: EdgeInsets.symmetric(vertical: 20),
                        child: Center(
                          child: CircularProgressIndicator(
                            strokeWidth: 2,
                            color: AnalogColors.terracottaCta,
                          ),
                        ),
                      )
                    else if (_reviews == null || _reviews!.items.isEmpty)
                      Text(
                        'Chưa có đánh giá nào khớp bộ lọc hiện tại.',
                        style: Theme.of(context).textTheme.bodyMedium,
                      )
                    else
                      for (final rev in _reviews!.items) ...[
                        _LabReviewCard(review: rev),
                        const SizedBox(height: 10),
                      ],
                  ],
                ),
              ),
            ],
          ),
          bottomSheet: isSameLabInCart
              ? SafeArea(
                  top: false,
                  child: Container(
                    key: const Key('lab_detail_cart_bar'),
                    padding: const EdgeInsets.fromLTRB(16, 12, 16, 14),
                    decoration: const BoxDecoration(
                      color: AnalogColors.canvas,
                      border: Border(
                        top: BorderSide(color: AnalogColors.border),
                      ),
                      boxShadow: AnalogColors.navShadow,
                    ),
                    child: Row(
                      children: [
                        Expanded(
                          child: Column(
                            mainAxisSize: MainAxisSize.min,
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                '${cart.totalRolls} cuộn phim đã chọn',
                                style: Theme.of(context).textTheme.bodySmall,
                              ),
                              Text(
                                formatVnd(cart.totalAmountVnd),
                                style: Theme.of(context).textTheme.titleLarge
                                    ?.copyWith(
                                      color: AnalogColors.terracottaCta,
                                      fontWeight: FontWeight.w700,
                                    ),
                              ),
                            ],
                          ),
                        ),
                        AnalogButton(
                          key: const Key('lab_detail_proceed_booking_btn'),
                          label: 'Đặt lịch ngay',
                          trailingIcon: Icons.arrow_forward_rounded,
                          onPressed: () =>
                              context.push(AppRoutes.bookingWizardPath(lab.slug)),
                        ),
                      ],
                    ),
                  ),
                )
              : null,
        );
      },
    );
  }
}

class _ServicePackageCard extends StatelessWidget {
  const _ServicePackageCard({
    required this.pkg,
    required this.quantityInCart,
    required this.onAdd,
  });

  final ServicePackageItem pkg;
  final int quantityInCart;
  final VoidCallback onAdd;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: quantityInCart > 0
            ? AnalogColors.terracottaSubtle
            : AnalogColors.canvas,
        borderRadius: BorderRadius.circular(AnalogRadii.card),
        border: Border.all(
          color: quantityInCart > 0
              ? AnalogColors.terracottaCta
              : AnalogColors.border,
        ),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(pkg.name, style: Theme.of(context).textTheme.titleSmall),
                const SizedBox(height: 4),
                Text(
                  '${formatFilmFormatLabel(pkg.filmFormat)} · ${formatScanResolutionLabel(pkg.scanResolution)} · ~${pkg.estimatedHours}h',
                  style: Theme.of(context).textTheme.bodySmall,
                ),
                const SizedBox(height: 8),
                Text(
                  formatVnd(pkg.unitPriceVnd),
                  style: Theme.of(context).textTheme.titleMedium?.copyWith(
                    color: AnalogColors.terracottaCta,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(width: 10),
          AnalogButton(
            key: Key('add_pkg_btn_${pkg.id}'),
            label: quantityInCart > 0 ? '+ Thêm ($quantityInCart)' : '+ Chọn',
            size: AnalogButtonSize.sm,
            variant: quantityInCart > 0
                ? AnalogButtonVariant.primary
                : AnalogButtonVariant.outline,
            onPressed: onAdd,
          ),
        ],
      ),
    );
  }
}

class _ReviewDistributionCard extends StatelessWidget {
  const _ReviewDistributionCard({required this.reviews});

  final LabReviewListData reviews;

  @override
  Widget build(BuildContext context) {
    final total = reviews.totalReviews > 0 ? reviews.totalReviews : 1;
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AnalogColors.surface,
        borderRadius: BorderRadius.circular(AnalogRadii.card),
        border: Border.all(color: AnalogColors.border),
      ),
      child: Row(
        children: [
          Column(
            children: [
              Text(
                reviews.avgRating.toStringAsFixed(1),
                style: AnalogTheme.editorialStyle(
                  fontSize: 32,
                  fontWeight: FontWeight.w600,
                ),
              ),
              InteractiveStarRating(rating: reviews.avgRating, starSize: 15),
              const SizedBox(height: 4),
              Text(
                '${reviews.totalReviews} đánh giá',
                style: Theme.of(context).textTheme.bodySmall,
              ),
            ],
          ),
          const SizedBox(width: 18),
          Expanded(
            child: Column(
              children: [
                for (int star = 5; star >= 1; star--) ...[
                  Row(
                    children: [
                      SizedBox(
                        width: 18,
                        child: Text(
                          '$star',
                          style: Theme.of(context).textTheme.labelSmall,
                        ),
                      ),
                      const Icon(
                        Icons.star_rounded,
                        size: 12,
                        color: AnalogColors.terracottaAccent,
                      ),
                      const SizedBox(width: 6),
                      Expanded(
                        child: ClipRRect(
                          borderRadius: BorderRadius.circular(AnalogRadii.pill),
                          child: LinearProgressIndicator(
                            value: (reviews.ratingDistribution[star] ?? 0) / total,
                            minHeight: 6,
                            backgroundColor: AnalogColors.border,
                            color: AnalogColors.terracottaAccent,
                          ),
                        ),
                      ),
                      const SizedBox(width: 6),
                      SizedBox(
                        width: 28,
                        child: Text(
                          '${reviews.ratingDistribution[star] ?? 0}',
                          textAlign: TextAlign.end,
                          style: Theme.of(context).textTheme.labelSmall,
                        ),
                      ),
                    ],
                  ),
                  if (star > 1) const SizedBox(height: 4),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _LabReviewCard extends StatelessWidget {
  const _LabReviewCard({required this.review});

  final LabReviewItem review;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AnalogColors.canvas,
        borderRadius: BorderRadius.circular(AnalogRadii.card),
        border: Border.all(color: AnalogColors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              CircleAvatar(
                radius: 16,
                backgroundColor: AnalogColors.terracottaSubtle,
                child: Text(
                  review.authorName.isNotEmpty
                      ? review.authorName[0].toUpperCase()
                      : 'N',
                  style: const TextStyle(
                    color: AnalogColors.terracottaCta,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      review.authorName,
                      style: Theme.of(context).textTheme.titleSmall,
                    ),
                    Text(
                      formatDateVi(review.createdAt),
                      style: Theme.of(context).textTheme.bodySmall,
                    ),
                  ],
                ),
              ),
              InteractiveStarRating(
                rating: review.rating.toDouble(),
                starSize: 15,
              ),
            ],
          ),
          const SizedBox(height: 8),
          Text(
            review.comment,
            style: Theme.of(
              context,
            ).textTheme.bodyMedium?.copyWith(color: AnalogColors.ink),
          ),
          if (review.filmStockLabel != null || review.scannerLabel != null) ...[
            const SizedBox(height: 8),
            Wrap(
              spacing: 6,
              runSpacing: 6,
              children: [
                if (review.filmStockLabel != null)
                  AnalogBadge(
                    label: review.filmStockLabel!,
                    variant: AnalogBadgeVariant.neutral,
                    compact: true,
                  ),
                if (review.scannerLabel != null)
                  AnalogBadge(
                    label: review.scannerLabel!,
                    variant: AnalogBadgeVariant.outline,
                    compact: true,
                  ),
              ],
            ),
          ],
          if (review.samplePhotoUrls.isNotEmpty) ...[
            const SizedBox(height: 10),
            SizedBox(
              height: 76,
              child: ListView.separated(
                scrollDirection: Axis.horizontal,
                itemCount: review.samplePhotoUrls.length,
                separatorBuilder: (_, _) => const SizedBox(width: 8),
                itemBuilder: (_, idx) => ClipRRect(
                  borderRadius: BorderRadius.circular(AnalogRadii.control),
                  child: AspectRatio(
                    aspectRatio: 3 / 2,
                    child: CachedNetworkImage(
                      imageUrl: review.samplePhotoUrls[idx],
                      fit: BoxFit.cover,
                    ),
                  ),
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }
}
