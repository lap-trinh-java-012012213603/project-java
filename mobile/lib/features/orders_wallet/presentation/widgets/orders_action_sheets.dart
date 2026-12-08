import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:image_picker/image_picker.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mime/mime.dart';

import '../../../../core/network/api_envelope.dart';
import '../../../../core/theme/analog_colors.dart';
import '../../../../core/theme/analog_theme.dart';
import '../../../../core/utils/formatters.dart';
import '../../../../core/widgets/widgets.dart';
import '../../../auth_profile/models/auth_profile_models.dart';
import '../../../auth_profile/presentation/controllers/auth_profile_controllers.dart';
import '../../../auth_profile/presentation/widgets/inline_address_sheet.dart';
import '../../data/orders_wallet_repository.dart';
import '../../models/orders_wallet_formatters.dart';

// ---------------------------------------------------------------------------
// 1. Chọn phương thức thanh toán tiếp (Ví AnalogHub hoặc VNPay QR)
// ---------------------------------------------------------------------------

Future<String?> showPaymentMethodSheet(
  BuildContext context, {
  required String orderCode,
  required num amountVnd,
  required num availableBalanceVnd,
}) {
  return showModalBottomSheet<String>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    builder: (sheetContext) {
      final walletEnough = availableBalanceVnd >= amountVnd;
      return Padding(
        padding: const EdgeInsets.fromLTRB(20, 16, 20, 28),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              'Thanh toán đơn $orderCode',
              style: AnalogTheme.editorialStyle(fontSize: 20),
            ),
            const SizedBox(height: 4),
            Text(
              'Tổng thanh toán: ${formatVnd(amountVnd)}',
              style: Theme.of(sheetContext).textTheme.titleSmall?.copyWith(
                color: AnalogColors.terracottaCta,
                fontFeatures: const [FontFeature.tabularFigures()],
              ),
            ),
            const SizedBox(height: 16),
            _PaymentOptionTile(
              key: const Key('pay_with_wallet_option'),
              icon: Icons.account_balance_wallet_outlined,
              title: 'Ví AnalogHub',
              subtitle: walletEnough
                  ? 'Số dư khả dụng: ${formatVnd(availableBalanceVnd)}'
                  : 'Số dư (${formatVnd(availableBalanceVnd)}) chưa đủ cho đơn này',
              enabled: walletEnough,
              badgeText: walletEnough ? 'Tức thì' : 'Thiếu số dư',
              badgeVariant: walletEnough
                  ? AnalogBadgeVariant.sage
                  : AnalogBadgeVariant.amber,
              onTap: walletEnough
                  ? () => Navigator.of(sheetContext).pop('INTERNAL_WALLET')
                  : null,
            ),
            const SizedBox(height: 10),
            _PaymentOptionTile(
              key: const Key('pay_with_vnpay_option'),
              icon: Icons.qr_code_2_rounded,
              title: 'Cổng thanh toán VNPay QR',
              subtitle: 'Quét QR ngân hàng hoặc thẻ nội địa / quốc tế',
              enabled: true,
              badgeText: 'Khuyên dùng',
              badgeVariant: AnalogBadgeVariant.terracotta,
              onTap: () => Navigator.of(sheetContext).pop('VNPAY'),
            ),
          ],
        ),
      );
    },
  );
}

class _PaymentOptionTile extends StatelessWidget {
  const _PaymentOptionTile({
    super.key,
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.enabled,
    required this.badgeText,
    required this.badgeVariant,
    this.onTap,
  });

  final IconData icon;
  final String title;
  final String subtitle;
  final bool enabled;
  final String badgeText;
  final AnalogBadgeVariant badgeVariant;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: enabled ? AnalogColors.canvas : AnalogColors.surface,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(AnalogRadii.card),
        side: const BorderSide(color: AnalogColors.borderStrong),
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Row(
            children: [
              Container(
                width: 40,
                height: 40,
                decoration: BoxDecoration(
                  color: AnalogColors.terracottaSubtle,
                  borderRadius: BorderRadius.circular(10),
                ),
                child: Icon(
                  icon,
                  color: enabled
                      ? AnalogColors.terracottaCta
                      : AnalogColors.inkMuted,
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: Text(
                            title,
                            style: Theme.of(context).textTheme.titleSmall,
                          ),
                        ),
                        AnalogBadge(
                          label: badgeText,
                          variant: badgeVariant,
                          compact: true,
                        ),
                      ],
                    ),
                    const SizedBox(height: 2),
                    Text(
                      subtitle,
                      style: Theme.of(context).textTheme.bodySmall,
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

// ---------------------------------------------------------------------------
// 2. Hủy đơn đặt lịch tráng phim
// ---------------------------------------------------------------------------

Future<void> showCancelLabOrderSheet(
  BuildContext context, {
  required String orderCode,
  required bool wasPaid,
  required Future<void> Function(String reason) onSubmit,
}) {
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    builder: (_) => _CancelLabOrderSheet(
      orderCode: orderCode,
      wasPaid: wasPaid,
      onSubmit: onSubmit,
    ),
  );
}

class _CancelLabOrderSheet extends StatefulWidget {
  const _CancelLabOrderSheet({
    required this.orderCode,
    required this.wasPaid,
    required this.onSubmit,
  });

  final String orderCode;
  final bool wasPaid;
  final Future<void> Function(String reason) onSubmit;

  @override
  State<_CancelLabOrderSheet> createState() => _CancelLabOrderSheetState();
}

class _CancelLabOrderSheetState extends State<_CancelLabOrderSheet> {
  final _formKey = GlobalKey<FormState>();
  final _reasonController = TextEditingController(
    text: 'Mình muốn thay đổi gói dịch vụ hoặc thời gian gửi phim.',
  );
  bool _submitting = false;
  String? _error;

  static const _quickReasons = [
    'Mình muốn thay đổi gói dịch vụ hoặc thời gian gửi phim.',
    'Mình đặt nhầm Phòng Lab hoặc số lượng cuộn phim.',
    'Mình bận đột xuất chưa kịp mang phim đi gửi.',
  ];

  @override
  void dispose() {
    _reasonController.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!(_formKey.currentState?.validate() ?? false)) return;
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      await widget.onSubmit(_reasonController.text.trim());
      if (mounted) Navigator.of(context).pop();
    } catch (e) {
      if (mounted) setState(() => _error = parseApiError(e));
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final bottomInset = MediaQuery.of(context).viewInsets.bottom;
    return Padding(
      padding: EdgeInsets.fromLTRB(20, 16, 20, bottomInset + 24),
      child: SingleChildScrollView(
        child: Form(
          key: _formKey,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                'Hủy đơn ${widget.orderCode}?',
                style: AnalogTheme.editorialStyle(fontSize: 20),
              ),
              const SizedBox(height: 6),
              Text(
                widget.wasPaid
                    ? 'Khoản thanh toán của bạn sẽ được hoàn tự động về Ví AnalogHub ngay sau khi hủy.'
                    : 'Đơn chưa thanh toán sẽ được giải phóng lịch hẹn cho Phòng Lab.',
                style: Theme.of(context).textTheme.bodySmall,
              ),
              const SizedBox(height: 12),
              Wrap(
                spacing: 6,
                runSpacing: 6,
                children: [
                  for (final preset in _quickReasons)
                    ActionChip(
                      label: Text(
                        preset,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                      onPressed: _submitting
                          ? null
                          : () => _reasonController.text = preset,
                    ),
                ],
              ),
              const SizedBox(height: 12),
              if (_error != null) ...[
                _ErrorBanner(_error!),
                const SizedBox(height: 10),
              ],
              TextFormField(
                key: const Key('cancel_order_reason_field'),
                controller: _reasonController,
                enabled: !_submitting,
                maxLines: 3,
                decoration: const InputDecoration(
                  labelText: 'Lý do hủy đơn',
                  hintText: 'Nhập lý do hủy đơn hàng...',
                ),
                validator: (v) => (v == null || v.trim().isEmpty)
                    ? 'Vui lòng nhập lý do hủy đơn.'
                    : null,
              ),
              const SizedBox(height: 16),
              AnalogButton(
                key: const Key('confirm_cancel_order_btn'),
                label: 'Xác nhận hủy đơn',
                variant: AnalogButtonVariant.danger,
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

// ---------------------------------------------------------------------------
// 3. Đánh giá Phòng Lab
// ---------------------------------------------------------------------------

Future<void> showLabReviewSheet(
  BuildContext context, {
  required String labName,
  required Future<void> Function(int rating, String comment) onSubmit,
}) {
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    builder: (_) => _LabReviewSheet(labName: labName, onSubmit: onSubmit),
  );
}

class _LabReviewSheet extends StatefulWidget {
  const _LabReviewSheet({required this.labName, required this.onSubmit});

  final String labName;
  final Future<void> Function(int rating, String comment) onSubmit;

  @override
  State<_LabReviewSheet> createState() => _LabReviewSheetState();
}

class _LabReviewSheetState extends State<_LabReviewSheet> {
  final _formKey = GlobalKey<FormState>();
  final _commentController = TextEditingController();
  int _rating = 5;
  bool _submitting = false;
  String? _error;

  @override
  void dispose() {
    _commentController.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!(_formKey.currentState?.validate() ?? false)) return;
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      await widget.onSubmit(_rating, _commentController.text.trim());
      if (mounted) Navigator.of(context).pop();
    } catch (e) {
      if (mounted) setState(() => _error = parseApiError(e));
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final bottomInset = MediaQuery.of(context).viewInsets.bottom;
    return Padding(
      padding: EdgeInsets.fromLTRB(20, 16, 20, bottomInset + 24),
      child: SingleChildScrollView(
        child: Form(
          key: _formKey,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                'Đánh giá Phòng Lab',
                style: AnalogTheme.editorialStyle(fontSize: 20),
              ),
              const SizedBox(height: 4),
              Text(
                widget.labName,
                style: Theme.of(context).textTheme.bodyMedium,
              ),
              const SizedBox(height: 14),
              Center(
                child: InteractiveStarRating(
                  rating: _rating.toDouble(),
                  starSize: 34,
                  onChanged: _submitting
                      ? null
                      : (value) => setState(() => _rating = value),
                ),
              ),
              const SizedBox(height: 14),
              if (_error != null) ...[
                _ErrorBanner(_error!),
                const SizedBox(height: 10),
              ],
              TextFormField(
                key: const Key('lab_review_comment_field'),
                controller: _commentController,
                enabled: !_submitting,
                maxLines: 3,
                decoration: const InputDecoration(
                  labelText: 'Nhận xét chất lượng tráng & scan',
                  hintText:
                      'Màu scan sạch bụi, trả ảnh đúng hẹn, nhân viên hỗ trợ nhiệt tình...',
                ),
                validator: (v) => (v == null || v.trim().length < 6)
                    ? 'Vui lòng nhập nhận xét ít nhất 6 ký tự.'
                    : null,
              ),
              const SizedBox(height: 16),
              AnalogButton(
                key: const Key('submit_lab_review_btn'),
                label: 'Gửi đánh giá Phòng Lab',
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

// ---------------------------------------------------------------------------
// 4. Đánh giá Người bán Chợ C2C
// ---------------------------------------------------------------------------

Future<void> showSellerReviewSheet(
  BuildContext context, {
  required String sellerName,
  required Future<void> Function(int rating, bool itemAsDescribed, String comment)
  onSubmit,
}) {
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    builder: (_) =>
        _SellerReviewSheet(sellerName: sellerName, onSubmit: onSubmit),
  );
}

class _SellerReviewSheet extends StatefulWidget {
  const _SellerReviewSheet({required this.sellerName, required this.onSubmit});

  final String sellerName;
  final Future<void> Function(int rating, bool itemAsDescribed, String comment)
  onSubmit;

  @override
  State<_SellerReviewSheet> createState() => _SellerReviewSheetState();
}

class _SellerReviewSheetState extends State<_SellerReviewSheet> {
  final _formKey = GlobalKey<FormState>();
  final _commentController = TextEditingController();
  int _rating = 5;
  bool _itemAsDescribed = true;
  bool _submitting = false;
  String? _error;

  @override
  void dispose() {
    _commentController.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!(_formKey.currentState?.validate() ?? false)) return;
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      await widget.onSubmit(
        _rating,
        _itemAsDescribed,
        _commentController.text.trim(),
      );
      if (mounted) Navigator.of(context).pop();
    } catch (e) {
      if (mounted) setState(() => _error = parseApiError(e));
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final bottomInset = MediaQuery.of(context).viewInsets.bottom;
    return Padding(
      padding: EdgeInsets.fromLTRB(20, 16, 20, bottomInset + 24),
      child: SingleChildScrollView(
        child: Form(
          key: _formKey,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                'Đánh giá người bán',
                style: AnalogTheme.editorialStyle(fontSize: 20),
              ),
              const SizedBox(height: 4),
              Text(
                widget.sellerName,
                style: Theme.of(context).textTheme.bodyMedium,
              ),
              const SizedBox(height: 14),
              Center(
                child: InteractiveStarRating(
                  rating: _rating.toDouble(),
                  starSize: 34,
                  onChanged: _submitting
                      ? null
                      : (value) => setState(() => _rating = value),
                ),
              ),
              const SizedBox(height: 10),
              SwitchListTile.adaptive(
                contentPadding: EdgeInsets.zero,
                activeThumbColor: AnalogColors.terracottaCta,
                title: const Text('Thiết bị đúng như mô tả & ảnh đăng'),
                value: _itemAsDescribed,
                onChanged: _submitting
                    ? null
                    : (val) => setState(() => _itemAsDescribed = val),
              ),
              if (_error != null) ...[
                _ErrorBanner(_error!),
                const SizedBox(height: 10),
              ],
              TextFormField(
                key: const Key('seller_review_comment_field'),
                controller: _commentController,
                enabled: !_submitting,
                maxLines: 3,
                decoration: const InputDecoration(
                  labelText: 'Chia sẻ trải nghiệm mua máy (tối thiểu 10 ký tự)',
                  hintText:
                      'Cơ tốc màn trập chuẩn, đóng gói kỹ và giao rất nhanh.',
                ),
                validator: (v) {
                  final text = v?.trim() ?? '';
                  if (text.length < 10) {
                    return 'Vui lòng nhập ít nhất 10 ký tự để đánh giá.';
                  }
                  if (text.length > 1000) {
                    return 'Nhận xét tối đa 1000 ký tự.';
                  }
                  return null;
                },
              ),
              const SizedBox(height: 16),
              AnalogButton(
                key: const Key('submit_seller_review_btn'),
                label: 'Gửi đánh giá người bán',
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

// ---------------------------------------------------------------------------
// 5. Mở khiếu nại đơn Lab / đơn Chợ
// ---------------------------------------------------------------------------

Future<void> showOpenDisputeSheet(
  BuildContext context, {
  required String orderCode,
  required bool isLabOrder,
  required num maxRefundVnd,
  required Future<void> Function(
    String reasonCategory,
    String claimDescription,
    num requestedRefundAmountVnd,
  )
  onSubmit,
}) {
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    builder: (_) => _OpenDisputeSheet(
      orderCode: orderCode,
      isLabOrder: isLabOrder,
      maxRefundVnd: maxRefundVnd,
      onSubmit: onSubmit,
    ),
  );
}

class _OpenDisputeSheet extends StatefulWidget {
  const _OpenDisputeSheet({
    required this.orderCode,
    required this.isLabOrder,
    required this.maxRefundVnd,
    required this.onSubmit,
  });

  final String orderCode;
  final bool isLabOrder;
  final num maxRefundVnd;
  final Future<void> Function(
    String reasonCategory,
    String claimDescription,
    num requestedRefundAmountVnd,
  )
  onSubmit;

  @override
  State<_OpenDisputeSheet> createState() => _OpenDisputeSheetState();
}

class _OpenDisputeSheetState extends State<_OpenDisputeSheet> {
  final _formKey = GlobalKey<FormState>();
  late String _reason;
  late final TextEditingController _amountController;
  final _descController = TextEditingController();
  bool _submitting = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _reason = widget.isLabOrder
        ? labDisputeReasons.first
        : marketDisputeReasons.first;
    final defaultAmount = widget.maxRefundVnd >= 10000
        ? widget.maxRefundVnd.round()
        : 10000;
    _amountController = TextEditingController(text: '$defaultAmount');
  }

  @override
  void dispose() {
    _amountController.dispose();
    _descController.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!(_formKey.currentState?.validate() ?? false)) return;
    final amount = num.parse(_amountController.text.trim());
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      await widget.onSubmit(_reason, _descController.text.trim(), amount);
      if (mounted) Navigator.of(context).pop();
    } catch (e) {
      if (mounted) setState(() => _error = parseApiError(e));
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final reasons = widget.isLabOrder
        ? labDisputeReasons
        : marketDisputeReasons;
    final bottomInset = MediaQuery.of(context).viewInsets.bottom;

    return Padding(
      padding: EdgeInsets.fromLTRB(20, 16, 20, bottomInset + 24),
      child: SingleChildScrollView(
        child: Form(
          key: _formKey,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                'Gửi khiếu nại ${widget.orderCode}',
                style: AnalogTheme.editorialStyle(fontSize: 20),
              ),
              const SizedBox(height: 6),
              Text(
                'Khoản tiền đơn hàng sẽ được tạm giữ an toàn (Escrow) để bộ phận hỗ trợ AnalogHub xác minh minh bạch.',
                style: Theme.of(context).textTheme.bodySmall,
              ),
              const SizedBox(height: 14),
              if (_error != null) ...[
                _ErrorBanner(_error!),
                const SizedBox(height: 10),
              ],
              DropdownButtonFormField<String>(
                key: ValueKey('dispute_reason_$_reason'),
                initialValue: _reason,
                isExpanded: true,
                decoration: const InputDecoration(labelText: 'Vấn đề gặp phải'),
                items: [
                  for (final code in reasons)
                    DropdownMenuItem(
                      value: code,
                      child: Text(
                        formatDisputeReasonLabel(code),
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                ],
                onChanged: _submitting
                    ? null
                    : (val) {
                        if (val != null) setState(() => _reason = val);
                      },
              ),
              const SizedBox(height: 12),
              TextFormField(
                key: const Key('dispute_refund_amount_field'),
                controller: _amountController,
                enabled: !_submitting,
                keyboardType: TextInputType.number,
                decoration: InputDecoration(
                  labelText: 'Số tiền đề nghị hoàn trả (VNĐ)',
                  helperText:
                      'Tối thiểu 10.000 ₫${widget.maxRefundVnd >= 10000 ? ' · Tối đa ${formatVnd(widget.maxRefundVnd)}' : ''}',
                ),
                validator: (v) {
                  final parsed = num.tryParse(v?.trim() ?? '');
                  if (parsed == null || parsed < 10000) {
                    return 'Số tiền đề nghị hoàn tối thiểu là 10.000 ₫.';
                  }
                  if (widget.maxRefundVnd >= 10000 &&
                      parsed > widget.maxRefundVnd) {
                    return 'Không thể vượt quá giá trị đơn hàng.';
                  }
                  return null;
                },
              ),
              const SizedBox(height: 12),
              TextFormField(
                key: const Key('dispute_description_field'),
                controller: _descController,
                enabled: !_submitting,
                maxLines: 4,
                decoration: const InputDecoration(
                  labelText: 'Mô tả chi tiết tình trạng (tối thiểu 20 ký tự)',
                  hintText:
                      'Nêu rõ lỗi gặp phải trên cuộn phim hoặc thiết bị để đội ngũ hỗ trợ xử lý nhanh.',
                ),
                validator: (v) {
                  final text = v?.trim() ?? '';
                  if (text.length < 20) {
                    return 'Vui lòng mô tả chi tiết ít nhất 20 ký tự.';
                  }
                  if (text.length > 3000) {
                    return 'Nội dung khiếu nại tối đa 3000 ký tự.';
                  }
                  return null;
                },
              ),
              const SizedBox(height: 16),
              AnalogButton(
                key: const Key('submit_dispute_btn'),
                label: 'Gửi yêu cầu hỗ trợ',
                variant: AnalogButtonVariant.danger,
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

// ---------------------------------------------------------------------------
// 6. Người bán Chợ C2C xác nhận đóng gói & giao hàng (/ship)
// ---------------------------------------------------------------------------

Future<void> showShipMarketOrderSheet(
  BuildContext context, {
  required String orderCode,
  required Future<void> Function(
    String pickupAddressId,
    List<String> packagingPhotoKeys,
    String? sellerPickupNote,
  )
  onSubmit,
  List<String> initialPhotoKeys = const [],
}) {
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    builder: (_) => _ShipMarketOrderSheet(
      orderCode: orderCode,
      onSubmit: onSubmit,
      initialPhotoKeys: initialPhotoKeys,
    ),
  );
}

class _ShipMarketOrderSheet extends ConsumerStatefulWidget {
  const _ShipMarketOrderSheet({
    required this.orderCode,
    required this.onSubmit,
    this.initialPhotoKeys = const [],
  });

  final String orderCode;
  final Future<void> Function(
    String pickupAddressId,
    List<String> packagingPhotoKeys,
    String? sellerPickupNote,
  )
  onSubmit;
  final List<String> initialPhotoKeys;

  @override
  ConsumerState<_ShipMarketOrderSheet> createState() =>
      _ShipMarketOrderSheetState();
}

class _ShipMarketOrderSheetState extends ConsumerState<_ShipMarketOrderSheet> {
  final _noteController = TextEditingController();
  UserAddress? _selectedAddress;
  late final List<String> _photoKeys;
  bool _uploadingPhoto = false;
  bool _submitting = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _photoKeys = List<String>.from(widget.initialPhotoKeys);
    final addresses = ref.read(addressBookControllerProvider).value;
    if (addresses != null && addresses.isNotEmpty) {
      _selectedAddress = addresses.first;
    }
  }

  @override
  void dispose() {
    _noteController.dispose();
    super.dispose();
  }

  Future<void> _pickAddress() async {
    final picked = await showInlineAddressSheet(
      context,
      selectedAddressId: _selectedAddress?.id,
    );
    if (picked != null && mounted) {
      setState(() => _selectedAddress = picked);
    }
  }

  Future<void> _pickAndUploadPhoto() async {
    if (_photoKeys.length >= 5) return;
    final picker = ImagePicker();
    final picked = await picker.pickImage(
      source: ImageSource.gallery,
      maxWidth: 1600,
      maxHeight: 1600,
      imageQuality: 85,
    );
    if (picked == null) return;

    setState(() {
      _uploadingPhoto = true;
      _error = null;
    });
    try {
      final bytes = await picked.readAsBytes();
      final fileName = picked.name.isNotEmpty ? picked.name : 'package.jpg';
      final contentType = lookupMimeType(fileName) ?? 'image/jpeg';
      final key = await ref
          .read(ordersWalletRepositoryProvider)
          .uploadPackagingPhoto(
            fileName: fileName,
            contentType: contentType,
            bytes: bytes,
          );
      if (mounted) {
        setState(() => _photoKeys.add(key));
      }
    } catch (e) {
      if (mounted) setState(() => _error = parseApiError(e));
    } finally {
      if (mounted) setState(() => _uploadingPhoto = false);
    }
  }

  Future<void> _submit() async {
    if (_selectedAddress == null) {
      setState(() => _error = 'Vui lòng chọn địa chỉ lấy hàng cho tài xế.');
      return;
    }
    if (_photoKeys.isEmpty) {
      setState(
        () => _error = 'Vui lòng tải lên ít nhất 1 ảnh đóng gói thiết bị.',
      );
      return;
    }

    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      await widget.onSubmit(
        _selectedAddress!.id,
        _photoKeys,
        _noteController.text.trim(),
      );
      if (mounted) Navigator.of(context).pop();
    } catch (e) {
      if (mounted) setState(() => _error = parseApiError(e));
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final addressesAsync = ref.watch(addressBookControllerProvider);
    final addresses = addressesAsync.value ?? const <UserAddress>[];
    final effectiveAddress =
        _selectedAddress ?? (addresses.isNotEmpty ? addresses.first : null);
    if (_selectedAddress == null && effectiveAddress != null) {
      _selectedAddress = effectiveAddress;
    }

    final bottomInset = MediaQuery.of(context).viewInsets.bottom;
    return Padding(
      padding: EdgeInsets.fromLTRB(20, 16, 20, bottomInset + 24),
      child: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              'Xác nhận giao hàng ${widget.orderCode}',
              style: AnalogTheme.editorialStyle(fontSize: 20),
            ),
            const SizedBox(height: 6),
            Text(
              'Chọn địa chỉ lấy máy và tải ảnh đóng gói chống sốc để tạo vận đơn giao tới người mua.',
              style: Theme.of(context).textTheme.bodySmall,
            ),
            const SizedBox(height: 14),
            if (_error != null) ...[
              _ErrorBanner(_error!),
              const SizedBox(height: 10),
            ],
            Material(
              color: AnalogColors.surface,
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(AnalogRadii.card),
                side: const BorderSide(color: AnalogColors.border),
              ),
              clipBehavior: Clip.antiAlias,
              child: InkWell(
                key: const Key('ship_pickup_address_picker'),
                onTap: _submitting ? null : _pickAddress,
                child: Padding(
                  padding: const EdgeInsets.all(14),
                  child: Row(
                    children: [
                      const Icon(
                        Icons.location_on_outlined,
                        color: AnalogColors.terracottaCta,
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: effectiveAddress != null
                            ? Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    '${effectiveAddress.recipientName} • ${effectiveAddress.recipientPhone}',
                                    style: Theme.of(
                                      context,
                                    ).textTheme.titleSmall,
                                  ),
                                  const SizedBox(height: 2),
                                  Text(
                                    effectiveAddress.fullAddress,
                                    style: Theme.of(
                                      context,
                                    ).textTheme.bodySmall,
                                  ),
                                ],
                              )
                            : const Text('Chọn hoặc thêm địa chỉ lấy hàng'),
                      ),
                      const Icon(
                        Icons.chevron_right_rounded,
                        color: AnalogColors.inkMuted,
                      ),
                    ],
                  ),
                ),
              ),
            ),
            const SizedBox(height: 12),
            Row(
              children: [
                Expanded(
                  child: Text(
                    'Ảnh đóng gói (${_photoKeys.length}/5)',
                    style: Theme.of(context).textTheme.titleSmall,
                  ),
                ),
                TextButton.icon(
                  key: const Key('ship_add_packaging_photo_btn'),
                  onPressed: (_uploadingPhoto || _submitting || _photoKeys.length >= 5)
                      ? null
                      : _pickAndUploadPhoto,
                  icon: _uploadingPhoto
                      ? const SizedBox(
                          width: 14,
                          height: 14,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        )
                      : const Icon(Icons.add_a_photo_outlined, size: 17),
                  label: const Text('Thêm ảnh'),
                ),
              ],
            ),
            if (_photoKeys.isNotEmpty)
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  for (int i = 0; i < _photoKeys.length; i++)
                    Chip(
                      label: Text('Ảnh đóng gói #${i + 1}'),
                      onDeleted: _submitting
                          ? null
                          : () => setState(() => _photoKeys.removeAt(i)),
                    ),
                ],
              ),
            const SizedBox(height: 12),
            TextFormField(
              key: const Key('ship_seller_note_field'),
              controller: _noteController,
              enabled: !_submitting,
              maxLength: 300,
              maxLines: 2,
              decoration: const InputDecoration(
                labelText: 'Lời dặn cho tài xế (tùy chọn)',
                hintText: 'Hàng máy ảnh cơ dễ vỡ, gọi trước 10 phút khi tới...',
              ),
            ),
            const SizedBox(height: 14),
            AnalogButton(
              key: const Key('confirm_ship_market_order_btn'),
              label: 'Xác nhận đóng gói & Giao hàng',
              fullWidth: true,
              size: AnalogButtonSize.lg,
              isLoading: _submitting,
              onPressed: (_submitting || _uploadingPhoto) ? null : _submit,
            ),
          ],
        ),
      ),
    );
  }
}

// ---------------------------------------------------------------------------
// 7. Nạp tiền vào Ví AnalogHub (VNPay WALLET_TOPUP)
// ---------------------------------------------------------------------------

Future<num?> showWalletTopupSheet(BuildContext context) {
  return showModalBottomSheet<num>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    builder: (_) => const _WalletTopupSheet(),
  );
}

class _WalletTopupSheet extends StatefulWidget {
  const _WalletTopupSheet();

  @override
  State<_WalletTopupSheet> createState() => _WalletTopupSheetState();
}

class _WalletTopupSheetState extends State<_WalletTopupSheet> {
  final _formKey = GlobalKey<FormState>();
  final _amountController = TextEditingController(text: '200000');

  static const _quickAmounts = [100000, 200000, 500000, 1000000];

  @override
  void dispose() {
    _amountController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final bottomInset = MediaQuery.of(context).viewInsets.bottom;
    return Padding(
      padding: EdgeInsets.fromLTRB(20, 16, 20, bottomInset + 24),
      child: SingleChildScrollView(
        child: Form(
          key: _formKey,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                'Nạp tiền vào Ví AnalogHub',
                style: AnalogTheme.editorialStyle(fontSize: 20),
              ),
              const SizedBox(height: 4),
              Text(
                'Nạp qua cổng VNPay QR, tiền cộng thẳng vào số dư khả dụng ngay khi xác thực.',
                style: Theme.of(context).textTheme.bodySmall,
              ),
              const SizedBox(height: 14),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  for (final preset in _quickAmounts)
                    ActionChip(
                      label: Text(formatVnd(preset)),
                      onPressed: () => _amountController.text = '$preset',
                    ),
                ],
              ),
              const SizedBox(height: 12),
              TextFormField(
                key: const Key('wallet_topup_amount_field'),
                controller: _amountController,
                keyboardType: TextInputType.number,
                decoration: const InputDecoration(
                  labelText: 'Số tiền muốn nạp (VNĐ)',
                  hintText: '200000',
                  helperText: 'Từ 10.000 ₫ đến 500.000.000 ₫',
                ),
                validator: (v) {
                  final parsed = num.tryParse(v?.trim() ?? '');
                  if (parsed == null || parsed < 10000 || parsed > 500000000) {
                    return 'Vui lòng nhập số tiền từ 10.000 ₫ đến 500.000.000 ₫.';
                  }
                  return null;
                },
              ),
              const SizedBox(height: 16),
              AnalogButton(
                key: const Key('wallet_topup_submit_btn'),
                label: 'Tiếp tục qua VNPay',
                fullWidth: true,
                size: AnalogButtonSize.lg,
                onPressed: () {
                  if (!(_formKey.currentState?.validate() ?? false)) return;
                  Navigator.of(
                    context,
                  ).pop(num.parse(_amountController.text.trim()));
                },
              ),
            ],
          ),
        ),
      ),
    );
  }
}

// ---------------------------------------------------------------------------
// 8. Rút tiền về tài khoản ngân hàng (POST /api/v1/payouts)
// ---------------------------------------------------------------------------

Future<void> showPayoutRequestSheet(
  BuildContext context, {
  required num availableBalanceVnd,
  required Future<void> Function({
    required num amountVnd,
    required String bankCode,
    required String bankAccountNo,
    required String bankAccountName,
  })
  onSubmit,
}) {
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    builder: (_) => _PayoutRequestSheet(
      availableBalanceVnd: availableBalanceVnd,
      onSubmit: onSubmit,
    ),
  );
}

class _PayoutRequestSheet extends StatefulWidget {
  const _PayoutRequestSheet({
    required this.availableBalanceVnd,
    required this.onSubmit,
  });

  final num availableBalanceVnd;
  final Future<void> Function({
    required num amountVnd,
    required String bankCode,
    required String bankAccountNo,
    required String bankAccountName,
  })
  onSubmit;

  @override
  State<_PayoutRequestSheet> createState() => _PayoutRequestSheetState();
}

class _PayoutRequestSheetState extends State<_PayoutRequestSheet> {
  final _formKey = GlobalKey<FormState>();
  late final TextEditingController _amountController;
  final _accountNoController = TextEditingController();
  final _accountNameController = TextEditingController();
  String _bankCode = bankOptions.first.code;
  String _normalizedPreview = '';
  bool _submitting = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    final suggested = widget.availableBalanceVnd >= 500000
        ? 500000
        : (widget.availableBalanceVnd >= 100000
              ? widget.availableBalanceVnd.round()
              : 100000);
    _amountController = TextEditingController(text: '$suggested');
  }

  @override
  void dispose() {
    _amountController.dispose();
    _accountNoController.dispose();
    _accountNameController.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!(_formKey.currentState?.validate() ?? false)) return;
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      await widget.onSubmit(
        amountVnd: num.parse(_amountController.text.trim()),
        bankCode: _bankCode,
        bankAccountNo: _accountNoController.text.replaceAll(RegExp(r'\s+'), ''),
        bankAccountName: _accountNameController.text,
      );
      if (mounted) Navigator.of(context).pop();
    } catch (e) {
      if (mounted) setState(() => _error = parseApiError(e));
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final bottomInset = MediaQuery.of(context).viewInsets.bottom;
    return Padding(
      padding: EdgeInsets.fromLTRB(20, 16, 20, bottomInset + 24),
      child: SingleChildScrollView(
        child: Form(
          key: _formKey,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                'Rút tiền về ngân hàng',
                style: AnalogTheme.editorialStyle(fontSize: 20),
              ),
              const SizedBox(height: 4),
              Text(
                'Số dư khả dụng hiện tại: ${formatVnd(widget.availableBalanceVnd)}',
                style: Theme.of(context).textTheme.bodySmall?.copyWith(
                  color: AnalogColors.sage,
                  fontWeight: FontWeight.w600,
                ),
              ),
              const SizedBox(height: 14),
              if (_error != null) ...[
                _ErrorBanner(_error!),
                const SizedBox(height: 10),
              ],
              TextFormField(
                key: const Key('payout_amount_field'),
                controller: _amountController,
                enabled: !_submitting,
                keyboardType: TextInputType.number,
                decoration: const InputDecoration(
                  labelText: 'Số tiền rút (VNĐ)',
                  helperText: 'Tối thiểu 100.000 ₫ — Tối đa 200.000.000 ₫',
                ),
                validator: (v) {
                  final amount = num.tryParse(v?.trim() ?? '');
                  if (amount == null || amount < 100000 || amount > 200000000) {
                    return 'Số tiền rút phải từ 100.000 ₫ đến 200.000.000 ₫.';
                  }
                  if (amount > widget.availableBalanceVnd) {
                    return 'Số dư khả dụng không đủ cho giao dịch này.';
                  }
                  return null;
                },
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<String>(
                key: ValueKey('payout_bank_$_bankCode'),
                initialValue: _bankCode,
                isExpanded: true,
                decoration: const InputDecoration(labelText: 'Ngân hàng nhận'),
                items: [
                  for (final bank in bankOptions)
                    DropdownMenuItem(
                      value: bank.code,
                      child: Text(bank.label, overflow: TextOverflow.ellipsis),
                    ),
                ],
                onChanged: _submitting
                    ? null
                    : (val) {
                        if (val != null) setState(() => _bankCode = val);
                      },
              ),
              const SizedBox(height: 12),
              TextFormField(
                key: const Key('payout_account_no_field'),
                controller: _accountNoController,
                enabled: !_submitting,
                keyboardType: TextInputType.number,
                decoration: const InputDecoration(
                  labelText: 'Số tài khoản ngân hàng',
                  hintText: '0123456789',
                ),
                validator: (v) {
                  final digits = (v ?? '').replaceAll(RegExp(r'\s+'), '');
                  if (!RegExp(r'^[0-9]{6,25}$').hasMatch(digits)) {
                    return 'Số tài khoản cần gồm 6 đến 25 chữ số.';
                  }
                  return null;
                },
              ),
              const SizedBox(height: 12),
              TextFormField(
                key: const Key('payout_account_name_field'),
                controller: _accountNameController,
                enabled: !_submitting,
                textCapitalization: TextCapitalization.characters,
                onChanged: (val) {
                  setState(
                    () => _normalizedPreview = normalizeBankAccountName(val),
                  );
                },
                decoration: InputDecoration(
                  labelText: 'Tên chủ tài khoản',
                  hintText: 'NGUYEN MINH QUAN',
                  helperText: _normalizedPreview.isNotEmpty
                      ? 'Sẽ gửi đối soát: $_normalizedPreview'
                      : 'Tự động chuẩn hóa IN HOA KHÔNG DẤU khi gửi',
                ),
                validator: (v) {
                  final normalized = normalizeBankAccountName(v ?? '');
                  if (normalized.length < 3 || normalized.length > 120) {
                    return 'Tên chủ tài khoản cần 3–120 ký tự chữ cái hợp lệ.';
                  }
                  return null;
                },
              ),
              const SizedBox(height: 16),
              AnalogButton(
                key: const Key('payout_submit_btn'),
                label: 'Gửi lệnh rút tiền',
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

class _ErrorBanner extends StatelessWidget {
  const _ErrorBanner(this.message);

  final String message;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(10),
      decoration: BoxDecoration(
        color: AnalogColors.brickBg,
        borderRadius: BorderRadius.circular(AnalogRadii.control),
      ),
      child: Text(
        message,
        style: Theme.of(
          context,
        ).textTheme.bodySmall?.copyWith(color: AnalogColors.brick),
      ),
    );
  }
}
