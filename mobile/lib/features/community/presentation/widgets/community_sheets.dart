import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import 'package:qr_flutter/qr_flutter.dart';

import '../../../../core/network/api_envelope.dart';
import '../../../../core/theme/analog_colors.dart';
import '../../../../core/theme/analog_theme.dart';
import '../../../../core/utils/formatters.dart';
import '../../../../core/widgets/widgets.dart';
import '../../../archive/models/archive_models.dart';
import '../../../archive/presentation/controllers/archive_controllers.dart';
import '../../data/community_repository.dart';
import '../../models/community_models.dart';
import '../controllers/community_controllers.dart';

class PickedCommunityArchiveFrame {
  const PickedCommunityArchiveFrame({required this.roll, required this.frame});

  final ArchiveRoll roll;
  final ArchiveFrame frame;
}

/// Bottom sheet chọn khung hình từ lưới thumbnail Kho ảnh số (`MOB-06`) để đính kèm bài đăng Cộng đồng.
Future<PickedCommunityArchiveFrame?> showCommunityArchiveFramePicker(
  BuildContext context,
) {
  return showModalBottomSheet<PickedCommunityArchiveFrame>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    builder: (_) => const _CommunityArchiveFramePickerSheet(),
  );
}

class _CommunityArchiveFramePickerSheet extends ConsumerWidget {
  const _CommunityArchiveFramePickerSheet();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final archiveState = ref.watch(archiveHubControllerProvider);
    final rollsWithFrames = archiveState.rolls
        .where((r) => r.frames.isNotEmpty)
        .toList();

    return DraggableScrollableSheet(
      expand: false,
      initialChildSize: 0.72,
      minChildSize: 0.45,
      maxChildSize: 0.92,
      builder: (context, scrollCtrl) {
        return Padding(
          padding: const EdgeInsets.fromLTRB(16, 14, 16, 20),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'Chọn ảnh từ Kho ảnh số',
                          style: AnalogTheme.editorialStyle(
                            fontSize: 20,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                        Text(
                          'Chạm vào một khung phim để đính kèm vào bài hỏi đáp hoặc khoe ảnh.',
                          style: Theme.of(context).textTheme.bodySmall,
                        ),
                      ],
                    ),
                  ),
                  IconButton(
                    onPressed: () => Navigator.of(context).pop(),
                    icon: const Icon(Icons.close_rounded),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              if (archiveState.isLoading)
                const Expanded(
                  child: Center(
                    child: CircularProgressIndicator(
                      color: AnalogColors.terracottaCta,
                    ),
                  ),
                )
              else if (rollsWithFrames.isEmpty)
                const Expanded(
                  child: EmptyStateView(
                    icon: Icons.photo_library_outlined,
                    title: 'Kho ảnh số chưa có khung hình',
                    description:
                        'Hoàn tất một đơn tráng & quét phim để chọn khung ảnh đính kèm bài đăng.',
                  ),
                )
              else
                Expanded(
                  child: ListView.separated(
                    controller: scrollCtrl,
                    itemCount: rollsWithFrames.length,
                    separatorBuilder: (_, _) => const SizedBox(height: 16),
                    itemBuilder: (context, rIdx) {
                      final roll = rollsWithFrames[rIdx];
                      return Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            roll.rollTitle,
                            style: Theme.of(context).textTheme.titleSmall,
                          ),
                          const SizedBox(height: 8),
                          GridView.builder(
                            shrinkWrap: true,
                            physics: const NeverScrollableScrollPhysics(),
                            itemCount: roll.frames.length,
                            gridDelegate:
                                const SliverGridDelegateWithFixedCrossAxisCount(
                                  crossAxisCount: 3,
                                  crossAxisSpacing: 8,
                                  mainAxisSpacing: 8,
                                  childAspectRatio: 1.25,
                                ),
                            itemBuilder: (context, fIdx) {
                              final frame = roll.frames[fIdx];
                              return InkWell(
                                key: Key('community_pick_frame_${frame.id}'),
                                borderRadius: BorderRadius.circular(
                                  AnalogRadii.control,
                                ),
                                onTap: () => Navigator.of(context).pop(
                                  PickedCommunityArchiveFrame(
                                    roll: roll,
                                    frame: frame,
                                  ),
                                ),
                                child: ClipRRect(
                                  borderRadius: BorderRadius.circular(
                                    AnalogRadii.control,
                                  ),
                                  child: Stack(
                                    fit: StackFit.expand,
                                    children: [
                                      Container(
                                        color: AnalogColors.surface,
                                        child: frame.previewThumbUrl.isNotEmpty
                                            ? CachedNetworkImage(
                                                imageUrl: frame.previewThumbUrl,
                                                fit: BoxFit.contain,
                                                errorWidget: (_, _, _) =>
                                                    const Icon(
                                                      Icons.photo_outlined,
                                                    ),
                                              )
                                            : const Icon(Icons.photo_outlined),
                                      ),
                                      Positioned(
                                        left: 4,
                                        bottom: 4,
                                        child: Container(
                                          padding: const EdgeInsets.symmetric(
                                            horizontal: 5,
                                            vertical: 2,
                                          ),
                                          decoration: BoxDecoration(
                                            color: AnalogColors.ink.withValues(
                                              alpha: 0.72,
                                            ),
                                            borderRadius: BorderRadius.circular(
                                              4,
                                            ),
                                          ),
                                          child: Text(
                                            frame.frameLabel,
                                            style: const TextStyle(
                                              color: Colors.white,
                                              fontSize: 10,
                                              fontWeight: FontWeight.w500,
                                            ),
                                          ),
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                              );
                            },
                          ),
                        ],
                      );
                    },
                  ),
                ),
            ],
          ),
        );
      },
    );
  }
}

/// Bottom sheet đăng câu hỏi kỹ thuật hoặc bài khoe ảnh đính kèm khung từ Kho ảnh số.
Future<DiscussionPostDetail?> showCreateDiscussionSheet(
  BuildContext context, {
  String initialPostType = 'QUESTION_QA',
}) {
  return showModalBottomSheet<DiscussionPostDetail>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    builder: (_) => _CreateDiscussionSheet(initialPostType: initialPostType),
  );
}

class _CreateDiscussionSheet extends ConsumerStatefulWidget {
  const _CreateDiscussionSheet({required this.initialPostType});

  final String initialPostType;

  @override
  ConsumerState<_CreateDiscussionSheet> createState() =>
      _CreateDiscussionSheetState();
}

class _CreateDiscussionSheetState
    extends ConsumerState<_CreateDiscussionSheet> {
  final GlobalKey<FormState> _formKey = GlobalKey<FormState>();
  final TextEditingController _titleCtrl = TextEditingController();
  final TextEditingController _bodyCtrl = TextEditingController();
  late String _postType;
  PickedCommunityArchiveFrame? _pickedFrame;
  bool _submitting = false;

  @override
  void initState() {
    super.initState();
    _postType = widget.initialPostType;
  }

  @override
  void dispose() {
    _titleCtrl.dispose();
    _bodyCtrl.dispose();
    super.dispose();
  }

  Future<void> _pickFrame() async {
    final result = await showCommunityArchiveFramePicker(context);
    if (result != null && mounted) {
      setState(() => _pickedFrame = result);
    }
  }

  Future<void> _submit() async {
    if (!(_formKey.currentState?.validate() ?? false)) return;
    setState(() => _submitting = true);
    try {
      final created = await ref
          .read(communityHubControllerProvider.notifier)
          .createDiscussion(
            postType: _postType,
            title: _titleCtrl.text,
            bodyMarkdown: _bodyCtrl.text,
            attachedArchiveFrameId: _pickedFrame?.frame.id,
          );
      if (mounted) {
        Navigator.of(context).pop(created);
      }
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(parseApiError(error))));
      }
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final bottomInset = MediaQuery.of(context).viewInsets.bottom;
    return Padding(
      padding: EdgeInsets.fromLTRB(16, 16, 16, bottomInset + 20),
      child: SingleChildScrollView(
        child: Form(
          key: _formKey,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Expanded(
                    child: Text(
                      'Đăng bài Cộng đồng',
                      style: AnalogTheme.editorialStyle(
                        fontSize: 21,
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
              const SizedBox(height: 10),
              Wrap(
                spacing: 8,
                runSpacing: 6,
                children: [
                  for (final opt in discussionPostTypeOptions)
                    ChoiceChip(
                      key: Key('create_post_type_${opt.code}'),
                      label: Text(opt.label),
                      selected: _postType == opt.code,
                      onSelected: (_) => setState(() => _postType = opt.code),
                    ),
                ],
              ),
              const SizedBox(height: 14),
              TextFormField(
                key: const Key('create_post_title_field'),
                controller: _titleCtrl,
                decoration: const InputDecoration(
                  labelText: 'Tiêu đề bài viết',
                  hintText:
                      'Vd: Đo sáng ngược nắng trên máy phim cơ thế nào?',
                ),
                validator: (value) {
                  final v = value?.trim() ?? '';
                  if (v.length < 10) {
                    return 'Tiêu đề cần ít nhất 10 ký tự.';
                  }
                  if (v.length > 200) {
                    return 'Tiêu đề tối đa 200 ký tự.';
                  }
                  return null;
                },
              ),
              const SizedBox(height: 12),
              TextFormField(
                key: const Key('create_post_body_field'),
                controller: _bodyCtrl,
                minLines: 4,
                maxLines: 8,
                decoration: const InputDecoration(
                  labelText: 'Nội dung chi tiết (hỗ trợ Markdown)',
                  hintText:
                      'Chia sẻ thông số máy, dòng phim, điều kiện ánh sáng hoặc câu chuyện sau bức ảnh...',
                  alignLabelWithHint: true,
                ),
                validator: (value) {
                  final v = value?.trim() ?? '';
                  if (v.length < 20) {
                    return 'Nội dung cần ít nhất 20 ký tự để mọi người dễ hỗ trợ.';
                  }
                  return null;
                },
              ),
              const SizedBox(height: 14),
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
                    Row(
                      children: [
                        const Icon(
                          Icons.photo_library_outlined,
                          size: 18,
                          color: AnalogColors.terracottaCta,
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Text(
                            'Đính kèm khung ảnh từ Kho ảnh số',
                            style: Theme.of(context).textTheme.titleSmall,
                          ),
                        ),
                        TextButton(
                          key: const Key('create_post_pick_archive_btn'),
                          onPressed: _pickFrame,
                          child: Text(
                            _pickedFrame == null ? 'Chọn ảnh' : 'Đổi ảnh',
                          ),
                        ),
                      ],
                    ),
                    if (_pickedFrame != null) ...[
                      const SizedBox(height: 8),
                      Row(
                        children: [
                          ClipRRect(
                            borderRadius: BorderRadius.circular(8),
                            child: Container(
                              width: 64,
                              height: 48,
                              color: AnalogColors.canvas,
                              child:
                                  _pickedFrame!.frame.previewThumbUrl.isNotEmpty
                                  ? CachedNetworkImage(
                                      imageUrl:
                                          _pickedFrame!.frame.previewThumbUrl,
                                      fit: BoxFit.cover,
                                    )
                                  : const Icon(Icons.photo_outlined, size: 20),
                            ),
                          ),
                          const SizedBox(width: 10),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  _pickedFrame!.roll.rollTitle,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: Theme.of(context).textTheme.labelLarge,
                                ),
                                Text(
                                  _pickedFrame!.frame.frameLabel,
                                  style: Theme.of(context).textTheme.bodySmall,
                                ),
                              ],
                            ),
                          ),
                          IconButton(
                            tooltip: 'Bỏ chọn ảnh',
                            onPressed: () =>
                                setState(() => _pickedFrame = null),
                            icon: const Icon(Icons.close_rounded, size: 18),
                          ),
                        ],
                      ),
                    ] else
                      Text(
                        'Tuỳ chọn — giúp cộng đồng xem rõ ảnh scan gốc khi nhận xét hoặc giải đáp.',
                        style: Theme.of(context).textTheme.bodySmall,
                      ),
                  ],
                ),
              ),
              const SizedBox(height: 16),
              AnalogButton(
                key: const Key('create_post_submit_btn'),
                label: 'Đăng bài ngay',
                fullWidth: true,
                size: AnalogButtonSize.lg,
                isLoading: _submitting,
                onPressed: _submitting ? null : _submit,
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Modal hiển thị Vé QR Check-in Workshop phóng to để Ban tổ chức quét tại điểm hẹn.
Future<void> showWorkshopQrTicketSheet(
  BuildContext context,
  WorkshopRegistrationTicket ticket,
) {
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    builder: (sheetCtx) {
      return Padding(
        padding: const EdgeInsets.fromLTRB(20, 16, 20, 28),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Row(
              children: [
                Expanded(
                  child: Text(
                    'Vé Check-in Workshop',
                    style: AnalogTheme.editorialStyle(
                      fontSize: 21,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ),
                AnalogBadge(
                  label: ticket.statusLabel,
                  variant: ticket.isConfirmed
                      ? AnalogBadgeVariant.sage
                      : AnalogBadgeVariant.amber,
                ),
              ],
            ),
            const SizedBox(height: 12),
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(18),
              decoration: BoxDecoration(
                color: AnalogColors.canvas,
                borderRadius: BorderRadius.circular(AnalogRadii.card),
                border: Border.all(color: AnalogColors.border),
              ),
              child: Column(
                children: [
                  if (ticket.workshopTitle.isNotEmpty) ...[
                    Text(
                      ticket.workshopTitle,
                      textAlign: TextAlign.center,
                      style: AnalogTheme.editorialStyle(
                        fontSize: 18,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    const SizedBox(height: 6),
                  ],
                  if (ticket.scheduleLabel.isNotEmpty)
                    Text(
                      ticket.scheduleLabel,
                      textAlign: TextAlign.center,
                      style: Theme.of(sheetCtx).textTheme.bodySmall,
                    ),
                  if (ticket.locationAddress.isNotEmpty) ...[
                    const SizedBox(height: 4),
                    Text(
                      ticket.locationAddress,
                      textAlign: TextAlign.center,
                      style: Theme.of(sheetCtx).textTheme.bodySmall?.copyWith(
                        color: AnalogColors.inkSecondary,
                      ),
                    ),
                  ],
                  const SizedBox(height: 18),
                  Container(
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(color: AnalogColors.border),
                    ),
                    child: QrImageView(
                      key: const Key('workshop_ticket_qr_view'),
                      data: ticket.checkinCode,
                      version: QrVersions.auto,
                      size: 190,
                      eyeStyle: const QrEyeStyle(
                        eyeShape: QrEyeShape.square,
                        color: AnalogColors.ink,
                      ),
                      dataModuleStyle: const QrDataModuleStyle(
                        dataModuleShape: QrDataModuleShape.square,
                        color: AnalogColors.ink,
                      ),
                    ),
                  ),
                  const SizedBox(height: 14),
                  Text(
                    ticket.checkinCode,
                    key: const Key('workshop_ticket_checkin_code'),
                    style: Theme.of(sheetCtx).textTheme.titleMedium?.copyWith(
                      fontFamily: 'monospace',
                      fontWeight: FontWeight.w700,
                      letterSpacing: 1.2,
                    ),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    'Đưa mã QR này cho Ban tổ chức quét khi đến địa điểm sự kiện.',
                    textAlign: TextAlign.center,
                    style: Theme.of(sheetCtx).textTheme.bodySmall,
                  ),
                ],
              ),
            ),
            const SizedBox(height: 14),
            Row(
              children: [
                Expanded(
                  child: AnalogButton(
                    label: 'Sao chép mã vé',
                    variant: AnalogButtonVariant.outline,
                    leadingIcon: Icons.copy_rounded,
                    onPressed: () async {
                      await Clipboard.setData(
                        ClipboardData(text: ticket.checkinCode),
                      );
                      if (sheetCtx.mounted) {
                        ScaffoldMessenger.of(sheetCtx).showSnackBar(
                          const SnackBar(
                            content: Text('Đã sao chép mã check-in Workshop.'),
                          ),
                        );
                      }
                    },
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: AnalogButton(
                    label: 'Đóng',
                    onPressed: () => Navigator.of(sheetCtx).pop(),
                  ),
                ),
              ],
            ),
          ],
        ),
      );
    },
  );
}

/// Bottom sheet gửi báo cáo vi phạm (`POST /api/v1/community/reports`).
Future<bool> showContentReportSheet(
  BuildContext context, {
  required String targetType,
  required String targetId,
  required String targetLabel,
}) async {
  final result = await showModalBottomSheet<bool>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    builder: (_) => _ContentReportSheet(
      targetType: targetType,
      targetId: targetId,
      targetLabel: targetLabel,
    ),
  );
  return result == true;
}

class _ContentReportSheet extends ConsumerStatefulWidget {
  const _ContentReportSheet({
    required this.targetType,
    required this.targetId,
    required this.targetLabel,
  });

  final String targetType;
  final String targetId;
  final String targetLabel;

  @override
  ConsumerState<_ContentReportSheet> createState() =>
      _ContentReportSheetState();
}

class _ContentReportSheetState extends ConsumerState<_ContentReportSheet> {
  final GlobalKey<FormState> _formKey = GlobalKey<FormState>();
  final TextEditingController _detailsCtrl = TextEditingController();
  String _reasonCode = contentReportReasonOptions.first.code;
  bool _submitting = false;

  @override
  void dispose() {
    _detailsCtrl.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!(_formKey.currentState?.validate() ?? false)) return;
    setState(() => _submitting = true);
    try {
      await ref
          .read(communityRepositoryProvider)
          .submitReport(
            targetType: widget.targetType,
            targetId: widget.targetId,
            reasonCode: _reasonCode,
            details: _detailsCtrl.text.trim(),
          );
      if (mounted) {
        Navigator.of(context).pop(true);
      }
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(parseApiError(error))));
      }
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final bottomInset = MediaQuery.of(context).viewInsets.bottom;
    return Padding(
      padding: EdgeInsets.fromLTRB(16, 16, 16, bottomInset + 20),
      child: SingleChildScrollView(
        child: Form(
          key: _formKey,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Expanded(
                    child: Text(
                      'Báo cáo vi phạm',
                      style: AnalogTheme.editorialStyle(
                        fontSize: 20,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                  IconButton(
                    onPressed: () => Navigator.of(context).pop(false),
                    icon: const Icon(Icons.close_rounded),
                  ),
                ],
              ),
              Text(
                'Đối tượng: ${widget.targetLabel}',
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
                style: Theme.of(context).textTheme.bodySmall,
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<String>(
                initialValue: _reasonCode,
                decoration: const InputDecoration(labelText: 'Lý do báo cáo'),
                items: [
                  for (final opt in contentReportReasonOptions)
                    DropdownMenuItem(value: opt.code, child: Text(opt.label)),
                ],
                onChanged: (value) {
                  if (value != null) setState(() => _reasonCode = value);
                },
              ),
              const SizedBox(height: 12),
              TextFormField(
                key: const Key('report_details_field'),
                controller: _detailsCtrl,
                minLines: 3,
                maxLines: 5,
                decoration: const InputDecoration(
                  labelText: 'Mô tả chi tiết (tối thiểu 15 ký tự)',
                  hintText: 'Nêu rõ nội dung vi phạm để đội ngũ kiểm duyệt xử lý...',
                ),
                validator: (value) {
                  final v = value?.trim() ?? '';
                  if (v.length < 15) {
                    return 'Vui lòng mô tả ít nhất 15 ký tự.';
                  }
                  return null;
                },
              ),
              const SizedBox(height: 16),
              AnalogButton(
                key: const Key('report_submit_btn'),
                label: 'Gửi báo cáo',
                fullWidth: true,
                isLoading: _submitting,
                onPressed: _submitting ? null : _submit,
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Khu vực danh sách bình luận dùng chung cho Cẩm nang & Thảo luận Q&A.
class CommunityCommentThread extends StatelessWidget {
  const CommunityCommentThread({
    super.key,
    required this.comments,
    this.acceptedAnswerCommentId,
    this.canAcceptAnswer = false,
    this.isAcceptingAnswer = false,
    required this.onToggleHelpful,
    required this.onReply,
    required this.onReportComment,
    this.onAcceptAnswer,
  });

  final List<CommunityComment> comments;
  final String? acceptedAnswerCommentId;
  final bool canAcceptAnswer;
  final bool isAcceptingAnswer;
  final ValueChanged<CommunityComment> onToggleHelpful;
  final ValueChanged<CommunityComment> onReply;
  final ValueChanged<CommunityComment> onReportComment;
  final ValueChanged<CommunityComment>? onAcceptAnswer;

  @override
  Widget build(BuildContext context) {
    if (comments.isEmpty) {
      return Container(
        width: double.infinity,
        padding: const EdgeInsets.all(18),
        decoration: BoxDecoration(
          color: AnalogColors.surface,
          borderRadius: BorderRadius.circular(AnalogRadii.card),
          border: Border.all(color: AnalogColors.border),
        ),
        child: Text(
          'Chưa có phản hồi nào. Hãy là người đầu tiên chia sẻ kinh nghiệm của bạn.',
          style: Theme.of(context).textTheme.bodySmall,
        ),
      );
    }

    return Column(
      children: [
        for (final comment in comments) ...[
          _CommentCard(
            comment: comment,
            isAccepted:
                acceptedAnswerCommentId != null &&
                acceptedAnswerCommentId == comment.id,
            canAcceptAnswer: canAcceptAnswer,
            isAcceptingAnswer: isAcceptingAnswer,
            onToggleHelpful: onToggleHelpful,
            onReply: onReply,
            onReportComment: onReportComment,
            onAcceptAnswer: onAcceptAnswer,
          ),
          const SizedBox(height: 10),
        ],
      ],
    );
  }
}

class _CommentCard extends StatelessWidget {
  const _CommentCard({
    required this.comment,
    required this.isAccepted,
    required this.canAcceptAnswer,
    required this.isAcceptingAnswer,
    required this.onToggleHelpful,
    required this.onReply,
    required this.onReportComment,
    this.onAcceptAnswer,
    this.isNested = false,
  });

  final CommunityComment comment;
  final bool isAccepted;
  final bool canAcceptAnswer;
  final bool isAcceptingAnswer;
  final ValueChanged<CommunityComment> onToggleHelpful;
  final ValueChanged<CommunityComment> onReply;
  final ValueChanged<CommunityComment> onReportComment;
  final ValueChanged<CommunityComment>? onAcceptAnswer;
  final bool isNested;

  @override
  Widget build(BuildContext context) {
    final initial = comment.author.fullName.isNotEmpty
        ? comment.author.fullName.trim()[0].toUpperCase()
        : 'A';

    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: isAccepted ? AnalogColors.sageBg : AnalogColors.canvas,
        borderRadius: BorderRadius.circular(AnalogRadii.card),
        border: Border.all(
          color: isAccepted
              ? AnalogColors.sage.withValues(alpha: 0.4)
              : AnalogColors.border,
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              CircleAvatar(
                radius: 14,
                backgroundColor: AnalogColors.terracottaSubtle,
                child: Text(
                  initial,
                  style: const TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w600,
                    color: AnalogColors.terracottaCta,
                  ),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      comment.author.fullName,
                      style: Theme.of(context).textTheme.labelLarge,
                    ),
                    if (comment.createdAt != null)
                      Text(
                        formatRelativeTimeVi(comment.createdAt),
                        style: Theme.of(context).textTheme.bodySmall,
                      ),
                  ],
                ),
              ),
              if (isAccepted)
                const AnalogBadge(
                  key: Key('accepted_answer_badge'),
                  label: 'Lời giải được chọn',
                  variant: AnalogBadgeVariant.sage,
                  compact: true,
                ),
            ],
          ),
          const SizedBox(height: 10),
          Text(
            comment.content,
            style: Theme.of(
              context,
            ).textTheme.bodyMedium?.copyWith(color: AnalogColors.ink),
          ),
          const SizedBox(height: 10),
          Wrap(
            spacing: 6,
            runSpacing: 4,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              InkWell(
                key: Key('comment_helpful_btn_${comment.id}'),
                onTap: () => onToggleHelpful(comment),
                borderRadius: BorderRadius.circular(AnalogRadii.pill),
                child: Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 10,
                    vertical: 5,
                  ),
                  decoration: BoxDecoration(
                    color: comment.helpfulByMe
                        ? AnalogColors.terracottaSubtle
                        : AnalogColors.surface,
                    borderRadius: BorderRadius.circular(AnalogRadii.pill),
                    border: Border.all(
                      color: comment.helpfulByMe
                          ? AnalogColors.terracottaAccent
                          : AnalogColors.border,
                    ),
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(
                        comment.helpfulByMe
                            ? Icons.thumb_up_rounded
                            : Icons.thumb_up_outlined,
                        size: 13,
                        color: comment.helpfulByMe
                            ? AnalogColors.terracottaCta
                            : AnalogColors.inkSecondary,
                      ),
                      const SizedBox(width: 5),
                      Text(
                        'Hữu ích (${comment.helpfulCount})',
                        style: TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w500,
                          color: comment.helpfulByMe
                              ? AnalogColors.terracottaCta
                              : AnalogColors.inkSecondary,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
              if (!isNested)
                TextButton(
                  onPressed: () => onReply(comment),
                  style: TextButton.styleFrom(
                    visualDensity: VisualDensity.compact,
                    padding: const EdgeInsets.symmetric(horizontal: 8),
                  ),
                  child: const Text('Trả lời', style: TextStyle(fontSize: 12)),
                ),
              if (canAcceptAnswer &&
                  !isAccepted &&
                  !isNested &&
                  onAcceptAnswer != null)
                TextButton.icon(
                  key: Key('accept_answer_btn_${comment.id}'),
                  onPressed: isAcceptingAnswer
                      ? null
                      : () => onAcceptAnswer!(comment),
                  style: TextButton.styleFrom(
                    visualDensity: VisualDensity.compact,
                    foregroundColor: AnalogColors.sage,
                    padding: const EdgeInsets.symmetric(horizontal: 8),
                  ),
                  icon: const Icon(Icons.check_circle_outline, size: 15),
                  label: const Text(
                    'Đánh dấu là lời giải',
                    style: TextStyle(fontSize: 12),
                  ),
                ),
              TextButton(
                onPressed: () => onReportComment(comment),
                style: TextButton.styleFrom(
                  visualDensity: VisualDensity.compact,
                  foregroundColor: AnalogColors.inkMuted,
                  padding: const EdgeInsets.symmetric(horizontal: 6),
                ),
                child: const Text('Báo cáo', style: TextStyle(fontSize: 12)),
              ),
            ],
          ),
          if (comment.replies.isNotEmpty) ...[
            const SizedBox(height: 10),
            Padding(
              padding: const EdgeInsets.only(left: 14),
              child: Column(
                children: [
                  for (final reply in comment.replies) ...[
                    _CommentCard(
                      comment: reply,
                      isAccepted: false,
                      canAcceptAnswer: false,
                      isAcceptingAnswer: false,
                      onToggleHelpful: onToggleHelpful,
                      onReply: onReply,
                      onReportComment: onReportComment,
                      isNested: true,
                    ),
                    const SizedBox(height: 8),
                  ],
                ],
              ),
            ),
          ],
        ],
      ),
    );
  }
}

/// Màn hình danh sách Vé Workshop đã đăng ký (truy cập từ Hồ sơ hoặc Cộng đồng).
class MyWorkshopTicketsScreen extends ConsumerWidget {
  const MyWorkshopTicketsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ticketMap = ref.watch(workshopTicketsControllerProvider);
    final tickets = ticketMap.values.toList()
      ..sort((a, b) {
        final at = a.startTime ?? a.createdAt ?? DateTime(2000);
        final bt = b.startTime ?? b.createdAt ?? DateTime(2000);
        return bt.compareTo(at);
      });

    return Scaffold(
      appBar: AppBar(title: const Text('Vé Workshop đã đăng ký')),
      body: tickets.isEmpty
          ? const EmptyStateView(
              icon: Icons.confirmation_number_outlined,
              title: 'Chưa có vé Workshop nào',
              description:
                  'Đăng ký tham gia Workshop hoặc Photowalk tại mục Cộng đồng để nhận mã QR Check-in ngay tại đây.',
            )
          : ListView.separated(
              padding: const EdgeInsets.all(16),
              itemCount: tickets.length,
              separatorBuilder: (_, _) => const SizedBox(height: 12),
              itemBuilder: (context, index) {
                final ticket = tickets[index];
                return InkWell(
                  onTap: () => showWorkshopQrTicketSheet(context, ticket),
                  borderRadius: BorderRadius.circular(AnalogRadii.card),
                  child: Container(
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      color: AnalogColors.canvas,
                      borderRadius: BorderRadius.circular(AnalogRadii.card),
                      border: Border.all(color: AnalogColors.border),
                      boxShadow: AnalogColors.cardShadow,
                    ),
                    child: Row(
                      children: [
                        Container(
                          padding: const EdgeInsets.all(6),
                          decoration: BoxDecoration(
                            color: Colors.white,
                            borderRadius: BorderRadius.circular(8),
                            border: Border.all(color: AnalogColors.border),
                          ),
                          child: QrImageView(
                            data: ticket.checkinCode,
                            version: QrVersions.auto,
                            size: 56,
                          ),
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                ticket.workshopTitle.isNotEmpty
                                    ? ticket.workshopTitle
                                    : 'Sự kiện AnalogHub',
                                maxLines: 2,
                                overflow: TextOverflow.ellipsis,
                                style: AnalogTheme.editorialStyle(
                                  fontSize: 16,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                              const SizedBox(height: 4),
                              Text(
                                ticket.checkinCode,
                                style: Theme.of(context).textTheme.labelMedium
                                    ?.copyWith(
                                      fontFamily: 'monospace',
                                      fontWeight: FontWeight.w700,
                                    ),
                              ),
                              if (ticket.locationAddress.isNotEmpty) ...[
                                const SizedBox(height: 2),
                                Text(
                                  ticket.locationAddress,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: Theme.of(context).textTheme.bodySmall,
                                ),
                              ],
                            ],
                          ),
                        ),
                        const SizedBox(width: 8),
                        AnalogBadge(
                          label: ticket.statusLabel,
                          variant: ticket.isConfirmed
                              ? AnalogBadgeVariant.sage
                              : AnalogBadgeVariant.amber,
                          compact: true,
                        ),
                      ],
                    ),
                  ),
                );
              },
            ),
    );
  }
}
