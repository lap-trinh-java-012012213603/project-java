import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../../core/network/api_envelope.dart';
import '../../../../core/router/app_routes.dart';
import '../../../../core/storage/auth_session.dart';
import '../../../../core/theme/analog_colors.dart';
import '../../../../core/theme/analog_theme.dart';
import '../../../../core/utils/formatters.dart';
import '../../../../core/utils/vn_locations.dart';
import '../../../../core/widgets/widgets.dart';
import '../../../auth_profile/presentation/controllers/auth_profile_controllers.dart';
import '../../../auth_profile/presentation/widgets/inline_address_sheet.dart';
import '../../../filmlab/models/filmlab_models.dart';
import '../../../orders_wallet/models/orders_wallet_models.dart';
import '../../../orders_wallet/presentation/controllers/orders_wallet_controllers.dart';
import '../../../orders_wallet/presentation/screens/vnpay_webview_screen.dart';
import '../../models/booking_models.dart';
import '../controllers/booking_controllers.dart';

/// Màn hình Đặt lịch Tráng, Quét & In ảnh 3 bước (`MOB-04`).
///
/// Thiết kế đồng bộ Stitch `ba85610ecb0941499f0914a45ad65521`:
/// - Bước 1: Cấu hình nhiều nhóm cuộn phim (dòng phim, Push/Pull, số lượng, lời dặn,
///   toggle Dịch vụ in ảnh 10×15 / 13×18 Matte/Glossy).
/// - Bước 2: Gửi phim & nhận phim âm bản (tự loại bỏ cặp lựa chọn mâu thuẫn),
///   chọn hoặc "+ Thêm địa chỉ mới" qua `InlineAddressSheet`.
/// - Bước 3: Thẻ Ví AnalogHub hiển thị Số dư khả dụng (đủ/thiếu tiền) & Cổng VNPay QR;
///   thanh tổng cộng cố định dưới đáy + VNPay WebView điều hướng thẳng sang Chi tiết đơn hàng.
class BookingWizardScreen extends ConsumerStatefulWidget {
  const BookingWizardScreen({super.key, required this.labSlugOrId});

  final String labSlugOrId;

  @override
  ConsumerState<BookingWizardScreen> createState() =>
      _BookingWizardScreenState();
}

class _BookingWizardScreenState extends ConsumerState<BookingWizardScreen> {
  bool _hydratedLab = false;

  void _ensureLabBound(LabDetailData detail) {
    if (_hydratedLab) return;
    _hydratedLab = true;
    Future.microtask(() {
      if (!mounted) return;
      final devPkgs = detail.packages.where((p) => !p.isPrintingPackage);
      final firstDevPkg = devPkgs.isNotEmpty ? devPkgs.first : null;
      ref
          .read(bookingWizardControllerProvider.notifier)
          .bindLab(detail.lab, defaultPackage: firstDevPkg);
    });
  }

  Future<void> _pickAddress(BookingWizardState state) async {
    final chosen = await showInlineAddressSheet(
      context,
      selectedAddressId: state.selectedAddress?.id,
    );
    if (chosen != null && mounted) {
      ref.read(bookingWizardControllerProvider.notifier).setAddress(chosen);
    }
  }

  Future<void> _handleConfirmAndPay(num availableWalletBalance) async {
    final session = ref.read(authSessionProvider);
    if (!session.isAuthenticated) {
      final from = Uri.encodeQueryComponent(
        AppRoutes.bookingWizardPath(widget.labSlugOrId),
      );
      context.push('${AppRoutes.login}?from=$from');
      return;
    }

    try {
      final outcome = await ref
          .read(bookingWizardControllerProvider.notifier)
          .submitOrderAndCheckout(
            availableWalletBalanceVnd: availableWalletBalance,
          );
      if (!mounted) return;

      if (outcome.gateway == BookingPaymentGateway.internalWallet) {
        ref.read(walletControllerProvider.notifier).load();
        ref.read(labOrdersControllerProvider.notifier).load();
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              'Đặt lịch & thanh toán đơn ${outcome.order.orderCode} bằng Ví thành công!',
            ),
          ),
        );
        context.go(AppRoutes.labOrderDetailPath(outcome.order.id));
        return;
      }

      // Thanh toán VNPay trên WebView, chặn callback và điều hướng thẳng Chi tiết Đơn hàng
      final checkoutUrl = outcome.checkout.checkoutUrl;
      if (checkoutUrl != null && checkoutUrl.isNotEmpty) {
        final paymentResult = await Navigator.of(context)
            .push<VnpayPaymentResult>(
              MaterialPageRoute(
                builder: (_) => VnpayWebViewScreen(
                  checkoutUrl: checkoutUrl,
                  txnCode: outcome.checkout.txnCode,
                  amountVnd: outcome.checkout.amountVnd,
                  title: 'Thanh toán đơn ${outcome.order.orderCode}',
                ),
              ),
            );
        if (!mounted) return;
        ref.read(labOrdersControllerProvider.notifier).load();
        if (paymentResult != null) {
          ScaffoldMessenger.of(
            context,
          ).showSnackBar(SnackBar(content: Text(paymentResult.message)));
        }
      }
      context.go(AppRoutes.labOrderDetailPath(outcome.order.id));
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(parseApiError(error))));
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final detailAsync = ref.watch(labDetailProvider(widget.labSlugOrId));
    final stocksAsync = ref.watch(filmStocksProvider);
    final wizardState = ref.watch(bookingWizardControllerProvider);
    final notifier = ref.read(bookingWizardControllerProvider.notifier);
    final walletState = ref.watch(walletControllerProvider);
    final addressesAsync = ref.watch(addressBookControllerProvider);

    final availableWallet = walletState.summary?.availableBalanceVnd ?? 0;

    // Tự chọn địa chỉ mặc định nếu người dùng đã lưu trong Sổ địa chỉ
    addressesAsync.whenData((list) {
      if (wizardState.selectedAddress == null && list.isNotEmpty) {
        final defaults = list.where((a) => a.isDefault);
        final defaultAddr = defaults.isNotEmpty ? defaults.first : list.first;
        Future.microtask(() {
          if (!mounted) return;
          if (ref.read(bookingWizardControllerProvider).selectedAddress ==
              null) {
            notifier.setAddress(defaultAddr);
          }
        });
      }
    });

    return detailAsync.when(
      loading: () => const Scaffold(
        body: Center(
          child: CircularProgressIndicator(color: AnalogColors.terracottaCta),
        ),
      ),
      error: (error, _) => Scaffold(
        appBar: AppBar(title: const Text('Đặt lịch tráng phim')),
        body: Padding(
          padding: const EdgeInsets.all(20),
          child: ErrorRetryView(
            message: parseApiError(error),
            onRetry: () =>
                ref.invalidate(labDetailProvider(widget.labSlugOrId)),
          ),
        ),
      ),
      data: (detail) {
        _ensureLabBound(detail);
        final filmStocks = stocksAsync.asData?.value ?? const <FilmStockItem>[];

        return Scaffold(
          backgroundColor: AnalogColors.canvas,
          appBar: AppBar(
            title: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text('Đặt lịch tráng phim'),
                Text(
                  detail.lab.name,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: Theme.of(context).textTheme.bodySmall,
                ),
              ],
            ),
          ),
          body: Column(
            children: [
              // 3-Step Header Bar
              _BookingStepHeader(
                currentStep: wizardState.currentStep,
                onTapStep: (step) => notifier.goToStep(
                  step,
                  availableWalletBalanceVnd: availableWallet,
                ),
              ),
              if (wizardState.errorMessage != null)
                Container(
                  width: double.infinity,
                  margin: const EdgeInsets.fromLTRB(16, 10, 16, 0),
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(
                    color: AnalogColors.brickBg,
                    borderRadius: BorderRadius.circular(AnalogRadii.control),
                    border: Border.all(
                      color: AnalogColors.brick.withValues(alpha: 0.25),
                    ),
                  ),
                  child: Text(
                    wizardState.errorMessage!,
                    style: Theme.of(
                      context,
                    ).textTheme.bodySmall?.copyWith(color: AnalogColors.brick),
                  ),
                ),

              // Step Body
              Expanded(
                child: ListView(
                  padding: const EdgeInsets.fromLTRB(16, 14, 16, 24),
                  children: [
                    if (wizardState.currentStep == 0)
                      _Step1RollConfiguration(
                        detail: detail,
                        state: wizardState,
                        filmStocks: filmStocks,
                        notifier: notifier,
                      )
                    else if (wizardState.currentStep == 1)
                      _Step2FulfillmentAndAddress(
                        state: wizardState,
                        notifier: notifier,
                        onOpenAddressSheet: () => _pickAddress(wizardState),
                      )
                    else
                      _Step3PaymentReview(
                        state: wizardState,
                        availableWalletBalanceVnd: availableWallet,
                        notifier: notifier,
                        onTopUpWallet: () => context.push(
                          AppRoutes.ordersWalletTabPath('wallet'),
                        ),
                      ),
                  ],
                ),
              ),

              // Sticky Bottom Total & Action Bar
              SafeArea(
                top: false,
                child: Container(
                  padding: const EdgeInsets.fromLTRB(16, 12, 16, 14),
                  decoration: const BoxDecoration(
                    color: AnalogColors.canvas,
                    border: Border(top: BorderSide(color: AnalogColors.border)),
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
                              'Tổng cộng (${wizardState.totalRolls} cuộn)',
                              style: Theme.of(context).textTheme.bodySmall,
                            ),
                            Text(
                              formatVnd(wizardState.totalAmountVnd),
                              key: const Key('booking_total_amount_text'),
                              style: Theme.of(context).textTheme.titleLarge
                                  ?.copyWith(
                                    color: AnalogColors.terracottaCta,
                                    fontWeight: FontWeight.w700,
                                    fontFeatures: const [
                                      FontFeature.tabularFigures(),
                                    ],
                                  ),
                            ),
                          ],
                        ),
                      ),
                      if (wizardState.currentStep > 0) ...[
                        AnalogButton(
                          label: 'Quay lại',
                          variant: AnalogButtonVariant.outline,
                          size: AnalogButtonSize.md,
                          onPressed: wizardState.isSubmitting
                              ? null
                              : () => notifier.goToStep(
                                  wizardState.currentStep - 1,
                                  availableWalletBalanceVnd: availableWallet,
                                ),
                        ),
                        const SizedBox(width: 8),
                      ],
                      AnalogButton(
                        key: const Key('booking_primary_action_btn'),
                        label: wizardState.currentStep < 2
                            ? 'Tiếp tục'
                            : 'Xác nhận & Thanh toán',
                        isLoading: wizardState.isSubmitting,
                        onPressed: wizardState.isSubmitting
                            ? null
                            : () {
                                if (wizardState.currentStep < 2) {
                                  notifier.tryAdvanceStep(
                                    availableWalletBalanceVnd: availableWallet,
                                  );
                                } else {
                                  _handleConfirmAndPay(availableWallet);
                                }
                              },
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ),
        );
      },
    );
  }
}

class _BookingStepHeader extends StatelessWidget {
  const _BookingStepHeader({
    required this.currentStep,
    required this.onTapStep,
  });

  final int currentStep;
  final ValueChanged<int> onTapStep;

  static const List<String> _labels = [
    '1. Cuộn phim',
    '2. Giao nhận',
    '3. Thanh toán',
  ];

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      decoration: const BoxDecoration(
        color: AnalogColors.surface,
        border: Border(bottom: BorderSide(color: AnalogColors.border)),
      ),
      child: Row(
        children: [
          for (int i = 0; i < _labels.length; i++) ...[
            if (i > 0) const SizedBox(width: 6),
            Expanded(
              child: InkWell(
                key: Key('booking_step_tab_$i'),
                borderRadius: BorderRadius.circular(AnalogRadii.pill),
                onTap: () => onTapStep(i),
                child: AnimatedContainer(
                  duration: const Duration(milliseconds: 140),
                  padding: const EdgeInsets.symmetric(vertical: 7),
                  alignment: Alignment.center,
                  decoration: BoxDecoration(
                    color: i == currentStep
                        ? AnalogColors.terracottaCta
                        : (i < currentStep
                              ? AnalogColors.sageBg
                              : AnalogColors.canvas),
                    borderRadius: BorderRadius.circular(AnalogRadii.pill),
                    border: Border.all(
                      color: i == currentStep
                          ? AnalogColors.terracottaCta
                          : (i < currentStep
                                ? AnalogColors.sage.withValues(alpha: 0.3)
                                : AnalogColors.border),
                    ),
                  ),
                  child: Text(
                    _labels[i],
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: Theme.of(context).textTheme.labelSmall?.copyWith(
                      color: i == currentStep
                          ? Colors.white
                          : (i < currentStep
                                ? AnalogColors.sage
                                : AnalogColors.inkSecondary),
                      fontWeight: FontWeight.w600,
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

class _Step1RollConfiguration extends StatelessWidget {
  const _Step1RollConfiguration({
    required this.detail,
    required this.state,
    required this.filmStocks,
    required this.notifier,
  });

  final LabDetailData detail;
  final BookingWizardState state;
  final List<FilmStockItem> filmStocks;
  final BookingWizardController notifier;

  @override
  Widget build(BuildContext context) {
    final selectablePackages = detail.packages
        .where((p) => !p.isPrintingPackage)
        .toList();

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          'Cấu hình từng nhóm cuộn phim',
          style: AnalogTheme.editorialStyle(
            fontSize: 20,
            fontWeight: FontWeight.w600,
          ),
        ),
        const SizedBox(height: 4),
        Text(
          'Chọn dòng phim, yêu cầu Push/Pull và tùy chọn in ảnh giấy cho mỗi nhóm cuộn.',
          style: Theme.of(context).textTheme.bodySmall,
        ),
        const SizedBox(height: 14),
        if (state.items.isEmpty)
          EmptyStateView(
            icon: Icons.camera_roll_outlined,
            title: 'Chưa có nhóm cuộn phim nào',
            description: 'Hãy chọn ít nhất 1 gói tráng & quét phim bên dưới.',
          )
        else
          for (final item in state.items) ...[
            _RollGroupEditorCard(
              item: item,
              filmStocks: filmStocks,
              onRemove: () => notifier.removeGroup(item.localId),
              onUpdate: (updater) => notifier.updateGroup(item.localId, updater),
            ),
            const SizedBox(height: 12),
          ],
        if (selectablePackages.isNotEmpty) ...[
          const SizedBox(height: 4),
          AnalogButton(
            key: const Key('booking_add_roll_group_btn'),
            label: '+ Thêm nhóm cuộn phim khác',
            variant: AnalogButtonVariant.outline,
            fullWidth: true,
            onPressed: () {
              showModalBottomSheet<void>(
                context: context,
                builder: (sheetCtx) => SafeArea(
                  child: ListView(
                    shrinkWrap: true,
                    padding: const EdgeInsets.all(16),
                    children: [
                      Text(
                        'Chọn gói tráng & quét',
                        style: AnalogTheme.editorialStyle(
                          fontSize: 18,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                      const SizedBox(height: 10),
                      for (final pkg in selectablePackages)
                        ListTile(
                          contentPadding: EdgeInsets.zero,
                          title: Text(pkg.name),
                          subtitle: Text(
                            '${formatProcessLabel(pkg.processType)} · ${formatScanResolutionLabel(pkg.scanResolution)}',
                          ),
                          trailing: Text(
                            formatVnd(pkg.unitPriceVnd),
                            style: const TextStyle(
                              color: AnalogColors.terracottaCta,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                          onTap: () {
                            notifier.addDuplicateGroup(pkg);
                            Navigator.of(sheetCtx).pop();
                          },
                        ),
                    ],
                  ),
                ),
              );
            },
          ),
        ],
      ],
    );
  }
}

class _RollGroupEditorCard extends StatelessWidget {
  const _RollGroupEditorCard({
    required this.item,
    required this.filmStocks,
    required this.onRemove,
    required this.onUpdate,
  });

  final BookingRollGroupItem item;
  final List<FilmStockItem> filmStocks;
  final VoidCallback onRemove;
  final void Function(BookingRollGroupItem Function(BookingRollGroupItem))
  onUpdate;

  static const List<int> _pushPullValues = [-1, 0, 1, 2, 3];

  @override
  Widget build(BuildContext context) {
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
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      item.servicePackage.name,
                      style: Theme.of(context).textTheme.titleSmall,
                    ),
                    const SizedBox(height: 2),
                    Text(
                      '${formatVnd(item.servicePackage.unitPriceVnd)} / cuộn · ${formatProcessLabel(item.servicePackage.processType)}',
                      style: Theme.of(context).textTheme.bodySmall,
                    ),
                  ],
                ),
              ),
              IconButton(
                tooltip: 'Xóa nhóm cuộn',
                onPressed: onRemove,
                icon: const Icon(
                  Icons.delete_outline_rounded,
                  size: 19,
                  color: AnalogColors.inkMuted,
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),

          // Số lượng cuộn
          Row(
            children: [
              Text('Số lượng cuộn', style: Theme.of(context).textTheme.labelMedium),
              const Spacer(),
              IconButton(
                key: Key('roll_qty_dec_${item.localId}'),
                onPressed: item.rollQuantity > 1
                    ? () => onUpdate(
                        (c) => c.copyWith(rollQuantity: c.rollQuantity - 1),
                      )
                    : null,
                icon: const Icon(Icons.remove_circle_outline_rounded),
              ),
              Text(
                '${item.rollQuantity}',
                style: Theme.of(context).textTheme.titleMedium,
              ),
              IconButton(
                key: Key('roll_qty_inc_${item.localId}'),
                onPressed: () => onUpdate(
                  (c) => c.copyWith(rollQuantity: c.rollQuantity + 1),
                ),
                icon: const Icon(
                  Icons.add_circle_outline_rounded,
                  color: AnalogColors.terracottaCta,
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),

          // Chọn dòng phim (FilmStockCatalog)
          DropdownButtonFormField<String?>(
            key: ValueKey('film_stock_${item.localId}_${item.filmStockId}'),
            initialValue: filmStocks.any((s) => s.id == item.filmStockId)
                ? item.filmStockId
                : null,
            isExpanded: true,
            decoration: const InputDecoration(
              labelText: 'Dòng phim (tùy chọn)',
              hintText: 'Chọn dòng phim để Lab chỉnh màu chuẩn nhất',
            ),
            items: [
              const DropdownMenuItem<String?>(
                value: null,
                child: Text('Để Lab nhận diện trực tiếp trên vỏ phim'),
              ),
              for (final stock in filmStocks)
                DropdownMenuItem<String?>(
                  value: stock.id,
                  child: Text(
                    stock.displayLabel,
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
            ],
            onChanged: (val) {
              if (val == null) {
                onUpdate((c) => c.copyWith(clearFilmStock: true));
              } else {
                final matches = filmStocks.where((s) => s.id == val);
                final found = matches.isNotEmpty ? matches.first : null;
                onUpdate(
                  (c) => c.copyWith(
                    filmStockId: val,
                    filmStockLabel: found?.displayLabel,
                  ),
                );
              }
            },
          ),
          const SizedBox(height: 12),

          // Push / Pull stops
          Text('Push / Pull độ sáng', style: Theme.of(context).textTheme.labelMedium),
          const SizedBox(height: 6),
          Wrap(
            spacing: 6,
            children: [
              for (final stop in _pushPullValues)
                ChoiceChip(
                  label: Text(
                    stop == 0
                        ? 'Tiêu chuẩn (0)'
                        : (stop > 0 ? 'Push +$stop' : 'Pull $stop'),
                  ),
                  selected: item.pushPullStops == stop,
                  onSelected: (_) =>
                      onUpdate((c) => c.copyWith(pushPullStops: stop)),
                ),
            ],
          ),
          const SizedBox(height: 12),

          // Lời dặn cho Lab
          TextFormField(
            initialValue: item.specialInstructions,
            onChanged: (val) =>
                onUpdate((c) => c.copyWith(specialInstructions: val)),
            decoration: const InputDecoration(
              labelText: 'Lời dặn cho kỹ thuật viên buồng tối',
              hintText: 'Ví dụ: ưu tiên tông màu ấm, giữ hạt tự nhiên...',
            ),
          ),
          const SizedBox(height: 12),

          // Toggle Dịch vụ In ảnh (10x15 / 13x18 Matte / Glossy)
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: AnalogColors.canvas,
              borderRadius: BorderRadius.circular(AnalogRadii.control),
              border: Border.all(
                color: item.printOptions.enabled
                    ? AnalogColors.terracottaAccent
                    : AnalogColors.border,
              ),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                SwitchListTile.adaptive(
                  key: Key('printing_addon_switch_${item.localId}'),
                  contentPadding: EdgeInsets.zero,
                  activeThumbColor: AnalogColors.terracottaCta,
                  title: Text(
                    'Thêm dịch vụ in ảnh giấy',
                    style: Theme.of(context).textTheme.titleSmall,
                  ),
                  subtitle: Text(
                    item.printOptions.enabled
                        ? '+${formatVnd(item.printOptions.feePerRollVnd)} / cuộn'
                        : 'In bộ ảnh 10×15 hoặc 13×18 giấy Matte / Glossy',
                    style: Theme.of(context).textTheme.bodySmall,
                  ),
                  value: item.printOptions.enabled,
                  onChanged: (enabled) => onUpdate(
                    (c) => c.copyWith(
                      printOptions: c.printOptions.copyWith(enabled: enabled),
                    ),
                  ),
                ),
                if (item.printOptions.enabled) ...[
                  const SizedBox(height: 8),
                  Row(
                    children: [
                      for (final size in PrintPaperSize.values) ...[
                        Expanded(
                          child: ChoiceChip(
                            label: Text(
                              '${size.label} (${formatCompactVnd(size.pricePerSetVnd)})',
                            ),
                            selected: item.printOptions.paperSize == size,
                            onSelected: (_) => onUpdate(
                              (c) => c.copyWith(
                                printOptions: c.printOptions.copyWith(
                                  paperSize: size,
                                ),
                              ),
                            ),
                          ),
                        ),
                        if (size == PrintPaperSize.size10x15)
                          const SizedBox(width: 8),
                      ],
                    ],
                  ),
                  const SizedBox(height: 8),
                  Row(
                    children: [
                      for (final finish in PrintPaperFinish.values) ...[
                        Expanded(
                          child: ChoiceChip(
                            label: Text(finish.label),
                            selected: item.printOptions.finish == finish,
                            onSelected: (_) => onUpdate(
                              (c) => c.copyWith(
                                printOptions: c.printOptions.copyWith(
                                  finish: finish,
                                ),
                              ),
                            ),
                          ),
                        ),
                        if (finish == PrintPaperFinish.matte)
                          const SizedBox(width: 8),
                      ],
                    ],
                  ),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _Step2FulfillmentAndAddress extends StatelessWidget {
  const _Step2FulfillmentAndAddress({
    required this.state,
    required this.notifier,
    required this.onOpenAddressSheet,
  });

  final BookingWizardState state;
  final BookingWizardController notifier;
  final VoidCallback onOpenAddressSheet;

  @override
  Widget build(BuildContext context) {
    final allowedPolicies = allowedNegativePoliciesFor(state.fulfillmentOut);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          'Cách gửi phim tới Lab',
          style: AnalogTheme.editorialStyle(
            fontSize: 19,
            fontWeight: FontWeight.w600,
          ),
        ),
        const SizedBox(height: 10),
        for (final opt in FulfillmentInOption.values) ...[
          _SelectableOptionTile(
            key: Key('fulfillment_in_${opt.wireValue}'),
            title: opt.title,
            subtitle: opt.subtitle,
            selected: state.fulfillmentIn == opt,
            onTap: () => notifier.setFulfillmentIn(opt),
          ),
          const SizedBox(height: 8),
        ],
        const SizedBox(height: 14),
        Text(
          'Cách nhận lại phim âm bản',
          style: AnalogTheme.editorialStyle(
            fontSize: 19,
            fontWeight: FontWeight.w600,
          ),
        ),
        const SizedBox(height: 10),
        for (final opt in FulfillmentOutOption.values) ...[
          _SelectableOptionTile(
            key: Key('fulfillment_out_${opt.wireValue}'),
            title: opt.title,
            subtitle: opt.subtitle,
            selected: state.fulfillmentOut == opt,
            onTap: () => notifier.setFulfillmentOut(opt),
          ),
          const SizedBox(height: 8),
        ],
        const SizedBox(height: 14),
        Text(
          'Chính sách bảo quản phim gốc',
          style: AnalogTheme.editorialStyle(
            fontSize: 18,
            fontWeight: FontWeight.w600,
          ),
        ),
        const SizedBox(height: 8),
        for (final policy in allowedPolicies) ...[
          _SelectableOptionTile(
            key: Key('negative_policy_${policy.wireValue}'),
            title: policy.label,
            selected: state.negativePolicy == policy,
            onTap: () => notifier.setNegativePolicy(policy),
          ),
          const SizedBox(height: 8),
        ],
        if (state.needsAddress) ...[
          const SizedBox(height: 14),
          Row(
            children: [
              Expanded(
                child: Text(
                  'Địa chỉ lấy / trả phim',
                  style: AnalogTheme.editorialStyle(
                    fontSize: 18,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ),
              TextButton.icon(
                key: const Key('booking_add_or_change_address_btn'),
                onPressed: onOpenAddressSheet,
                icon: const Icon(Icons.add_location_alt_outlined, size: 18),
                label: Text(
                  state.selectedAddress == null
                      ? '+ Thêm địa chỉ mới'
                      : 'Đổi địa chỉ',
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          if (state.selectedAddress != null)
            Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: AnalogColors.terracottaSubtle,
                borderRadius: BorderRadius.circular(AnalogRadii.card),
                border: Border.all(color: AnalogColors.terracottaCta),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    '${state.selectedAddress!.recipientName} • ${state.selectedAddress!.recipientPhone}',
                    style: Theme.of(context).textTheme.titleSmall,
                  ),
                  const SizedBox(height: 4),
                  Text(state.selectedAddress!.fullAddress),
                  Text(
                    formatLocationArea(
                      provinceCode: state.selectedAddress!.provinceCode,
                      districtCode: state.selectedAddress!.districtCode,
                      wardCode: state.selectedAddress!.wardCode,
                    ),
                    style: Theme.of(context).textTheme.bodySmall,
                  ),
                ],
              ),
            )
          else
            Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: AnalogColors.amberBg,
                borderRadius: BorderRadius.circular(AnalogRadii.card),
                border: Border.all(
                  color: AnalogColors.amber.withValues(alpha: 0.3),
                ),
              ),
              child: Row(
                children: [
                  const Icon(
                    Icons.location_off_outlined,
                    color: AnalogColors.amber,
                  ),
                  const SizedBox(width: 10),
                  const Expanded(
                    child: Text(
                      'Bạn cần chọn hoặc thêm địa chỉ nhận & trả cuộn phim để Shipper đến hỗ trợ.',
                    ),
                  ),
                ],
              ),
            ),
        ],
      ],
    );
  }
}

class _Step3PaymentReview extends StatelessWidget {
  const _Step3PaymentReview({
    required this.state,
    required this.availableWalletBalanceVnd,
    required this.notifier,
    required this.onTopUpWallet,
  });

  final BookingWizardState state;
  final num availableWalletBalanceVnd;
  final BookingWizardController notifier;
  final VoidCallback onTopUpWallet;

  @override
  Widget build(BuildContext context) {
    final walletEnough = availableWalletBalanceVnd >= state.totalAmountVnd;
    final shortfall = state.totalAmountVnd - availableWalletBalanceVnd;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          'Phương thức thanh toán',
          style: AnalogTheme.editorialStyle(
            fontSize: 20,
            fontWeight: FontWeight.w600,
          ),
        ),
        const SizedBox(height: 12),

        // Thẻ Ví AnalogHub hiển thị trực tiếp số dư khả dụng
        InkWell(
          key: const Key('payment_gateway_wallet_card'),
          borderRadius: BorderRadius.circular(AnalogRadii.card),
          onTap: () =>
              notifier.setPaymentGateway(BookingPaymentGateway.internalWallet),
          child: Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: state.paymentGateway == BookingPaymentGateway.internalWallet
                  ? AnalogColors.terracottaSubtle
                  : AnalogColors.canvas,
              borderRadius: BorderRadius.circular(AnalogRadii.card),
              border: Border.all(
                color:
                    state.paymentGateway == BookingPaymentGateway.internalWallet
                    ? AnalogColors.terracottaCta
                    : AnalogColors.border,
                width:
                    state.paymentGateway == BookingPaymentGateway.internalWallet
                    ? 1.5
                    : 1,
              ),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    const Icon(
                      Icons.account_balance_wallet_outlined,
                      color: AnalogColors.terracottaCta,
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'Ví AnalogHub',
                            style: Theme.of(context).textTheme.titleSmall,
                          ),
                          Text(
                            'Số dư khả dụng: ${formatVnd(availableWalletBalanceVnd)}',
                            style: Theme.of(context).textTheme.bodySmall
                                ?.copyWith(
                                  color: AnalogColors.ink,
                                  fontWeight: FontWeight.w600,
                                ),
                          ),
                        ],
                      ),
                    ),
                    AnalogBadge(
                      label: walletEnough
                          ? 'Đủ số dư'
                          : 'Thiếu ${formatCompactVnd(shortfall)}',
                      variant: walletEnough
                          ? AnalogBadgeVariant.sage
                          : AnalogBadgeVariant.amber,
                      compact: true,
                    ),
                  ],
                ),
                if (!walletEnough) ...[
                  const SizedBox(height: 8),
                  Align(
                    alignment: Alignment.centerRight,
                    child: TextButton(
                      onPressed: onTopUpWallet,
                      child: const Text('Nạp thêm vào Ví →'),
                    ),
                  ),
                ],
              ],
            ),
          ),
        ),
        const SizedBox(height: 10),

        // Thẻ Cổng VNPay QR
        _SelectableOptionTile(
          key: const Key('payment_gateway_vnpay_card'),
          title: 'Cổng thanh toán VNPay QR',
          subtitle:
              'Quét mã QR ngân hàng / thẻ ATM nội địa — xác nhận tự động ngay trên ứng dụng',
          selected: state.paymentGateway == BookingPaymentGateway.vnpay,
          onTap: () => notifier.setPaymentGateway(BookingPaymentGateway.vnpay),
        ),
        const SizedBox(height: 18),

        // Bảng tóm tắt chi phí minh bạch
        Container(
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
                'Tóm tắt đơn tráng phim',
                style: Theme.of(context).textTheme.titleSmall,
              ),
              const SizedBox(height: 10),
              _PriceSummaryRow(
                label: 'Tráng & quét (${state.totalRolls} cuộn)',
                value: formatVnd(state.baseSubtotalVnd),
              ),
              if (state.printAddonVnd > 0) ...[
                const SizedBox(height: 6),
                _PriceSummaryRow(
                  label: 'Dịch vụ in ảnh giấy',
                  value: formatVnd(state.printAddonVnd),
                ),
              ],
              const SizedBox(height: 6),
              _PriceSummaryRow(
                label: 'Phí giao nhận cuộn phim',
                value: formatVnd(state.deliveryFeeVnd, freeLabel: 'Miễn phí'),
              ),
              const Divider(height: 20),
              _PriceSummaryRow(
                label: 'Tổng thanh toán',
                value: formatVnd(state.totalAmountVnd),
                isTotal: true,
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class _SelectableOptionTile extends StatelessWidget {
  const _SelectableOptionTile({
    super.key,
    required this.title,
    this.subtitle,
    required this.selected,
    required this.onTap,
  });

  final String title;
  final String? subtitle;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: selected ? AnalogColors.terracottaSubtle : AnalogColors.canvas,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(AnalogRadii.card),
        side: BorderSide(
          color: selected ? AnalogColors.terracottaCta : AnalogColors.border,
          width: selected ? 1.5 : 1,
        ),
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Row(
            children: [
              Icon(
                selected
                    ? Icons.radio_button_checked_rounded
                    : Icons.radio_button_off_rounded,
                size: 20,
                color: selected
                    ? AnalogColors.terracottaCta
                    : AnalogColors.inkMuted,
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(title, style: Theme.of(context).textTheme.titleSmall),
                    if (subtitle != null) ...[
                      const SizedBox(height: 2),
                      Text(
                        subtitle!,
                        style: Theme.of(context).textTheme.bodySmall,
                      ),
                    ],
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

class _PriceSummaryRow extends StatelessWidget {
  const _PriceSummaryRow({
    required this.label,
    required this.value,
    this.isTotal = false,
  });

  final String label;
  final String value;
  final bool isTotal;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Expanded(
          child: Text(
            label,
            style: isTotal
                ? Theme.of(context).textTheme.titleSmall
                : Theme.of(context).textTheme.bodySmall,
          ),
        ),
        Text(
          value,
          style: isTotal
              ? Theme.of(context).textTheme.titleMedium?.copyWith(
                  color: AnalogColors.terracottaCta,
                  fontWeight: FontWeight.w700,
                )
              : Theme.of(context).textTheme.bodyMedium?.copyWith(
                  color: AnalogColors.ink,
                  fontWeight: FontWeight.w500,
                ),
        ),
      ],
    );
  }
}
