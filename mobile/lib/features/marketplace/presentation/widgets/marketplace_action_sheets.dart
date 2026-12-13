import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../../../core/network/api_envelope.dart';
import '../../../../core/theme/analog_colors.dart';
import '../../../../core/theme/analog_theme.dart';
import '../../../../core/utils/formatters.dart';
import '../../../../core/utils/vn_locations.dart';
import '../../../../core/widgets/widgets.dart';
import '../../../auth_profile/models/auth_profile_models.dart';
import '../../../auth_profile/presentation/controllers/auth_profile_controllers.dart';
import '../../../auth_profile/presentation/widgets/inline_address_sheet.dart';
import '../../../orders_wallet/data/orders_wallet_repository.dart';
import '../../../orders_wallet/models/orders_wallet_models.dart';
import '../../../orders_wallet/presentation/controllers/orders_wallet_controllers.dart';
import '../../../orders_wallet/presentation/screens/vnpay_webview_screen.dart';
import '../../data/marketplace_repository.dart';
import '../../models/marketplace_models.dart';

/// Mở Bottom Sheet lọc nâng cao Chợ máy ảnh C2C.
Future<ListingSearchFilter?> showMarketplaceFilterSheet(
  BuildContext context, {
  required ListingSearchFilter currentFilter,
}) {
  return showModalBottomSheet<ListingSearchFilter>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    builder: (_) => _MarketplaceFilterSheet(initialFilter: currentFilter),
  );
}

/// Mở Bottom Sheet Trả giá / Đổi máy (sinh `OFFER_CARD` trong hội thoại).
Future<OfferCreatedResult?> showMarketplaceOfferSheet(
  BuildContext context, {
  required ListingDetail listing,
}) {
  return showModalBottomSheet<OfferCreatedResult>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    builder: (_) => _MarketplaceOfferSheet(listing: listing),
  );
}

/// Mở Bottom Sheet Mua ngay bảo vệ Escrow 72h:
/// chọn địa chỉ `InlineAddressSheet`, đơn vị vận chuyển, hiển thị minh bạch
/// **Giá máy + Phí ship = Tổng thanh toán + Số dư ví** và thanh toán qua Ví / VNPay.
Future<MarketOrderCreated?> showMarketplaceBuyNowSheet(
  BuildContext context, {
  required ListingDetail listing,
  String? acceptedOfferId,
  num? agreedPriceOverrideVnd,
}) {
  return showModalBottomSheet<MarketOrderCreated>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    builder: (_) => _MarketplaceBuyNowSheet(
      listing: listing,
      acceptedOfferId: acceptedOfferId,
      agreedPriceOverrideVnd: agreedPriceOverrideVnd,
    ),
  );
}

/// Mở Bottom Sheet báo cáo tin đăng vi phạm (`POST /api/v1/community/reports`).
Future<bool?> showReportListingSheet(
  BuildContext context, {
  required String listingId,
  required String listingTitle,
}) {
  return showModalBottomSheet<bool>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    builder: (_) => _ReportListingSheet(
      listingId: listingId,
      listingTitle: listingTitle,
    ),
  );
}

// =============================================================================
// 1. Advanced Filter Sheet
// =============================================================================

class _MarketplaceFilterSheet extends StatefulWidget {
  const _MarketplaceFilterSheet({required this.initialFilter});

  final ListingSearchFilter initialFilter;

  @override
  State<_MarketplaceFilterSheet> createState() =>
      _MarketplaceFilterSheetState();
}

class _MarketplaceFilterSheetState extends State<_MarketplaceFilterSheet> {
  late final TextEditingController _minPriceCtrl;
  late final TextEditingController _maxPriceCtrl;
  String? _conditionGrade;
  String? _provinceCode;
  late bool _allowSwapOnly;
  late ListingSortOption _sortBy;

  static const List<(String, String)> _conditionChoices = [
    ('MINT', 'Sưu tầm như mới (99%)'),
    ('NEAR_MINT', 'Rất đẹp (97–98%)'),
    ('EXCELLENT', 'Ngoại hình đẹp (93–95%)'),
    ('VERY_GOOD', 'Hoạt động hoàn hảo (90%)'),
    ('GOOD', 'Hoạt động ổn định'),
  ];

  @override
  void initState() {
    super.initState();
    final f = widget.initialFilter;
    _minPriceCtrl = TextEditingController(
      text: f.minPriceVnd != null ? f.minPriceVnd!.round().toString() : '',
    );
    _maxPriceCtrl = TextEditingController(
      text: f.maxPriceVnd != null ? f.maxPriceVnd!.round().toString() : '',
    );
    _conditionGrade = f.conditionGrade;
    _provinceCode = f.provinceCode;
    _allowSwapOnly = f.allowSwapOnly;
    _sortBy = f.sortBy;
  }

  @override
  void dispose() {
    _minPriceCtrl.dispose();
    _maxPriceCtrl.dispose();
    super.dispose();
  }

  void _applyPricePreset(int? minVnd, int? maxVnd) {
    setState(() {
      _minPriceCtrl.text = minVnd != null ? '$minVnd' : '';
      _maxPriceCtrl.text = maxVnd != null ? '$maxVnd' : '';
    });
  }

  void _submit() {
    final minVal = int.tryParse(_minPriceCtrl.text.replaceAll('.', '').trim());
    final maxVal = int.tryParse(_maxPriceCtrl.text.replaceAll('.', '').trim());

    final next = ListingSearchFilter(
      query: widget.initialFilter.query,
      category: widget.initialFilter.category,
      conditionGrade: _conditionGrade,
      minPriceVnd: minVal,
      maxPriceVnd: maxVal,
      provinceCode: _provinceCode,
      allowSwapOnly: _allowSwapOnly,
      sortBy: _sortBy,
    );
    Navigator.of(context).pop(next);
  }

  @override
  Widget build(BuildContext context) {
    final bottomInset = MediaQuery.of(context).viewInsets.bottom;

    return SingleChildScrollView(
      padding: EdgeInsets.fromLTRB(20, 18, 20, bottomInset + 24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        mainAxisSize: MainAxisSize.min,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  'Bộ lọc thiết bị nâng cao',
                  style: AnalogTheme.editorialStyle(fontSize: 20),
                ),
              ),
              TextButton(
                onPressed: () =>
                    Navigator.of(context).pop(const ListingSearchFilter()),
                child: const Text('Đặt lại'),
              ),
            ],
          ),
          const SizedBox(height: 14),
          Text(
            'Sắp xếp theo',
            style: Theme.of(context).textTheme.titleSmall,
          ),
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final opt in ListingSortOption.values)
                ChoiceChip(
                  label: Text(opt.label),
                  selected: _sortBy == opt,
                  selectedColor: AnalogColors.terracottaSubtle,
                  onSelected: (_) => setState(() => _sortBy = opt),
                ),
            ],
          ),
          const SizedBox(height: 16),
          Text(
            'Khoảng giá (VND)',
            style: Theme.of(context).textTheme.titleSmall,
          ),
          const SizedBox(height: 8),
          Row(
            children: [
              Expanded(
                child: TextField(
                  key: const Key('market_filter_min_price'),
                  controller: _minPriceCtrl,
                  keyboardType: TextInputType.number,
                  decoration: const InputDecoration(
                    labelText: 'Từ (₫)',
                    hintText: '1000000',
                  ),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: TextField(
                  key: const Key('market_filter_max_price'),
                  controller: _maxPriceCtrl,
                  keyboardType: TextInputType.number,
                  decoration: const InputDecoration(
                    labelText: 'Đến (₫)',
                    hintText: '15000000',
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            runSpacing: 6,
            children: [
              ActionChip(
                label: const Text('Dưới 3 triệu'),
                onPressed: () => _applyPricePreset(null, 3000000),
              ),
              ActionChip(
                label: const Text('Giá 3–10 triệu'),
                onPressed: () => _applyPricePreset(3000000, 10000000),
              ),
              ActionChip(
                label: const Text('Trên 10 triệu'),
                onPressed: () => _applyPricePreset(10000000, null),
              ),
            ],
          ),
          const SizedBox(height: 16),
          Text(
            'Tình trạng ngoại hình & cơ tốc',
            style: Theme.of(context).textTheme.titleSmall,
          ),
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              ChoiceChip(
                label: const Text('Tất cả tình trạng'),
                selected: _conditionGrade == null,
                onSelected: (_) => setState(() => _conditionGrade = null),
              ),
              for (final entry in _conditionChoices)
                ChoiceChip(
                  label: Text(entry.$2),
                  selected: _conditionGrade == entry.$1,
                  selectedColor: AnalogColors.terracottaSubtle,
                  onSelected: (_) => setState(() => _conditionGrade = entry.$1),
                ),
            ],
          ),
          const SizedBox(height: 16),
          DropdownButtonFormField<String?>(
            initialValue: _provinceCode,
            decoration: const InputDecoration(labelText: 'Khu vực người bán'),
            items: [
              const DropdownMenuItem<String?>(
                value: null,
                child: Text('Toàn quốc'),
              ),
              for (final p in vnProvinces)
                DropdownMenuItem<String?>(
                  value: p.code,
                  child: Text(p.name),
                ),
            ],
            onChanged: (value) => setState(() => _provinceCode = value),
          ),
          const SizedBox(height: 12),
          SwitchListTile.adaptive(
            contentPadding: EdgeInsets.zero,
            activeTrackColor: AnalogColors.terracottaCta,
            title: const Text('Chỉ hiện tin Nhận giao lưu / đổi máy'),
            value: _allowSwapOnly,
            onChanged: (v) => setState(() => _allowSwapOnly = v),
          ),
          const SizedBox(height: 16),
          AnalogButton(
            key: const Key('market_filter_apply_btn'),
            label: 'Áp dụng bộ lọc',
            fullWidth: true,
            size: AnalogButtonSize.lg,
            onPressed: _submit,
          ),
        ],
      ),
    );
  }
}

// =============================================================================
// 2. Make Offer / Swap Bottom Sheet
// =============================================================================

class _MarketplaceOfferSheet extends ConsumerStatefulWidget {
  const _MarketplaceOfferSheet({required this.listing});

  final ListingDetail listing;

  @override
  ConsumerState<_MarketplaceOfferSheet> createState() =>
      _MarketplaceOfferSheetState();
}

class _MarketplaceOfferSheetState
    extends ConsumerState<_MarketplaceOfferSheet> {
  final _formKey = GlobalKey<FormState>();
  late MarketOfferType _offerType;
  late final TextEditingController _priceCtrl;
  late final TextEditingController _swapDescCtrl;
  late final TextEditingController _topupCtrl;
  late final TextEditingController _noteCtrl;
  bool _submitting = false;
  String? _errorMessage;

  @override
  void initState() {
    super.initState();
    _offerType = widget.listing.allowPriceOffer
        ? MarketOfferType.price
        : MarketOfferType.swapWithCash;
    final suggested = ((widget.listing.priceVnd * 0.94) / 50000).round() * 50000;
    _priceCtrl = TextEditingController(text: '$suggested');
    _swapDescCtrl = TextEditingController();
    _topupCtrl = TextEditingController(text: '1500000');
    _noteCtrl = TextEditingController();
  }

  @override
  void dispose() {
    _priceCtrl.dispose();
    _swapDescCtrl.dispose();
    _topupCtrl.dispose();
    _noteCtrl.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!(_formKey.currentState?.validate() ?? false)) return;

    setState(() {
      _submitting = true;
      _errorMessage = null;
    });

    final priceVal = int.tryParse(_priceCtrl.text.replaceAll('.', '').trim());
    final topupVal = int.tryParse(_topupCtrl.text.replaceAll('.', '').trim());

    final payload = CreateOfferPayload(
      offerType: _offerType,
      offeredPriceVnd: _offerType == MarketOfferType.price ? priceVal : null,
      swapItemDescription: _offerType != MarketOfferType.price
          ? _swapDescCtrl.text.trim()
          : null,
      cashTopupVnd:
          _offerType == MarketOfferType.swapWithCash ? (topupVal ?? 0) : null,
      messageToSeller: _noteCtrl.text.trim(),
    );

    try {
      final created = await ref
          .read(marketplaceRepositoryProvider)
          .submitOffer(widget.listing.id, payload);
      if (mounted) {
        Navigator.of(context).pop(created);
      }
    } catch (error) {
      if (mounted) {
        setState(() => _errorMessage = parseApiError(error));
      }
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final bottomInset = MediaQuery.of(context).viewInsets.bottom;
    final availableTypes = <MarketOfferType>[
      if (widget.listing.allowPriceOffer) MarketOfferType.price,
      if (widget.listing.allowSwap) ...[
        MarketOfferType.swapWithCash,
        MarketOfferType.swap,
      ],
    ];
    final types = availableTypes.isNotEmpty
        ? availableTypes
        : MarketOfferType.values;

    return SingleChildScrollView(
      padding: EdgeInsets.fromLTRB(20, 18, 20, bottomInset + 24),
      child: Form(
        key: _formKey,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              'Trả giá / Đề nghị giao lưu',
              style: AnalogTheme.editorialStyle(fontSize: 20),
            ),
            const SizedBox(height: 4),
            Text(
              '${widget.listing.title} · Giá niêm yết ${formatVnd(widget.listing.priceVnd)}',
              style: Theme.of(context).textTheme.bodySmall,
            ),
            const SizedBox(height: 14),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (final t in types)
                  ChoiceChip(
                    key: Key('offer_type_${t.wireValue}'),
                    label: Text(t.label),
                    selected: _offerType == t,
                    selectedColor: AnalogColors.terracottaSubtle,
                    onSelected: (_) => setState(() => _offerType = t),
                  ),
              ],
            ),
            const SizedBox(height: 14),
            if (_offerType == MarketOfferType.price)
              TextFormField(
                key: const Key('offer_price_input'),
                controller: _priceCtrl,
                keyboardType: TextInputType.number,
                decoration: const InputDecoration(
                  labelText: 'Mức giá bạn đề xuất (VND)',
                  suffixText: '₫',
                ),
                validator: (val) {
                  final parsed = int.tryParse(
                    (val ?? '').replaceAll('.', '').trim(),
                  );
                  if (parsed == null || parsed < 50000) {
                    return 'Vui lòng nhập mức giá hợp lệ từ 50.000 ₫.';
                  }
                  return null;
                },
              ),
            if (_offerType != MarketOfferType.price) ...[
              if (widget.listing.preferredSwapItems != null &&
                  widget.listing.preferredSwapItems!.isNotEmpty) ...[
                Container(
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(
                    color: AnalogColors.terracottaSubtle,
                    borderRadius: BorderRadius.circular(AnalogRadii.control),
                  ),
                  child: Text(
                    'Chủ máy ưu tiên giao lưu: ${widget.listing.preferredSwapItems}',
                    style: Theme.of(context).textTheme.bodySmall?.copyWith(
                      color: AnalogColors.terracottaCta,
                      fontWeight: FontWeight.w500,
                    ),
                  ),
                ),
                const SizedBox(height: 12),
              ],
              TextFormField(
                key: const Key('offer_swap_desc_input'),
                controller: _swapDescCtrl,
                decoration: const InputDecoration(
                  labelText: 'Thiết bị bạn mang ra giao lưu',
                  hintText: 'VD: Canon AE-1 Program + FD 50mm f/1.8 (97%)',
                ),
                validator: (val) {
                  if (val == null || val.trim().length < 5) {
                    return 'Vui lòng mô tả rõ tên và tình trạng thiết bị đổi.';
                  }
                  return null;
                },
              ),
            ],
            if (_offerType == MarketOfferType.swapWithCash) ...[
              const SizedBox(height: 12),
              TextFormField(
                key: const Key('offer_topup_input'),
                controller: _topupCtrl,
                keyboardType: TextInputType.number,
                decoration: const InputDecoration(
                  labelText: 'Số tiền bù thêm (VND)',
                  suffixText: '₫',
                ),
              ),
            ],
            const SizedBox(height: 12),
            TextFormField(
              key: const Key('offer_note_input'),
              controller: _noteCtrl,
              maxLines: 2,
              decoration: const InputDecoration(
                labelText: 'Lời nhắn tới người bán (tùy chọn)',
                hintText: 'Hẹn giao dịch hoặc hỏi thêm về cơ tốc...',
              ),
            ),
            if (_errorMessage != null) ...[
              const SizedBox(height: 10),
              Text(
                _errorMessage!,
                style: const TextStyle(color: AnalogColors.brick, fontSize: 13),
              ),
            ],
            const SizedBox(height: 16),
            AnalogButton(
              key: const Key('submit_offer_btn'),
              label: 'Gửi đề nghị thương lượng',
              fullWidth: true,
              size: AnalogButtonSize.lg,
              isLoading: _submitting,
              onPressed: _submit,
            ),
          ],
        ),
      ),
    );
  }
}

// =============================================================================
// 3. Buy Now (Escrow 72h) Checkout Sheet
// =============================================================================

class _MarketplaceBuyNowSheet extends ConsumerStatefulWidget {
  const _MarketplaceBuyNowSheet({
    required this.listing,
    this.acceptedOfferId,
    this.agreedPriceOverrideVnd,
  });

  final ListingDetail listing;
  final String? acceptedOfferId;
  final num? agreedPriceOverrideVnd;

  @override
  ConsumerState<_MarketplaceBuyNowSheet> createState() =>
      _MarketplaceBuyNowSheetState();
}

class _MarketplaceBuyNowSheetState
    extends ConsumerState<_MarketplaceBuyNowSheet> {
  UserAddress? _selectedAddress;
  MarketDeliveryProvider _provider = MarketDeliveryProvider.internalDriver;
  ShippingFeeQuote? _shippingQuote;
  String _gatewayProvider = 'INTERNAL_WALLET';
  final _noteCtrl = TextEditingController();
  bool _loadingQuote = false;
  bool _submitting = false;
  String? _errorMessage;

  num get _itemPriceVnd =>
      widget.agreedPriceOverrideVnd ?? widget.listing.priceVnd;

  @override
  void initState() {
    super.initState();
    Future.microtask(_initAddressAndWallet);
  }

  @override
  void dispose() {
    _noteCtrl.dispose();
    super.dispose();
  }

  Future<void> _initAddressAndWallet() async {
    ref.read(walletControllerProvider.notifier).load();
    final addrAsync = ref.read(addressBookControllerProvider);
    final addresses = addrAsync.value ?? const <UserAddress>[];
    UserAddress? chosen;
    for (final a in addresses) {
      if (a.isDefault) {
        chosen = a;
        break;
      }
    }
    chosen ??= addresses.isNotEmpty ? addresses.first : null;
    if (mounted) {
      setState(() => _selectedAddress = chosen);
    }
    await _refreshShippingQuote(chosen?.provinceCode);
  }

  Future<void> _refreshShippingQuote(String? buyerProvinceCode) async {
    setState(() => _loadingQuote = true);
    final quote = await ref
        .read(marketplaceRepositoryProvider)
        .estimateShippingFee(
          sellerProvinceCode: widget.listing.provinceCode,
          buyerProvinceCode: buyerProvinceCode ?? widget.listing.provinceCode,
          provider: _provider,
        );
    if (!mounted) return;
    final walletBalance =
        ref.read(walletControllerProvider).summary?.availableBalanceVnd ?? 0;
    final total = _itemPriceVnd + quote.estimatedFeeVnd;
    setState(() {
      _shippingQuote = quote;
      _loadingQuote = false;
      if (walletBalance < total) {
        _gatewayProvider = 'VNPAY';
      }
    });
  }

  Future<void> _pickAddress() async {
    final picked = await showInlineAddressSheet(
      context,
      selectedAddressId: _selectedAddress?.id,
    );
    if (picked == null || !mounted) return;
    setState(() => _selectedAddress = picked);
    await _refreshShippingQuote(picked.provinceCode);
  }

  Future<void> _selectProvider(MarketDeliveryProvider next) async {
    if (next == _provider) return;
    setState(() => _provider = next);
    await _refreshShippingQuote(_selectedAddress?.provinceCode);
  }

  Future<void> _confirmCheckout() async {
    final address = _selectedAddress;
    if (address == null) {
      setState(() {
        _errorMessage = 'Vui lòng chọn hoặc thêm địa chỉ nhận thiết bị.';
      });
      return;
    }

    setState(() {
      _submitting = true;
      _errorMessage = null;
    });

    try {
      final marketRepo = ref.read(marketplaceRepositoryProvider);
      final ordersRepo = ref.read(ordersWalletRepositoryProvider);

      final createdOrder = await marketRepo.createMarketOrder(
        listingId: widget.listing.id,
        acceptedOfferId: widget.acceptedOfferId,
        shippingAddressId: address.id,
        deliveryProvider: _provider,
        buyerNote: _noteCtrl.text,
      );

      final checkout = await ordersRepo.createCheckout(
        paymentPurpose: 'MARKETPLACE_ORDER',
        referenceId: createdOrder.id,
        referenceCode: createdOrder.orderCode,
        payeeUserId: widget.listing.sellerProfile.userId,
        amountVnd: createdOrder.totalPayableVnd,
        gatewayProvider: _gatewayProvider,
      );

      if (!mounted) return;

      if (_gatewayProvider == 'VNPAY' &&
          checkout.checkoutUrl != null &&
          checkout.checkoutUrl!.isNotEmpty) {
        await Navigator.of(context).push<VnpayPaymentResult>(
          MaterialPageRoute(
            builder: (_) => VnpayWebViewScreen(
              checkoutUrl: checkout.checkoutUrl!,
              txnCode: checkout.txnCode,
              amountVnd: checkout.amountVnd,
              title: 'Thanh toán bảo vệ 72h ${createdOrder.orderCode}',
            ),
          ),
        );
      }

      ref.read(marketOrdersControllerProvider.notifier).load();
      ref.read(walletControllerProvider.notifier).load();

      if (mounted) {
        Navigator.of(context).pop(createdOrder);
      }
    } catch (error) {
      if (mounted) {
        setState(() => _errorMessage = parseApiError(error));
      }
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final bottomInset = MediaQuery.of(context).viewInsets.bottom;
    final addressesAsync = ref.watch(addressBookControllerProvider);
    if (_selectedAddress == null &&
        addressesAsync.hasValue &&
        addressesAsync.value!.isNotEmpty) {
      final list = addressesAsync.value!;
      _selectedAddress = list.firstWhere(
        (a) => a.isDefault,
        orElse: () => list.first,
      );
    }

    final walletState = ref.watch(walletControllerProvider);
    final walletBalance = walletState.summary?.availableBalanceVnd ?? 0;

    final quote = _shippingQuote ??
        ShippingFeeQuote.deterministic(
          sellerProvinceCode: widget.listing.provinceCode,
          buyerProvinceCode:
              _selectedAddress?.provinceCode ?? widget.listing.provinceCode,
          provider: _provider,
        );
    final shippingFee = quote.estimatedFeeVnd;
    final totalPayable = _itemPriceVnd + shippingFee;
    final walletEnough = walletBalance >= totalPayable;

    return SingleChildScrollView(
      padding: EdgeInsets.fromLTRB(20, 18, 20, bottomInset + 24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        mainAxisSize: MainAxisSize.min,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  'Mua ngay · Bảo vệ 72h',
                  style: AnalogTheme.editorialStyle(fontSize: 20),
                ),
              ),
              const AnalogBadge(
                label: 'Escrow 72h',
                variant: AnalogBadgeVariant.sage,
                icon: Icons.verified_user_outlined,
              ),
            ],
          ),
          const SizedBox(height: 6),
          Text(
            'Tiền của bạn được AnalogHub giữ an toàn trong 72 giờ kể từ lúc nhận máy để kiểm tra cơ tốc & thấu kính.',
            style: Theme.of(context).textTheme.bodySmall,
          ),
          const SizedBox(height: 16),

          // 1. Địa chỉ nhận máy
          Text(
            'Địa chỉ nhận thiết bị',
            style: Theme.of(context).textTheme.titleSmall,
          ),
          const SizedBox(height: 8),
          InkWell(
            key: const Key('buy_now_pick_address_card'),
            onTap: _pickAddress,
            borderRadius: BorderRadius.circular(AnalogRadii.card),
            child: Container(
              padding: const EdgeInsets.all(13),
              decoration: BoxDecoration(
                color: AnalogColors.surface,
                borderRadius: BorderRadius.circular(AnalogRadii.card),
                border: Border.all(color: AnalogColors.borderStrong),
              ),
              child: Row(
                children: [
                  const Icon(
                    Icons.location_on_outlined,
                    color: AnalogColors.terracottaCta,
                    size: 20,
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: _selectedAddress != null
                        ? Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                '${_selectedAddress!.recipientName} · ${_selectedAddress!.recipientPhone}',
                                style: Theme.of(context).textTheme.titleSmall,
                              ),
                              const SizedBox(height: 2),
                              Text(
                                '${_selectedAddress!.fullAddress}, ${formatLocationArea(provinceCode: _selectedAddress!.provinceCode, districtCode: _selectedAddress!.districtCode, wardCode: _selectedAddress!.wardCode)}',
                                style: Theme.of(context).textTheme.bodySmall,
                              ),
                            ],
                          )
                        : Text(
                            '+ Chọn hoặc thêm địa chỉ nhận máy',
                            style: Theme.of(context).textTheme.labelLarge
                                ?.copyWith(color: AnalogColors.terracottaCta),
                          ),
                  ),
                  const Icon(
                    Icons.chevron_right_rounded,
                    color: AnalogColors.inkMuted,
                  ),
                ],
              ),
            ),
          ),

          const SizedBox(height: 16),

          // 2. Đơn vị vận chuyển
          Text(
            'Đơn vị giao nhận chống sốc',
            style: Theme.of(context).textTheme.titleSmall,
          ),
          const SizedBox(height: 8),
          for (final p in MarketDeliveryProvider.values) ...[
            Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: InkWell(
                key: Key('buy_now_provider_${p.wireValue}'),
                onTap: () => _selectProvider(p),
                borderRadius: BorderRadius.circular(AnalogRadii.card),
                child: Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 12,
                    vertical: 10,
                  ),
                  decoration: BoxDecoration(
                    color: _provider == p
                        ? AnalogColors.terracottaSubtle
                        : AnalogColors.canvas,
                    borderRadius: BorderRadius.circular(AnalogRadii.card),
                    border: Border.all(
                      color: _provider == p
                          ? AnalogColors.terracottaCta
                          : AnalogColors.border,
                    ),
                  ),
                  child: Row(
                    children: [
                      Icon(
                        _provider == p
                            ? Icons.radio_button_checked_rounded
                            : Icons.radio_button_off_rounded,
                        size: 18,
                        color: _provider == p
                            ? AnalogColors.terracottaCta
                            : AnalogColors.inkMuted,
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              p.label,
                              style: Theme.of(context).textTheme.titleSmall,
                            ),
                            Text(
                              p.subtitle,
                              style: Theme.of(context).textTheme.bodySmall,
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ],

          const SizedBox(height: 8),

          // 3. Bảng đối soát minh bạch Giá máy + Phí ship = Tổng thanh toán + Số dư ví
          Container(
            key: const Key('buy_now_price_breakdown_card'),
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: AnalogColors.surface,
              borderRadius: BorderRadius.circular(AnalogRadii.card),
              border: Border.all(color: AnalogColors.border),
            ),
            child: Column(
              children: [
                _BreakdownRow(
                  label: 'Giá thiết bị',
                  value: formatVnd(_itemPriceVnd),
                ),
                const SizedBox(height: 6),
                _BreakdownRow(
                  label: quote.isInterProvince
                      ? 'Phí vận chuyển liên tỉnh (~${quote.distanceKm.toStringAsFixed(0)} km)'
                      : 'Phí vận chuyển nội thành (~${quote.distanceKm.toStringAsFixed(1)} km)',
                  value: _loadingQuote ? 'Đang tính...' : formatVnd(shippingFee),
                ),
                const Padding(
                  padding: EdgeInsets.symmetric(vertical: 10),
                  child: Divider(height: 1),
                ),
                _BreakdownRow(
                  label: 'Tổng thanh toán (Escrow 72h)',
                  value: formatVnd(totalPayable),
                  emphasize: true,
                ),
                const SizedBox(height: 6),
                _BreakdownRow(
                  label: 'Số dư khả dụng Ví AnalogHub',
                  value: formatVnd(walletBalance),
                  valueColor: walletEnough
                      ? AnalogColors.sage
                      : AnalogColors.amber,
                ),
              ],
            ),
          ),

          const SizedBox(height: 14),

          // 4. Chọn phương thức thanh toán
          Text(
            'Phương thức thanh toán',
            style: Theme.of(context).textTheme.titleSmall,
          ),
          const SizedBox(height: 8),
          Row(
            children: [
              Expanded(
                child: _GatewayChoiceTile(
                  key: const Key('buy_now_gateway_wallet'),
                  title: 'Ví AnalogHub',
                  subtitle: walletEnough ? 'Đủ số dư' : 'Chưa đủ số dư',
                  selected: _gatewayProvider == 'INTERNAL_WALLET',
                  enabled: walletEnough,
                  onTap: walletEnough
                      ? () => setState(() => _gatewayProvider = 'INTERNAL_WALLET')
                      : null,
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: _GatewayChoiceTile(
                  key: const Key('buy_now_gateway_vnpay'),
                  title: 'Cổng VNPay QR',
                  subtitle: 'Thẻ ATM / Ngân hàng',
                  selected: _gatewayProvider == 'VNPAY',
                  enabled: true,
                  onTap: () => setState(() => _gatewayProvider = 'VNPAY'),
                ),
              ),
            ],
          ),

          const SizedBox(height: 12),
          TextField(
            controller: _noteCtrl,
            decoration: const InputDecoration(
              labelText: 'Ghi chú đóng gói / giao hàng (tùy chọn)',
              hintText: 'VD: Nhờ bọc kỹ cap trước và hộp chống ẩm...',
            ),
          ),

          if (_errorMessage != null) ...[
            const SizedBox(height: 10),
            Text(
              _errorMessage!,
              style: const TextStyle(color: AnalogColors.brick, fontSize: 13),
            ),
          ],

          const SizedBox(height: 16),
          AnalogButton(
            key: const Key('buy_now_confirm_pay_btn'),
            label: 'Thanh toán bảo vệ 72h · ${formatVnd(totalPayable)}',
            fullWidth: true,
            size: AnalogButtonSize.lg,
            isLoading: _submitting,
            onPressed: _confirmCheckout,
          ),
        ],
      ),
    );
  }
}

class _BreakdownRow extends StatelessWidget {
  const _BreakdownRow({
    required this.label,
    required this.value,
    this.emphasize = false,
    this.valueColor,
  });

  final String label;
  final String value;
  final bool emphasize;
  final Color? valueColor;

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      children: [
        Expanded(
          child: Text(
            label,
            style: emphasize
                ? Theme.of(context).textTheme.titleSmall
                : Theme.of(context).textTheme.bodySmall?.copyWith(
                    color: AnalogColors.inkSecondary,
                  ),
          ),
        ),
        const SizedBox(width: 8),
        Text(
          value,
          style: emphasize
              ? Theme.of(context).textTheme.titleMedium?.copyWith(
                  color: AnalogColors.terracottaCta,
                  fontWeight: FontWeight.w700,
                )
              : Theme.of(context).textTheme.labelMedium?.copyWith(
                  color: valueColor ?? AnalogColors.ink,
                  fontWeight: FontWeight.w600,
                ),
        ),
      ],
    );
  }
}

class _GatewayChoiceTile extends StatelessWidget {
  const _GatewayChoiceTile({
    super.key,
    required this.title,
    required this.subtitle,
    required this.selected,
    required this.enabled,
    this.onTap,
  });

  final String title;
  final String subtitle;
  final bool selected;
  final bool enabled;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    return Opacity(
      opacity: enabled ? 1.0 : 0.55,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(AnalogRadii.card),
        child: Container(
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            color: selected
                ? AnalogColors.terracottaSubtle
                : AnalogColors.canvas,
            borderRadius: BorderRadius.circular(AnalogRadii.card),
            border: Border.all(
              color: selected
                  ? AnalogColors.terracottaCta
                  : AnalogColors.borderStrong,
            ),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(title, style: Theme.of(context).textTheme.titleSmall),
              const SizedBox(height: 2),
              Text(subtitle, style: Theme.of(context).textTheme.bodySmall),
            ],
          ),
        ),
      ),
    );
  }
}

// =============================================================================
// 4. Report Listing Sheet
// =============================================================================

class _ReportListingSheet extends ConsumerStatefulWidget {
  const _ReportListingSheet({
    required this.listingId,
    required this.listingTitle,
  });

  final String listingId;
  final String listingTitle;

  @override
  ConsumerState<_ReportListingSheet> createState() =>
      _ReportListingSheetState();
}

class _ReportListingSheetState extends ConsumerState<_ReportListingSheet> {
  String _reasonCode = 'MISLEADING_CONDITION';
  final _detailsCtrl = TextEditingController();
  bool _submitting = false;
  String? _errorMessage;

  static const List<(String, String)> _reasons = [
    ('MISLEADING_CONDITION', 'Mô tả sai tình trạng cơ tốc / quang học'),
    ('COUNTERFEIT_OR_STOLEN', 'Nghi vấn hàng giả hoặc nguồn gốc bất thường'),
    ('OFF_PLATFORM_SCAM', 'Yêu cầu chuyển khoản ngoài bảo vệ Escrow 72h'),
    ('SPAM_DUPLICATE', 'Tin đăng trùng lặp hoặc quảng cáo sai mục'),
  ];

  @override
  void dispose() {
    _detailsCtrl.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_detailsCtrl.text.trim().length < 8) {
      setState(() {
        _errorMessage = 'Vui lòng mô tả chi tiết tối thiểu 8 ký tự.';
      });
      return;
    }
    setState(() {
      _submitting = true;
      _errorMessage = null;
    });
    try {
      await ref.read(marketplaceRepositoryProvider).reportListing(
            listingId: widget.listingId,
            reasonCode: _reasonCode,
            details: _detailsCtrl.text,
          );
      if (mounted) {
        Navigator.of(context).pop(true);
      }
    } catch (error) {
      if (mounted) {
        setState(() => _errorMessage = parseApiError(error));
      }
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final bottomInset = MediaQuery.of(context).viewInsets.bottom;
    return SingleChildScrollView(
      padding: EdgeInsets.fromLTRB(20, 18, 20, bottomInset + 24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(
            'Báo cáo tin đăng vi phạm',
            style: AnalogTheme.editorialStyle(fontSize: 20),
          ),
          const SizedBox(height: 4),
          Text(
            widget.listingTitle,
            style: Theme.of(context).textTheme.bodySmall,
          ),
          const SizedBox(height: 12),
          DropdownButtonFormField<String>(
            initialValue: _reasonCode,
            decoration: const InputDecoration(labelText: 'Lý do báo cáo'),
            items: [
              for (final r in _reasons)
                DropdownMenuItem(value: r.$1, child: Text(r.$2)),
            ],
            onChanged: (v) {
              if (v != null) setState(() => _reasonCode = v);
            },
          ),
          const SizedBox(height: 12),
          TextField(
            key: const Key('report_listing_details_input'),
            controller: _detailsCtrl,
            maxLines: 3,
            decoration: const InputDecoration(
              labelText: 'Chi tiết phát hiện',
              hintText: 'Mô tả điểm bất thường để quản trị viên kiểm tra...',
            ),
          ),
          if (_errorMessage != null) ...[
            const SizedBox(height: 8),
            Text(
              _errorMessage!,
              style: const TextStyle(color: AnalogColors.brick, fontSize: 13),
            ),
          ],
          const SizedBox(height: 16),
          AnalogButton(
            key: const Key('report_listing_submit_btn'),
            label: 'Gửi báo cáo',
            variant: AnalogButtonVariant.danger,
            fullWidth: true,
            isLoading: _submitting,
            onPressed: _submit,
          ),
        ],
      ),
    );
  }
}
