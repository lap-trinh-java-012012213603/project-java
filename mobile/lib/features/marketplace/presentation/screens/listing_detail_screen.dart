import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:photo_view/photo_view.dart';
import 'package:share_plus/share_plus.dart';

import '../../../../core/network/api_envelope.dart';
import '../../../../core/router/app_routes.dart';
import '../../../../core/storage/auth_session.dart';
import '../../../../core/theme/analog_colors.dart';
import '../../../../core/theme/analog_theme.dart';
import '../../../../core/utils/formatters.dart';
import '../../../../core/widgets/widgets.dart';
import '../../data/marketplace_repository.dart';
import '../../models/marketplace_models.dart';
import '../controllers/marketplace_controllers.dart';
import '../widgets/marketplace_action_sheets.dart';

/// Màn hình Chi tiết Thiết bị Chợ C2C:
/// Carousel ảnh zoom `photo_view`, bảng kiểm tra cơ học, thẻ uy tín & đánh giá người bán,
/// quản lý đề nghị thương lượng nhận được (cho chủ tin) và thanh hành động Mua bảo vệ 72h.
class ListingDetailScreen extends ConsumerStatefulWidget {
  const ListingDetailScreen({super.key, required this.slugOrId});

  final String slugOrId;

  @override
  ConsumerState<ListingDetailScreen> createState() =>
      _ListingDetailScreenState();
}

class _ListingDetailScreenState extends ConsumerState<ListingDetailScreen> {
  final _pageCtrl = PageController();
  int _photoIndex = 0;

  @override
  void dispose() {
    _pageCtrl.dispose();
    super.dispose();
  }

  bool _requireAuth() {
    final session = ref.read(authSessionProvider);
    if (!session.isAuthenticated) {
      final from = Uri.encodeQueryComponent(
        AppRoutes.marketplaceDetailPath(widget.slugOrId),
      );
      context.push('${AppRoutes.login}?from=$from');
      return false;
    }
    return true;
  }

  Future<void> _shareListing(ListingDetail detail) async {
    final box = context.findRenderObject() as RenderBox?;
    final origin = box != null ? box.localToGlobal(Offset.zero) & box.size : null;
    await SharePlus.instance.share(
      ShareParams(
        title: detail.title,
        text:
            '${detail.title} (${formatVnd(detail.priceVnd)}) — Bảo vệ kiểm tra 72h trên AnalogHub: https://analoghub.vn/marketplace/${detail.slug}',
        sharePositionOrigin: origin,
      ),
    );
  }

  Future<void> _openChatWithSeller(ListingDetail detail) async {
    if (!_requireAuth()) return;
    try {
      final convId = await ref
          .read(marketplaceRepositoryProvider)
          .openListingConversation(
            listingId: detail.id,
            sellerUserId: detail.sellerProfile.userId,
            listingTitle: detail.title,
          );
      if (!mounted) return;
      if (convId != null && convId.isNotEmpty) {
        context.push(
          AppRoutes.chatRoomPath(
            convId,
            counterpartyName: detail.sellerProfile.fullName,
            contextTitle: detail.title,
            contextPriceVnd: detail.priceVnd,
            contextType: 'MARKET_LISTING',
            contextReferenceId: detail.slug,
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

  Future<void> _openOfferSheet(ListingDetail detail) async {
    if (!_requireAuth()) return;
    final created = await showMarketplaceOfferSheet(context, listing: detail);
    if (created == null || !mounted) return;
    await ref
        .read(listingDetailControllerProvider(widget.slugOrId).notifier)
        .load(silent: true);
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(
        content: Text(
          'Đã gửi đề nghị thương lượng tới người bán và tạo thẻ đàm phán trong tin nhắn.',
        ),
      ),
    );
    if (created.conversationId.isNotEmpty) {
      context.push(
        AppRoutes.chatRoomPath(
          created.conversationId,
          counterpartyName: detail.sellerProfile.fullName,
          contextTitle: detail.title,
          contextPriceVnd: detail.priceVnd,
          contextType: 'MARKET_LISTING',
          contextReferenceId: detail.slug,
        ),
      );
    }
  }

  Future<void> _openBuyNowSheet(
    ListingDetail detail, {
    String? acceptedOfferId,
    num? agreedPriceOverrideVnd,
  }) async {
    if (!_requireAuth()) return;
    final createdOrder = await showMarketplaceBuyNowSheet(
      context,
      listing: detail,
      acceptedOfferId: acceptedOfferId,
      agreedPriceOverrideVnd: agreedPriceOverrideVnd,
    );
    if (createdOrder == null || !mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(
          'Đã khởi tạo đơn bảo vệ 72h ${createdOrder.orderCode} thành công!',
        ),
      ),
    );
    context.push(AppRoutes.marketOrderDetailPath(createdOrder.id));
  }

  Future<void> _confirmDeleteListing(ListingDetail detail) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Gỡ tin đăng này?'),
        content: Text('Bạn có chắc muốn gỡ tin "${detail.title}" khỏi chợ?'),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(false),
            child: const Text('Hủy'),
          ),
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(true),
            child: const Text(
              'Gỡ tin',
              style: TextStyle(color: AnalogColors.brick),
            ),
          ),
        ],
      ),
    );
    if (confirmed != true || !mounted) return;
    try {
      await ref
          .read(listingDetailControllerProvider(widget.slugOrId).notifier)
          .deleteListing();
      if (mounted) {
        context.pop();
      }
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(parseApiError(error))));
      }
    }
  }

  Future<void> _promptCounterOffer(OfferSummaryItem offer) async {
    final ctrl = TextEditingController(
      text: '${(offer.offeredPriceVnd ?? 0).round()}',
    );
    final counterVal = await showDialog<int>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Đề xuất mức giá phản hồi'),
        content: TextField(
          controller: ctrl,
          keyboardType: TextInputType.number,
          decoration: const InputDecoration(
            labelText: 'Mức giá / tiền bù đề xuất (VND)',
            suffixText: '₫',
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(),
            child: const Text('Hủy'),
          ),
          ElevatedButton(
            onPressed: () {
              final parsed = int.tryParse(
                ctrl.text.replaceAll('.', '').trim(),
              );
              Navigator.of(dialogContext).pop(parsed);
            },
            child: const Text('Gửi trả giá lại'),
          ),
        ],
      ),
    );
    ctrl.dispose();
    if (counterVal == null || counterVal <= 0 || !mounted) return;
    try {
      await ref
          .read(listingDetailControllerProvider(widget.slugOrId).notifier)
          .respondToOffer(
            offer.offerId,
            action: 'COUNTER',
            counterAmountVnd: counterVal,
          );
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(parseApiError(error))));
      }
    }
  }

  void _openLightbox(List<ListingImage> images, int initialIndex) {
    if (images.isEmpty) return;
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => _ListingPhotoLightbox(
          images: images,
          initialIndex: initialIndex,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(listingDetailControllerProvider(widget.slugOrId));
    final notifier = ref.read(
      listingDetailControllerProvider(widget.slugOrId).notifier,
    );
    final currentUserId = ref.watch(
      authSessionProvider.select((s) => s.user?.id),
    );

    final detail = state.detail;
    final isOwner =
        detail != null &&
        currentUserId != null &&
        currentUserId.isNotEmpty &&
        currentUserId == detail.sellerProfile.userId;

    return Scaffold(
      appBar: AppBar(
        title: const Text('Chi tiết thiết bị'),
        actions: [
          if (detail != null) ...[
            IconButton(
              tooltip: 'Chia sẻ',
              onPressed: () => _shareListing(detail),
              icon: const Icon(Icons.ios_share_rounded, size: 20),
            ),
            if (isOwner) ...[
              IconButton(
                key: const Key('listing_detail_edit_btn'),
                tooltip: 'Chỉnh sửa tin',
                onPressed: () async {
                  await context.push(AppRoutes.marketplaceEditPath(detail.id));
                  if (mounted) notifier.load(silent: true);
                },
                icon: const Icon(Icons.edit_outlined, size: 20),
              ),
              IconButton(
                tooltip: 'Gỡ tin đăng',
                onPressed: () => _confirmDeleteListing(detail),
                icon: const Icon(
                  Icons.delete_outline_rounded,
                  size: 20,
                  color: AnalogColors.brick,
                ),
              ),
            ] else
              IconButton(
                key: const Key('listing_detail_report_btn'),
                tooltip: 'Báo cáo tin vi phạm',
                onPressed: () async {
                  if (!_requireAuth()) return;
                  final reported = await showReportListingSheet(
                    context,
                    listingId: detail.id,
                    listingTitle: detail.title,
                  );
                  if (reported == true && context.mounted) {
                    ScaffoldMessenger.of(context).showSnackBar(
                      const SnackBar(
                        content: Text(
                          'Đã ghi nhận báo cáo để đội ngũ kiểm duyệt xác minh.',
                        ),
                      ),
                    );
                  }
                },
                icon: const Icon(Icons.flag_outlined, size: 20),
              ),
          ],
        ],
      ),
      body: state.isLoading && detail == null
          ? const Center(
              child: CircularProgressIndicator(
                color: AnalogColors.terracottaCta,
              ),
            )
          : state.errorMessage != null && detail == null
          ? ErrorRetryView(
              message: state.errorMessage!,
              onRetry: notifier.load,
            )
          : detail == null
          ? EmptyStateView(
              title: 'Không tìm thấy thiết bị',
              description: 'Tin đăng có thể đã được gỡ hoặc chuyển sang đã bán.',
              actionLabel: 'Quay lại chợ',
              onAction: () => context.pop(),
            )
          : RefreshIndicator(
              color: AnalogColors.terracottaCta,
              onRefresh: notifier.load,
              child: ListView(
                padding: const EdgeInsets.only(bottom: 108),
                children: [
                  // 1. Carousel ảnh hỗ trợ chạm zoom
                  _buildPhotoCarousel(detail),

                  Padding(
                    padding: const EdgeInsets.all(16),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        // 2. Nhãn trạng thái & Tiêu đề & Giá
                        Wrap(
                          spacing: 8,
                          runSpacing: 6,
                          children: [
                            AnalogBadge(
                              label: formatCategoryLabel(detail.category),
                              variant: AnalogBadgeVariant.neutral,
                              compact: true,
                            ),
                            AnalogBadge(
                              label: formatConditionGradeLabel(
                                detail.conditionGrade,
                              ),
                              variant: AnalogBadgeVariant.sage,
                              compact: true,
                            ),
                            if (detail.allowSwap)
                              const AnalogBadge(
                                label: 'Nhận giao lưu',
                                variant: AnalogBadgeVariant.terracotta,
                                compact: true,
                              ),
                            if (!detail.isAvailableForPurchase)
                              AnalogBadge(
                                label: formatListingStatusLabel(detail.status),
                                variant: AnalogBadgeVariant.amber,
                                compact: true,
                              ),
                          ],
                        ),
                        const SizedBox(height: 10),
                        Text(
                          detail.title,
                          style: AnalogTheme.editorialStyle(
                            fontSize: 23,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                        const SizedBox(height: 8),
                        Row(
                          children: [
                            Text(
                              formatVnd(detail.priceVnd),
                              style: Theme.of(context).textTheme.headlineMedium
                                  ?.copyWith(
                                    fontFamily: 'Inter',
                                    color: AnalogColors.terracottaCta,
                                    fontWeight: FontWeight.w700,
                                  ),
                            ),
                            const Spacer(),
                            const Icon(
                              Icons.location_on_outlined,
                              size: 16,
                              color: AnalogColors.inkSecondary,
                            ),
                            const SizedBox(width: 3),
                            Text(
                              detail.locationLabel,
                              style: Theme.of(context).textTheme.bodySmall,
                            ),
                          ],
                        ),

                        const SizedBox(height: 14),

                        // 3. Dải bảo chứng Escrow 72h
                        Container(
                          padding: const EdgeInsets.all(12),
                          decoration: BoxDecoration(
                            color: AnalogColors.sageBg,
                            borderRadius: BorderRadius.circular(12),
                          ),
                          child: Row(
                            children: [
                              const Icon(
                                Icons.verified_user_rounded,
                                color: AnalogColors.sage,
                                size: 20,
                              ),
                              const SizedBox(width: 10),
                              Expanded(
                                child: Text(
                                  'Bảo vệ SafeTrade 72 giờ: Tiền chỉ chuyển cho người bán sau khi bạn nhận máy, chụp thử cơ tốc & xác nhận đúng mô tả.',
                                  style: Theme.of(context).textTheme.bodySmall
                                      ?.copyWith(
                                        color: AnalogColors.sage,
                                        fontWeight: FontWeight.w500,
                                      ),
                                ),
                              ),
                            ],
                          ),
                        ),

                        if (detail.viewerActiveOffer != null) ...[
                          const SizedBox(height: 14),
                          _buildViewerOfferBanner(
                            detail,
                            detail.viewerActiveOffer!,
                          ),
                        ],

                        const SizedBox(height: 18),

                        // 4. Bảng kiểm tra cơ học
                        Text(
                          'Bảng kiểm tra cơ tốc & quang học',
                          style: AnalogTheme.editorialStyle(fontSize: 18),
                        ),
                        const SizedBox(height: 10),
                        _MechanicalSpecsTable(specs: detail.technicalSpecs),

                        if (detail.description.trim().isNotEmpty) ...[
                          const SizedBox(height: 18),
                          Text(
                            'Mô tả từ người bán',
                            style: AnalogTheme.editorialStyle(fontSize: 18),
                          ),
                          const SizedBox(height: 8),
                          Text(
                            detail.description,
                            style: Theme.of(context).textTheme.bodyLarge,
                          ),
                        ],

                        if (detail.allowSwap &&
                            detail.preferredSwapItems != null &&
                            detail.preferredSwapItems!.isNotEmpty) ...[
                          const SizedBox(height: 14),
                          Container(
                            padding: const EdgeInsets.all(12),
                            decoration: BoxDecoration(
                              color: AnalogColors.terracottaSubtle,
                              borderRadius: BorderRadius.circular(12),
                            ),
                            child: Row(
                              children: [
                                const Icon(
                                  Icons.swap_horiz_rounded,
                                  color: AnalogColors.terracottaCta,
                                  size: 20,
                                ),
                                const SizedBox(width: 10),
                                Expanded(
                                  child: Text(
                                    'Ưu tiên đổi / giao lưu: ${detail.preferredSwapItems}',
                                    style: Theme.of(context).textTheme.bodySmall
                                        ?.copyWith(
                                          color: AnalogColors.terracottaCta,
                                          fontWeight: FontWeight.w600,
                                        ),
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ],

                        // 5. Quản lý danh sách đề nghị thương lượng nhận được (dành cho chủ tin)
                        if (isOwner) ...[
                          const SizedBox(height: 20),
                          _buildOwnerOffersPanel(state, notifier),
                        ],

                        const SizedBox(height: 20),

                        // 6. Thẻ uy tín người bán + đánh giá
                        Text(
                          'Hồ sơ uy tín người bán',
                          style: AnalogTheme.editorialStyle(fontSize: 18),
                        ),
                        const SizedBox(height: 10),
                        _SellerReputationCard(
                          seller: detail.sellerProfile,
                          reviews: detail.sellerReviews,
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
      bottomNavigationBar: detail == null
          ? null
          : _buildStickyBottomBar(context, detail, isOwner),
    );
  }

  Widget _buildPhotoCarousel(ListingDetail detail) {
    final images = detail.images;
    final count = images.isEmpty ? 1 : images.length;

    return AspectRatio(
      aspectRatio: 4 / 3,
      child: Stack(
        fit: StackFit.expand,
        children: [
          if (images.isEmpty)
            Container(
              color: AnalogColors.surface,
              child: const Center(
                child: Icon(
                  Icons.camera_alt_outlined,
                  size: 48,
                  color: AnalogColors.inkMuted,
                ),
              ),
            )
          else
            PageView.builder(
              controller: _pageCtrl,
              itemCount: images.length,
              onPageChanged: (i) => setState(() => _photoIndex = i),
              itemBuilder: (context, index) {
                final img = images[index];
                final url = img.imageUrl.trim();
                final hasHttp =
                    url.startsWith('http://') || url.startsWith('https://');
                return GestureDetector(
                  key: Key('listing_photo_slide_$index'),
                  onTap: () => _openLightbox(images, index),
                  child: Container(
                    color: AnalogColors.surface,
                    child: hasHttp
                        ? CachedNetworkImage(
                            imageUrl: url,
                            fit: BoxFit.cover,
                            errorWidget: (_, _, _) => const Center(
                              child: Icon(
                                Icons.broken_image_outlined,
                                size: 40,
                                color: AnalogColors.inkMuted,
                              ),
                            ),
                          )
                        : const Center(
                            child: Icon(
                              Icons.photo_camera_outlined,
                              size: 44,
                              color: AnalogColors.inkMuted,
                            ),
                          ),
                  ),
                );
              },
            ),
          Positioned(
            right: 12,
            bottom: 12,
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
              decoration: BoxDecoration(
                color: AnalogColors.ink.withValues(alpha: 0.72),
                borderRadius: BorderRadius.circular(AnalogRadii.pill),
              ),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const Icon(
                    Icons.zoom_in_rounded,
                    size: 14,
                    color: Colors.white,
                  ),
                  const SizedBox(width: 4),
                  Text(
                    '${_photoIndex + 1}/$count',
                    style: const TextStyle(
                      color: Colors.white,
                      fontSize: 11.5,
                      fontWeight: FontWeight.w500,
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildViewerOfferBanner(
    ListingDetail detail,
    ViewerOfferSummary offer,
  ) {
    final accepted = offer.status.toUpperCase() == 'ACCEPTED';
    final agreedAmount = offer.offeredPriceVnd ?? offer.cashTopupVnd;

    return Container(
      padding: const EdgeInsets.all(13),
      decoration: BoxDecoration(
        color: accepted ? AnalogColors.sageBg : AnalogColors.surface,
        borderRadius: BorderRadius.circular(AnalogRadii.card),
        border: Border.all(
          color: accepted ? AnalogColors.sage : AnalogColors.borderStrong,
        ),
      ),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Đề nghị của bạn: ${formatOfferStatusLabel(offer.status)}',
                  style: Theme.of(context).textTheme.titleSmall,
                ),
                if (agreedAmount != null)
                  Text(
                    'Mức thỏa thuận: ${formatVnd(agreedAmount)}',
                    style: Theme.of(context).textTheme.bodySmall,
                  ),
              ],
            ),
          ),
          if (accepted && detail.isAvailableForPurchase)
            AnalogButton(
              label: 'Thanh toán ngay',
              size: AnalogButtonSize.sm,
              onPressed: () => _openBuyNowSheet(
                detail,
                acceptedOfferId: offer.offerId,
                agreedPriceOverrideVnd: agreedAmount,
              ),
            ),
        ],
      ),
    );
  }

  Widget _buildOwnerOffersPanel(
    ListingDetailState state,
    ListingDetailController notifier,
  ) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AnalogColors.surface,
        borderRadius: BorderRadius.circular(AnalogRadii.card),
        border: Border.all(color: AnalogColors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Đề nghị thương lượng nhận được (${state.receivedOffers.length})',
            style: AnalogTheme.editorialStyle(fontSize: 18),
          ),
          const SizedBox(height: 10),
          if (state.receivedOffers.isEmpty)
            Text(
              'Chưa có đề nghị trả giá hoặc đổi máy nào.',
              style: Theme.of(context).textTheme.bodySmall,
            )
          else
            for (final offer in state.receivedOffers) ...[
              Container(
                margin: const EdgeInsets.only(bottom: 10),
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: AnalogColors.canvas,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: AnalogColors.border),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text(
                          offer.buyerFullName,
                          style: Theme.of(context).textTheme.titleSmall,
                        ),
                        AnalogBadge(
                          label: formatOfferStatusLabel(offer.status),
                          variant: offer.isPending
                              ? AnalogBadgeVariant.amber
                              : AnalogBadgeVariant.neutral,
                          compact: true,
                        ),
                      ],
                    ),
                    const SizedBox(height: 6),
                    Text(
                      offer.headlineVi,
                      style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                        color: AnalogColors.ink,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    if (offer.isPending) ...[
                      const SizedBox(height: 10),
                      Row(
                        children: [
                          Expanded(
                            child: AnalogButton(
                              key: Key('owner_accept_offer_${offer.offerId}'),
                              label: 'Đồng ý',
                              size: AnalogButtonSize.sm,
                              isLoading: state.isMutating,
                              onPressed: () => notifier.respondToOffer(
                                offer.offerId,
                                action: 'ACCEPT',
                              ),
                            ),
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: AnalogButton(
                              label: 'Trả giá lại',
                              variant: AnalogButtonVariant.outline,
                              size: AnalogButtonSize.sm,
                              onPressed: state.isMutating
                                  ? null
                                  : () => _promptCounterOffer(offer),
                            ),
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: AnalogButton(
                              key: Key('owner_reject_offer_${offer.offerId}'),
                              label: 'Từ chối',
                              variant: AnalogButtonVariant.ghost,
                              size: AnalogButtonSize.sm,
                              onPressed: state.isMutating
                                  ? null
                                  : () => notifier.respondToOffer(
                                      offer.offerId,
                                      action: 'REJECT',
                                    ),
                            ),
                          ),
                        ],
                      ),
                    ],
                  ],
                ),
              ),
            ],
        ],
      ),
    );
  }

  Widget _buildStickyBottomBar(
    BuildContext context,
    ListingDetail detail,
    bool isOwner,
  ) {
    return Container(
      padding: const EdgeInsets.fromLTRB(16, 10, 16, 14),
      decoration: const BoxDecoration(
        color: AnalogColors.canvas,
        border: Border(top: BorderSide(color: AnalogColors.border)),
        boxShadow: AnalogColors.navShadow,
      ),
      child: SafeArea(
        top: false,
        child: isOwner
            ? AnalogButton(
                label: 'Chỉnh sửa thông tin thiết bị',
                variant: AnalogButtonVariant.outline,
                leadingIcon: Icons.edit_outlined,
                fullWidth: true,
                onPressed: () =>
                    context.push(AppRoutes.marketplaceEditPath(detail.id)),
              )
            : !detail.isAvailableForPurchase
            ? AnalogButton(
                key: const Key('listing_locked_status_btn'),
                label: detail.isSold
                    ? 'Thiết bị đã bán'
                    : 'Đang giữ cọc bảo vệ 72h',
                fullWidth: true,
                onPressed: null,
              )
            : Row(
                children: [
                  Material(
                    color: AnalogColors.canvas,
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(AnalogRadii.control),
                      side: const BorderSide(color: AnalogColors.borderStrong),
                    ),
                    child: InkWell(
                      key: const Key('listing_chat_seller_btn'),
                      borderRadius: BorderRadius.circular(AnalogRadii.control),
                      onTap: () => _openChatWithSeller(detail),
                      child: const SizedBox(
                        width: 46,
                        height: 44,
                        child: Icon(
                          Icons.chat_bubble_outline_rounded,
                          size: 20,
                          color: AnalogColors.ink,
                        ),
                      ),
                    ),
                  ),
                  if (detail.allowPriceOffer || detail.allowSwap) ...[
                    const SizedBox(width: 8),
                    Expanded(
                      child: AnalogButton(
                        key: const Key('listing_make_offer_btn'),
                        label: 'Trả giá / Đổi máy',
                        variant: AnalogButtonVariant.outline,
                        onPressed: () => _openOfferSheet(detail),
                      ),
                    ),
                  ],
                  const SizedBox(width: 8),
                  Expanded(
                    child: AnalogButton(
                      key: const Key('listing_buy_now_72h_btn'),
                      label: 'Mua ngay (72h)',
                      onPressed: () => _openBuyNowSheet(detail),
                    ),
                  ),
                ],
              ),
      ),
    );
  }
}

class _MechanicalSpecsTable extends StatelessWidget {
  const _MechanicalSpecsTable({required this.specs});

  final TechnicalSpecs specs;

  @override
  Widget build(BuildContext context) {
    final rows = <(String, String)>[
      (
        'Cơ tốc màn trập',
        specs.shutterSpeedAccuracy ?? 'Chuẩn xác toàn dải tốc độ',
      ),
      ('Hệ thống đo sáng', specs.lightMeterStatus ?? 'Hoạt động ổn định'),
      (
        'Quang học thấu kính',
        specs.opticsCondition ?? 'Kính trong, không mốc rễ tre',
      ),
      (
        'Mút chắn sáng buồng phim',
        specs.lightSealCondition ?? 'Kín sáng, không lọt sáng',
      ),
      if (specs.mountType != null && specs.mountType!.isNotEmpty)
        ('Ngàm ống kính', specs.mountType!),
      if (specs.serialNumber != null && specs.serialNumber!.isNotEmpty)
        ('Số seri thân/kính', specs.serialNumber!),
    ];

    return Container(
      decoration: BoxDecoration(
        color: AnalogColors.surface,
        borderRadius: BorderRadius.circular(AnalogRadii.card),
        border: Border.all(color: AnalogColors.border),
      ),
      child: Column(
        children: [
          for (int i = 0; i < rows.length; i++) ...[
            if (i > 0) const Divider(height: 1),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 11),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  SizedBox(
                    width: 136,
                    child: Text(
                      rows[i].$1,
                      style: Theme.of(context).textTheme.bodySmall?.copyWith(
                        color: AnalogColors.inkSecondary,
                      ),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Text(
                      rows[i].$2,
                      style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                        color: AnalogColors.ink,
                        fontWeight: FontWeight.w500,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ],
      ),
    );
  }
}

class _SellerReputationCard extends StatelessWidget {
  const _SellerReputationCard({
    required this.seller,
    required this.reviews,
  });

  final SellerProfileSummary seller;
  final List<SellerReviewItem> reviews;

  @override
  Widget build(BuildContext context) {
    final initial = seller.fullName.trim().isNotEmpty
        ? seller.fullName.trim().substring(0, 1).toUpperCase()
        : 'A';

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
                radius: 22,
                backgroundColor: AnalogColors.terracottaSubtle,
                child: Text(
                  initial,
                  style: const TextStyle(
                    color: AnalogColors.terracottaCta,
                    fontWeight: FontWeight.w700,
                    fontSize: 16,
                  ),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Flexible(
                          child: Text(
                            seller.fullName,
                            overflow: TextOverflow.ellipsis,
                            style: Theme.of(context).textTheme.titleMedium,
                          ),
                        ),
                        const SizedBox(width: 4),
                        const Icon(
                          Icons.verified_rounded,
                          size: 16,
                          color: AnalogColors.linkBlue,
                        ),
                      ],
                    ),
                    const SizedBox(height: 2),
                    Text(
                      '${seller.subtitleVi} · ${seller.totalCompletedSales} giao dịch hoàn tất',
                      style: Theme.of(context).textTheme.bodySmall,
                    ),
                    if (seller.joinedAt != null)
                      Text(
                        formatMonthYearVi(seller.joinedAt),
                        style: Theme.of(context).textTheme.bodySmall,
                      ),
                  ],
                ),
              ),
            ],
          ),
          if (reviews.isNotEmpty) ...[
            const Padding(
              padding: EdgeInsets.symmetric(vertical: 12),
              child: Divider(height: 1),
            ),
            Text(
              'Nhận xét từ người mua trước',
              style: Theme.of(context).textTheme.titleSmall,
            ),
            const SizedBox(height: 8),
            for (final rev in reviews.take(4))
              Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: Container(
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(
                    color: AnalogColors.surface,
                    borderRadius: BorderRadius.circular(10),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          Text(
                            rev.buyerFullName,
                            style: Theme.of(context).textTheme.labelMedium
                                ?.copyWith(
                                  color: AnalogColors.ink,
                                  fontWeight: FontWeight.w600,
                                ),
                          ),
                          InteractiveStarRating(
                            rating: rev.rating.toDouble(),
                            starSize: 14,
                          ),
                        ],
                      ),
                      const SizedBox(height: 4),
                      Text(
                        rev.comment,
                        style: Theme.of(context).textTheme.bodySmall?.copyWith(
                          color: AnalogColors.inkSecondary,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
          ],
        ],
      ),
    );
  }
}

class _ListingPhotoLightbox extends StatefulWidget {
  const _ListingPhotoLightbox({
    required this.images,
    required this.initialIndex,
  });

  final List<ListingImage> images;
  final int initialIndex;

  @override
  State<_ListingPhotoLightbox> createState() => _ListingPhotoLightboxState();
}

class _ListingPhotoLightboxState extends State<_ListingPhotoLightbox> {
  late final PageController _controller;
  late int _current;

  @override
  void initState() {
    super.initState();
    _current = widget.initialIndex;
    _controller = PageController(initialPage: widget.initialIndex);
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.black,
      appBar: AppBar(
        backgroundColor: Colors.black,
        foregroundColor: Colors.white,
        title: Text(
          'Ảnh ${_current + 1}/${widget.images.length}',
          style: const TextStyle(color: Colors.white, fontSize: 16),
        ),
      ),
      body: PageView.builder(
        controller: _controller,
        itemCount: widget.images.length,
        onPageChanged: (idx) => setState(() => _current = idx),
        itemBuilder: (context, index) {
          final url = widget.images[index].imageUrl;
          return PhotoView(
            imageProvider: CachedNetworkImageProvider(url),
            backgroundDecoration: const BoxDecoration(color: Colors.black),
            initialScale: PhotoViewComputedScale.contained,
            minScale: PhotoViewComputedScale.contained * 0.85,
            maxScale: PhotoViewComputedScale.covered * 2.5,
          );
        },
      ),
    );
  }
}
