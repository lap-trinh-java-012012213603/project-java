import 'dart:typed_data';

import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:image_picker/image_picker.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mime/mime.dart';
import 'package:photo_view/photo_view.dart';

import '../../../../core/network/api_envelope.dart';
import '../../../../core/router/app_routes.dart';
import '../../../../core/storage/auth_session.dart';
import '../../../../core/theme/analog_colors.dart';
import '../../../../core/theme/analog_theme.dart';
import '../../../../core/utils/formatters.dart';
import '../../../../core/widgets/widgets.dart';
import '../../models/messaging_models.dart';
import '../controllers/messaging_controllers.dart';

class PickedChatPhoto {
  const PickedChatPhoto({
    required this.fileName,
    required this.contentType,
    required this.bytes,
  });

  final String fileName;
  final String contentType;
  final Uint8List bytes;
}

typedef ChatImagePickerFn =
    Future<PickedChatPhoto?> Function(ImageSource source);

/// Cho phép override hàm chụp/chọn ảnh đính kèm trong widget test.
final chatImagePickerProvider = Provider<ChatImagePickerFn>((ref) {
  return (source) async {
    final picker = ImagePicker();
    final picked = await picker.pickImage(
      source: source,
      maxWidth: 1600,
      maxHeight: 1600,
      imageQuality: 84,
    );
    if (picked == null) return null;
    final bytes = await picked.readAsBytes();
    final name = picked.name.isNotEmpty ? picked.name : 'chat_image.jpg';
    return PickedChatPhoto(
      fileName: name,
      contentType: lookupMimeType(name) ?? 'image/jpeg',
      bytes: bytes,
    );
  };
});

/// Màn hình Phòng Chat & Đàm phán giao lưu khớp Stitch `decd4e0a71a14f6c8d56d529d380c944`.
class ChatRoomScreen extends ConsumerStatefulWidget {
  const ChatRoomScreen({
    super.key,
    required this.conversationId,
    this.counterpartyName,
    this.counterpartyRole,
    this.contextTitle,
    this.contextPriceVnd,
    this.contextImageUrl,
    this.contextType,
    this.contextReferenceId,
  });

  final String conversationId;
  final String? counterpartyName;
  final String? counterpartyRole;
  final String? contextTitle;
  final num? contextPriceVnd;
  final String? contextImageUrl;
  final String? contextType;
  final String? contextReferenceId;

  @override
  ConsumerState<ChatRoomScreen> createState() => _ChatRoomScreenState();
}

class _ChatRoomScreenState extends ConsumerState<ChatRoomScreen> {
  final _inputCtrl = TextEditingController();
  final _focusNode = FocusNode();

  @override
  void dispose() {
    _inputCtrl.dispose();
    _focusNode.dispose();
    super.dispose();
  }

  void _sendText() {
    final text = _inputCtrl.text.trim();
    if (text.isEmpty) return;
    _inputCtrl.clear();
    ref
        .read(chatRoomControllerProvider(widget.conversationId).notifier)
        .sendText(text);
  }

  Future<void> _pickAndSendPhoto() async {
    final source = await showModalBottomSheet<ImageSource>(
      context: context,
      builder: (sheetCtx) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            ListTile(
              key: const Key('chat_attach_gallery_option'),
              leading: const Icon(Icons.photo_library_outlined),
              title: const Text('Chọn ảnh từ Thư viện'),
              onTap: () => Navigator.of(sheetCtx).pop(ImageSource.gallery),
            ),
            ListTile(
              key: const Key('chat_attach_camera_option'),
              leading: const Icon(Icons.photo_camera_outlined),
              title: const Text('Chụp ảnh trực tiếp'),
              onTap: () => Navigator.of(sheetCtx).pop(ImageSource.camera),
            ),
          ],
        ),
      ),
    );
    if (source == null || !mounted) return;

    final picked = await ref.read(chatImagePickerProvider)(source);
    if (picked == null || !mounted) return;

    try {
      await ref
          .read(chatRoomControllerProvider(widget.conversationId).notifier)
          .sendImageAttachment(
            fileName: picked.fileName,
            contentType: picked.contentType,
            bytes: picked.bytes,
          );
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(parseApiError(error))));
      }
    }
  }

  Future<void> _handleOfferCardAction({
    required ChatMessageItem message,
    required OfferCardMetadata card,
    required String action,
  }) async {
    final notifier = ref.read(
      chatRoomControllerProvider(widget.conversationId).notifier,
    );

    if (action == 'COUNTER') {
      final initialVal = card.offeredPriceVnd ?? card.cashTopupVnd ?? 0;
      final ctrl = TextEditingController(
        text: initialVal > 0 ? '${initialVal.round()}' : '',
      );
      final counterVal = await showDialog<int>(
        context: context,
        builder: (dialogCtx) => AlertDialog(
          title: const Text('Đề xuất mức giá / tiền bù lại'),
          content: TextField(
            key: const Key('offer_card_counter_input'),
            controller: ctrl,
            keyboardType: TextInputType.number,
            decoration: const InputDecoration(
              labelText: 'Số tiền đề xuất (VND)',
              suffixText: '₫',
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.of(dialogCtx).pop(),
              child: const Text('Hủy'),
            ),
            ElevatedButton(
              key: const Key('offer_card_counter_confirm_btn'),
              onPressed: () {
                final parsed = int.tryParse(
                  ctrl.text.replaceAll('.', '').trim(),
                );
                Navigator.of(dialogCtx).pop(parsed);
              },
              child: const Text('Gửi trả giá lại'),
            ),
          ],
        ),
      );
      ctrl.dispose();
      if (counterVal == null || counterVal <= 0 || !mounted) return;
      try {
        await notifier.respondToOfferCard(
          messageId: message.messageId,
          offerId: card.offerId,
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
      return;
    }

    try {
      await notifier.respondToOfferCard(
        messageId: message.messageId,
        offerId: card.offerId,
        action: action,
      );
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(parseApiError(error))));
      }
    }
  }

  void _navigateContextTarget(String ctxType, String ctxRef) {
    if (ctxRef.isEmpty) return;
    switch (ctxType.toUpperCase()) {
      case 'LAB_ORDER':
        context.push(AppRoutes.labOrderDetailPath(ctxRef));
      case 'MARKET_ORDER':
        context.push(AppRoutes.marketOrderDetailPath(ctxRef));
      default:
        context.push(AppRoutes.marketplaceDetailPath(ctxRef));
    }
  }

  void _openImageZoom(String imageUrl) {
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => Scaffold(
          backgroundColor: Colors.black,
          appBar: AppBar(
            backgroundColor: Colors.black,
            foregroundColor: Colors.white,
            title: const Text(
              'Xem ảnh đính kèm',
              style: TextStyle(color: Colors.white, fontSize: 16),
            ),
          ),
          body: PhotoView(
            imageProvider: CachedNetworkImageProvider(imageUrl),
            backgroundDecoration: const BoxDecoration(color: Colors.black),
            initialScale: PhotoViewComputedScale.contained,
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final roomState = ref.watch(
      chatRoomControllerProvider(widget.conversationId),
    );
    final notifier = ref.read(
      chatRoomControllerProvider(widget.conversationId).notifier,
    );
    final currentUserId =
        ref.watch(authSessionProvider.select((s) => s.user?.id)) ?? '';

    final inboxItem = ref
        .watch(conversationsInboxControllerProvider)
        .conversations
        .cast<ConversationSummaryItem?>()
        .firstWhere(
          (c) => c?.conversationId == widget.conversationId,
          orElse: () => null,
        );

    final resolvedName =
        widget.counterpartyName ??
        inboxItem?.counterparty.fullName ??
        'Đối tác giao dịch';
    final resolvedContextType =
        widget.contextType ??
        inboxItem?.contextType ??
        roomState.contextType;
    final resolvedContextRef =
        widget.contextReferenceId ??
        inboxItem?.contextReferenceId ??
        roomState.contextReferenceId;
    final resolvedRole =
        widget.counterpartyRole ??
        inboxItem?.contextRoleLabelVi ??
        (resolvedContextType.toUpperCase() == 'LAB_ORDER'
            ? 'Phòng Lab đối tác'
            : 'Người bán máy ảnh');
    final resolvedContextTitle =
        widget.contextTitle ?? inboxItem?.contextTitle;

    return Scaffold(
      backgroundColor: AnalogColors.canvas,
      appBar: AppBar(
        titleSpacing: 0,
        title: Row(
          children: [
            Stack(
              children: [
                CircleAvatar(
                  radius: 19,
                  backgroundColor: AnalogColors.terracottaSubtle,
                  child: Text(
                    resolvedName.trim().isNotEmpty
                        ? resolvedName.trim().substring(0, 1).toUpperCase()
                        : 'A',
                    style: AnalogTheme.editorialStyle(
                      fontSize: 15,
                      fontWeight: FontWeight.w600,
                      color: AnalogColors.terracottaCta,
                    ),
                  ),
                ),
                Positioned(
                  right: 0,
                  bottom: 0,
                  child: Container(
                    width: 10,
                    height: 10,
                    decoration: BoxDecoration(
                      color: AnalogColors.sage,
                      shape: BoxShape.circle,
                      border: Border.all(color: AnalogColors.canvas, width: 1.8),
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(width: 10),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    resolvedName,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: AnalogTheme.editorialStyle(
                      fontSize: 16.5,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  Text(
                    resolvedRole,
                    style: Theme.of(context).textTheme.bodySmall?.copyWith(
                      fontSize: 11.5,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
        actions: [
          PopupMenuButton<String>(
            key: const Key('chat_room_more_menu_btn'),
            icon: const Icon(Icons.more_vert_rounded),
            onSelected: (value) {
              if (value == 'view_target' && resolvedContextRef.isNotEmpty) {
                _navigateContextTarget(
                  resolvedContextType,
                  resolvedContextRef,
                );
              } else if (value == 'refresh') {
                notifier.loadInitial();
              }
            },
            itemBuilder: (_) => [
              if (resolvedContextRef.isNotEmpty)
                PopupMenuItem(
                  value: 'view_target',
                  child: Text(
                    resolvedContextType.toUpperCase() == 'MARKET_LISTING'
                        ? 'Xem chi tiết thiết bị'
                        : 'Xem chi tiết đơn hàng',
                  ),
                ),
              const PopupMenuItem(
                value: 'refresh',
                child: Text('Làm mới tin nhắn'),
              ),
            ],
          ),
        ],
      ),
      body: Column(
        children: [
          // 1. Thanh ngữ cảnh cố định dưới Header khớp Stitch
          if ((resolvedContextTitle != null &&
                  resolvedContextTitle.isNotEmpty) ||
              resolvedContextRef.isNotEmpty)
            Container(
              key: const Key('chat_sticky_context_bar'),
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
              decoration: const BoxDecoration(
                color: AnalogColors.surface,
                border: Border(bottom: BorderSide(color: AnalogColors.border)),
              ),
              child: Row(
                children: [
                  Container(
                    width: 40,
                    height: 40,
                    decoration: BoxDecoration(
                      color: AnalogColors.canvas,
                      borderRadius: BorderRadius.circular(8),
                      border: Border.all(color: AnalogColors.border),
                    ),
                    clipBehavior: Clip.antiAlias,
                    child: widget.contextImageUrl != null &&
                            widget.contextImageUrl!.startsWith('http')
                        ? CachedNetworkImage(
                            imageUrl: widget.contextImageUrl!,
                            fit: BoxFit.cover,
                          )
                        : Icon(
                            resolvedContextType.toUpperCase() == 'LAB_ORDER'
                                ? Icons.camera_roll_outlined
                                : Icons.camera_alt_outlined,
                            size: 19,
                            color: AnalogColors.terracottaCta,
                          ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          resolvedContextTitle ??
                              (resolvedContextType.toUpperCase() == 'LAB_ORDER'
                                  ? 'Đơn tráng phim #$resolvedContextRef'
                                  : 'Thiết bị #$resolvedContextRef'),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: Theme.of(context).textTheme.titleSmall,
                        ),
                        if (widget.contextPriceVnd != null)
                          Text(
                            formatVnd(widget.contextPriceVnd),
                            style: Theme.of(context).textTheme.labelMedium
                                ?.copyWith(
                                  color: AnalogColors.terracottaCta,
                                  fontWeight: FontWeight.w700,
                                ),
                          ),
                      ],
                    ),
                  ),
                  if (resolvedContextRef.isNotEmpty)
                    TextButton(
                      key: const Key('chat_context_view_target_btn'),
                      onPressed: () => _navigateContextTarget(
                        resolvedContextType,
                        resolvedContextRef,
                      ),
                      child: Text(
                        resolvedContextType.toUpperCase() == 'MARKET_LISTING'
                            ? 'Xem máy →'
                            : 'Xem đơn →',
                      ),
                    ),
                ],
              ),
            ),

          // 2. Luồng tin nhắn
          Expanded(
            child: roomState.isLoading && roomState.messages.isEmpty
                ? const Center(
                    child: CircularProgressIndicator(
                      color: AnalogColors.terracottaCta,
                    ),
                  )
                : roomState.errorMessage != null && roomState.messages.isEmpty
                ? ErrorRetryView(
                    message: roomState.errorMessage!,
                    onRetry: notifier.loadInitial,
                  )
                : ListView.builder(
                    padding: const EdgeInsets.fromLTRB(16, 14, 16, 18),
                    itemCount:
                        roomState.messages.length + (roomState.hasMore ? 1 : 0),
                    itemBuilder: (context, index) {
                      if (roomState.hasMore && index == 0) {
                        return Padding(
                          padding: const EdgeInsets.only(bottom: 12),
                          child: Center(
                            child: TextButton.icon(
                              key: const Key('chat_load_older_btn'),
                              onPressed: roomState.isLoadingMore
                                  ? null
                                  : notifier.loadOlderMessages,
                              icon: const Icon(Icons.history_rounded, size: 16),
                              label: Text(
                                roomState.isLoadingMore
                                    ? 'Đang tải...'
                                    : 'Tải tin nhắn cũ hơn',
                              ),
                            ),
                          ),
                        );
                      }

                      final msgIdx = roomState.hasMore ? index - 1 : index;
                      final msg = roomState.messages[msgIdx];
                      final isMine =
                          currentUserId.isNotEmpty &&
                          msg.senderUserId == currentUserId;
                      final prevMsg = msgIdx > 0
                          ? roomState.messages[msgIdx - 1]
                          : null;
                      final prevDate = prevMsg != null
                          ? DateTime.tryParse(prevMsg.createdAt)
                          : null;
                      final currentDate = DateTime.tryParse(msg.createdAt);
                      final showDatePill = _shouldShowDateDivider(
                        prevDate,
                        currentDate,
                      );

                      return Column(
                        children: [
                          if (showDatePill && currentDate != null)
                            Padding(
                              padding: const EdgeInsets.only(bottom: 12),
                              child: Container(
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 12,
                                  vertical: 4,
                                ),
                                decoration: BoxDecoration(
                                  color: AnalogColors.pill,
                                  borderRadius: BorderRadius.circular(
                                    AnalogRadii.pill,
                                  ),
                                ),
                                child: Text(
                                  _formatChatDividerLabel(currentDate),
                                  style: Theme.of(context).textTheme.labelSmall
                                      ?.copyWith(
                                        color: AnalogColors.inkMuted,
                                        fontWeight: FontWeight.w500,
                                      ),
                                ),
                              ),
                            ),
                          Padding(
                            padding: const EdgeInsets.only(bottom: 12),
                            child: _buildMessageBubble(
                              context,
                              msg: msg,
                              isMine: isMine,
                              isRespondingOffer: roomState.isRespondingOffer,
                            ),
                          ),
                        ],
                      );
                    },
                  ),
          ),

          // 3. Thanh soạn tin cố định dưới đáy khớp Stitch
          SafeArea(
            top: false,
            child: Container(
              padding: const EdgeInsets.fromLTRB(10, 8, 10, 10),
              decoration: const BoxDecoration(
                color: AnalogColors.canvas,
                border: Border(top: BorderSide(color: AnalogColors.border)),
              ),
              child: Row(
                children: [
                  IconButton(
                    key: const Key('chat_attach_photo_btn'),
                    tooltip: 'Đính kèm ảnh',
                    onPressed: roomState.isUploadingImage
                        ? null
                        : _pickAndSendPhoto,
                    icon: roomState.isUploadingImage
                        ? const SizedBox(
                            width: 18,
                            height: 18,
                            child: CircularProgressIndicator(
                              strokeWidth: 2,
                              color: AnalogColors.terracottaCta,
                            ),
                          )
                        : const Icon(
                            Icons.add_photo_alternate_outlined,
                            color: AnalogColors.inkSecondary,
                          ),
                  ),
                  Expanded(
                    child: TextField(
                      key: const Key('chat_composer_input'),
                      controller: _inputCtrl,
                      focusNode: _focusNode,
                      textInputAction: TextInputAction.send,
                      onSubmitted: (_) => _sendText(),
                      decoration: InputDecoration(
                        hintText: 'Nhập tin nhắn...',
                        fillColor: AnalogColors.surface,
                        contentPadding: const EdgeInsets.symmetric(
                          horizontal: 16,
                          vertical: 10,
                        ),
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(AnalogRadii.pill),
                          borderSide: const BorderSide(
                            color: AnalogColors.border,
                          ),
                        ),
                        enabledBorder: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(AnalogRadii.pill),
                          borderSide: const BorderSide(
                            color: AnalogColors.border,
                          ),
                        ),
                        focusedBorder: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(AnalogRadii.pill),
                          borderSide: const BorderSide(
                            color: AnalogColors.terracottaCta,
                            width: 1.4,
                          ),
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Material(
                    color: AnalogColors.terracottaCta,
                    shape: const CircleBorder(),
                    child: InkWell(
                      key: const Key('chat_send_btn'),
                      customBorder: const CircleBorder(),
                      onTap: _sendText,
                      child: const SizedBox(
                        width: 40,
                        height: 40,
                        child: Icon(
                          Icons.arrow_upward_rounded,
                          size: 20,
                          color: Colors.white,
                        ),
                      ),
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

  Widget _buildMessageBubble(
    BuildContext context, {
    required ChatMessageItem msg,
    required bool isMine,
    required bool isRespondingOffer,
  }) {
    if (msg.isSystemNotice) {
      return Center(
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 5),
          decoration: BoxDecoration(
            color: AnalogColors.pill,
            borderRadius: BorderRadius.circular(AnalogRadii.pill),
          ),
          child: Text(
            msg.content,
            textAlign: TextAlign.center,
            style: Theme.of(context).textTheme.bodySmall,
          ),
        ),
      );
    }

    if (msg.isOfferCard) {
      final card = msg.offerCard;
      final badgeVariant = switch (card.status.toUpperCase()) {
        'ACCEPTED' => AnalogBadgeVariant.sage,
        'REJECTED' || 'DECLINED' => AnalogBadgeVariant.brick,
        'COUNTERED' => AnalogBadgeVariant.terracotta,
        _ => AnalogBadgeVariant.amber,
      };

      return Container(
        key: Key('chat_offer_card_${card.offerId}'),
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(
          color: AnalogColors.surface,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: AnalogColors.borderStrong),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              children: [
                const Icon(
                  Icons.swap_horiz_rounded,
                  size: 18,
                  color: AnalogColors.terracottaCta,
                ),
                const SizedBox(width: 6),
                Expanded(
                  child: Text(
                    card.headerLabelVi,
                    style: Theme.of(context).textTheme.labelMedium?.copyWith(
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ),
                AnalogBadge(
                  label: card.statusLabelVi,
                  variant: badgeVariant,
                  compact: true,
                ),
              ],
            ),
            const SizedBox(height: 10),
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: AnalogColors.canvas,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: AnalogColors.border),
              ),
              child: Text(
                card.headlineVi(msg.content),
                style: Theme.of(context).textTheme.titleSmall?.copyWith(
                  fontSize: 14,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ),
            if (card.isPending) ...[
              const SizedBox(height: 10),
              Row(
                children: [
                  Expanded(
                    child: AnalogButton(
                      key: Key('offer_card_accept_${card.offerId}'),
                      label: 'Đồng ý',
                      size: AnalogButtonSize.sm,
                      isLoading: isRespondingOffer,
                      onPressed: () => _handleOfferCardAction(
                        message: msg,
                        card: card,
                        action: 'ACCEPT',
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: AnalogButton(
                      key: Key('offer_card_counter_${card.offerId}'),
                      label: 'Trả giá lại',
                      variant: AnalogButtonVariant.outline,
                      size: AnalogButtonSize.sm,
                      onPressed: isRespondingOffer
                          ? null
                          : () => _handleOfferCardAction(
                              message: msg,
                              card: card,
                              action: 'COUNTER',
                            ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: AnalogButton(
                      key: Key('offer_card_reject_${card.offerId}'),
                      label: 'Từ chối',
                      variant: AnalogButtonVariant.secondary,
                      size: AnalogButtonSize.sm,
                      onPressed: isRespondingOffer
                          ? null
                          : () => _handleOfferCardAction(
                              message: msg,
                              card: card,
                              action: 'REJECT',
                            ),
                    ),
                  ),
                ],
              ),
            ],
          ],
        ),
      );
    }

    if (msg.isImage) {
      final imgUrl = msg.resolvedImageUrl;
      final hasHttp =
          imgUrl != null &&
          (imgUrl.startsWith('http://') || imgUrl.startsWith('https://'));

      return Align(
        alignment: isMine ? Alignment.centerRight : Alignment.centerLeft,
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 248),
          child: Column(
            crossAxisAlignment: isMine
                ? CrossAxisAlignment.end
                : CrossAxisAlignment.start,
            children: [
              GestureDetector(
                key: Key('chat_image_bubble_${msg.messageId}'),
                onTap: hasHttp ? () => _openImageZoom(imgUrl) : null,
                child: ClipRRect(
                  borderRadius: BorderRadius.only(
                    topLeft: const Radius.circular(16),
                    topRight: const Radius.circular(16),
                    bottomLeft: Radius.circular(isMine ? 16 : 4),
                    bottomRight: Radius.circular(isMine ? 4 : 16),
                  ),
                  child: Container(
                    height: 170,
                    width: 240,
                    color: AnalogColors.surface,
                    child: hasHttp
                        ? CachedNetworkImage(
                            imageUrl: imgUrl,
                            fit: BoxFit.cover,
                            errorWidget: (_, _, _) => const Center(
                              child: Icon(Icons.image_outlined, size: 32),
                            ),
                          )
                        : const Center(
                            child: Icon(Icons.image_outlined, size: 32),
                          ),
                  ),
                ),
              ),
              const SizedBox(height: 3),
              Text(
                msg.isPending
                    ? 'Đang gửi ảnh...'
                    : formatRelativeTimeVi(msg.createdAt),
                style: Theme.of(context).textTheme.bodySmall?.copyWith(
                  fontSize: 11,
                ),
              ),
            ],
          ),
        ),
      );
    }

    return Align(
      alignment: isMine ? Alignment.centerRight : Alignment.centerLeft,
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 290),
        child: Column(
          crossAxisAlignment: isMine
              ? CrossAxisAlignment.end
              : CrossAxisAlignment.start,
          children: [
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
              decoration: BoxDecoration(
                color: isMine
                    ? AnalogColors.terracottaCta
                    : AnalogColors.surface,
                borderRadius: BorderRadius.only(
                  topLeft: const Radius.circular(16),
                  topRight: const Radius.circular(16),
                  bottomLeft: Radius.circular(isMine ? 16 : 4),
                  bottomRight: Radius.circular(isMine ? 4 : 16),
                ),
                border: isMine
                    ? null
                    : Border.all(color: AnalogColors.border),
              ),
              child: Text(
                msg.content,
                style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                  color: isMine ? Colors.white : AnalogColors.ink,
                  height: 1.45,
                ),
              ),
            ),
            const SizedBox(height: 3),
            Text(
              isMine
                  ? (msg.isPending
                        ? 'Vừa xong · Đang đồng bộ'
                        : '${formatRelativeTimeVi(msg.createdAt)} · Đã gửi')
                  : formatRelativeTimeVi(msg.createdAt),
              style: Theme.of(context).textTheme.bodySmall?.copyWith(
                fontSize: 11,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

bool _shouldShowDateDivider(DateTime? previous, DateTime? current) {
  if (current == null) return false;
  if (previous == null) return true;
  return previous.year != current.year ||
      previous.month != current.month ||
      previous.day != current.day;
}

String _formatChatDividerLabel(DateTime dt) {
  final local = dt.toLocal();
  final now = DateTime.now();
  final hh = local.hour.toString().padLeft(2, '0');
  final mm = local.minute.toString().padLeft(2, '0');
  final isToday =
      local.year == now.year &&
      local.month == now.month &&
      local.day == now.day;
  if (isToday) return 'Hôm nay, $hh:$mm';
  final dd = local.day.toString().padLeft(2, '0');
  final mo = local.month.toString().padLeft(2, '0');
  return '$dd/$mo, $hh:$mm';
}
