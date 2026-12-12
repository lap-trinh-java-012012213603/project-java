import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../auth_profile/models/auth_profile_models.dart';
import '../../../filmlab/data/filmlab_repository.dart';
import '../../../filmlab/models/filmlab_models.dart';
import '../../../orders_wallet/models/orders_wallet_models.dart';
import '../../data/booking_repository.dart';
import '../../models/booking_models.dart';

class BookingSubmissionOutcome {
  const BookingSubmissionOutcome({
    required this.order,
    required this.checkout,
    required this.gateway,
  });

  final CreatedLabOrderResult order;
  final CheckoutResult checkout;
  final BookingPaymentGateway gateway;
}

class BookingWizardState {
  const BookingWizardState({
    this.lab,
    this.items = const [],
    this.currentStep = 0,
    this.fulfillmentIn = FulfillmentInOption.selfDropOff,
    this.fulfillmentOut = FulfillmentOutOption.digitalOnly,
    this.negativePolicy = NegativeHandlingPolicyOption.hold30Days,
    this.selectedAddress,
    this.paymentGateway = BookingPaymentGateway.vnpay,
    this.isSubmitting = false,
    this.errorMessage,
  });

  final LabEntity? lab;
  final List<BookingRollGroupItem> items;
  final int currentStep;
  final FulfillmentInOption fulfillmentIn;
  final FulfillmentOutOption fulfillmentOut;
  final NegativeHandlingPolicyOption negativePolicy;
  final UserAddress? selectedAddress;
  final BookingPaymentGateway paymentGateway;
  final bool isSubmitting;
  final String? errorMessage;

  int get totalRolls =>
      items.fold<int>(0, (sum, item) => sum + item.rollQuantity);

  num get baseSubtotalVnd =>
      items.fold<num>(0, (sum, item) => sum + item.baseSubtotalVnd);

  num get printAddonVnd =>
      items.fold<num>(0, (sum, item) => sum + item.printSubtotalVnd);

  num get deliveryFeeVnd =>
      calculateLabDeliveryFeeVnd(fulfillmentIn, fulfillmentOut);

  num get totalAmountVnd => baseSubtotalVnd + printAddonVnd + deliveryFeeVnd;

  bool get needsAddress => requiresDeliveryAddress(fulfillmentIn, fulfillmentOut);

  bool hasConflictWithLab(String targetLabId) {
    return lab != null && items.isNotEmpty && lab!.id != targetLabId;
  }

  BookingWizardState copyWith({
    LabEntity? lab,
    List<BookingRollGroupItem>? items,
    int? currentStep,
    FulfillmentInOption? fulfillmentIn,
    FulfillmentOutOption? fulfillmentOut,
    NegativeHandlingPolicyOption? negativePolicy,
    UserAddress? selectedAddress,
    bool clearAddress = false,
    BookingPaymentGateway? paymentGateway,
    bool? isSubmitting,
    String? errorMessage,
    bool clearError = false,
  }) {
    return BookingWizardState(
      lab: lab ?? this.lab,
      items: items ?? this.items,
      currentStep: currentStep ?? this.currentStep,
      fulfillmentIn: fulfillmentIn ?? this.fulfillmentIn,
      fulfillmentOut: fulfillmentOut ?? this.fulfillmentOut,
      negativePolicy: negativePolicy ?? this.negativePolicy,
      selectedAddress: clearAddress
          ? null
          : (selectedAddress ?? this.selectedAddress),
      paymentGateway: paymentGateway ?? this.paymentGateway,
      isSubmitting: isSubmitting ?? this.isSubmitting,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
    );
  }
}

class BookingWizardController extends Notifier<BookingWizardState> {
  int _seq = 0;

  @override
  BookingWizardState build() => const BookingWizardState();

  /// Gắn Phòng Lab cho giỏ hiện tại (dùng khi mở Wizard trực tiếp từ nút Đặt lịch nhanh).
  void bindLab(LabEntity lab, {ServicePackageItem? defaultPackage}) {
    if (state.lab?.id == lab.id) {
      if (state.items.isEmpty && defaultPackage != null) {
        addPackage(lab, defaultPackage);
      }
      return;
    }
    final nextItems = defaultPackage != null
        ? [
            BookingRollGroupItem(
              localId: 'roll-${++_seq}',
              servicePackage: defaultPackage,
            ),
          ]
        : <BookingRollGroupItem>[];
    state = BookingWizardState(lab: lab, items: nextItems);
  }

  /// Thêm gói dịch vụ vào giỏ cuộn phim; nếu `replaceExistingLab` là true sẽ xóa giỏ cũ.
  void addPackage(
    LabEntity lab,
    ServicePackageItem pkg, {
    bool replaceExistingLab = false,
  }) {
    if (state.hasConflictWithLab(lab.id) && !replaceExistingLab) {
      return;
    }
    final baseItems = replaceExistingLab || state.lab?.id != lab.id
        ? <BookingRollGroupItem>[]
        : List<BookingRollGroupItem>.from(state.items);

    final existingIdx = baseItems.indexWhere(
      (item) => item.servicePackage.id == pkg.id,
    );
    if (existingIdx >= 0) {
      final current = baseItems[existingIdx];
      baseItems[existingIdx] = current.copyWith(
        rollQuantity: current.rollQuantity + 1,
      );
    } else {
      baseItems.add(
        BookingRollGroupItem(
          localId: 'roll-${++_seq}',
          servicePackage: pkg,
        ),
      );
    }

    state = state.copyWith(
      lab: lab,
      items: baseItems,
      currentStep: replaceExistingLab ? 0 : state.currentStep,
      clearError: true,
    );
  }

  void addDuplicateGroup(ServicePackageItem pkg) {
    final next = List<BookingRollGroupItem>.from(state.items)
      ..add(
        BookingRollGroupItem(
          localId: 'roll-${++_seq}',
          servicePackage: pkg,
        ),
      );
    state = state.copyWith(items: next, clearError: true);
  }

  void removeGroup(String localId) {
    final next = state.items.where((i) => i.localId != localId).toList();
    state = state.copyWith(items: next, clearError: true);
  }

  void updateGroup(
    String localId,
    BookingRollGroupItem Function(BookingRollGroupItem current) updater,
  ) {
    final next = [
      for (final item in state.items)
        if (item.localId == localId) updater(item) else item,
    ];
    state = state.copyWith(items: next, clearError: true);
  }

  void setFulfillmentIn(FulfillmentInOption option) {
    state = state.copyWith(fulfillmentIn: option, clearError: true);
  }

  void setFulfillmentOut(FulfillmentOutOption option) {
    final sanitized = sanitizeNegativePolicy(option, state.negativePolicy);
    state = state.copyWith(
      fulfillmentOut: option,
      negativePolicy: sanitized,
      clearError: true,
    );
  }

  void setNegativePolicy(NegativeHandlingPolicyOption policy) {
    final sanitized = sanitizeNegativePolicy(state.fulfillmentOut, policy);
    state = state.copyWith(negativePolicy: sanitized, clearError: true);
  }

  void setAddress(UserAddress address) {
    state = state.copyWith(selectedAddress: address, clearError: true);
  }

  void setPaymentGateway(BookingPaymentGateway gateway) {
    state = state.copyWith(paymentGateway: gateway, clearError: true);
  }

  /// Chuyển sang bước kế tiếp nếu bước hiện tại hợp lệ (Stepper khóa bước hợp lệ).
  bool tryAdvanceStep({required num availableWalletBalanceVnd}) {
    final validation = validateBookingStep(
      stepIndex: state.currentStep,
      items: state.items,
      fulfillmentIn: state.fulfillmentIn,
      fulfillmentOut: state.fulfillmentOut,
      negativePolicy: state.negativePolicy,
      selectedAddress: state.selectedAddress,
      paymentGateway: state.paymentGateway,
      totalAmountVnd: state.totalAmountVnd,
      availableWalletBalanceVnd: availableWalletBalanceVnd,
    );
    if (!validation.isValid) {
      state = state.copyWith(errorMessage: validation.errorMessage);
      return false;
    }
    if (state.currentStep < 2) {
      state = state.copyWith(
        currentStep: state.currentStep + 1,
        clearError: true,
      );
    }
    return true;
  }

  void goToStep(int targetStep, {required num availableWalletBalanceVnd}) {
    if (targetStep < 0 || targetStep > 2) return;
    if (targetStep <= state.currentStep) {
      state = state.copyWith(currentStep: targetStep, clearError: true);
      return;
    }
    // Chặn nhảy cóc bước nếu các bước trước chưa hợp lệ.
    for (int s = 0; s < targetStep; s++) {
      final check = validateBookingStep(
        stepIndex: s,
        items: state.items,
        fulfillmentIn: state.fulfillmentIn,
        fulfillmentOut: state.fulfillmentOut,
        negativePolicy: state.negativePolicy,
        selectedAddress: state.selectedAddress,
        paymentGateway: state.paymentGateway,
        totalAmountVnd: state.totalAmountVnd,
        availableWalletBalanceVnd: availableWalletBalanceVnd,
      );
      if (!check.isValid) {
        state = state.copyWith(errorMessage: check.errorMessage);
        return;
      }
    }
    state = state.copyWith(currentStep: targetStep, clearError: true);
  }

  Future<BookingSubmissionOutcome> submitOrderAndCheckout({
    required num availableWalletBalanceVnd,
  }) async {
    for (int s = 0; s <= 2; s++) {
      final check = validateBookingStep(
        stepIndex: s,
        items: state.items,
        fulfillmentIn: state.fulfillmentIn,
        fulfillmentOut: state.fulfillmentOut,
        negativePolicy: state.negativePolicy,
        selectedAddress: state.selectedAddress,
        paymentGateway: state.paymentGateway,
        totalAmountVnd: state.totalAmountVnd,
        availableWalletBalanceVnd: availableWalletBalanceVnd,
      );
      if (!check.isValid) {
        state = state.copyWith(errorMessage: check.errorMessage);
        throw StateError(check.errorMessage ?? 'Thông tin đặt lịch chưa hợp lệ.');
      }
    }

    final lab = state.lab!;
    final selectedGateway = state.paymentGateway;
    state = state.copyWith(isSubmitting: true, clearError: true);
    try {
      final repo = ref.read(bookingRepositoryProvider);
      final order = await repo.createLabOrder(
        labId: lab.id,
        fulfillmentIn: state.fulfillmentIn,
        fulfillmentOut: state.fulfillmentOut,
        negativePolicy: state.negativePolicy,
        items: state.items,
        addressId: state.needsAddress ? state.selectedAddress?.id : null,
      );
      final checkout = await repo.createLabOrderCheckout(
        orderId: order.id,
        orderCode: order.orderCode,
        payeeUserId: lab.ownerUserId.isNotEmpty ? lab.ownerUserId : lab.id,
        amountVnd: order.totalAmountVnd > 0
            ? order.totalAmountVnd
            : state.totalAmountVnd,
        gateway: selectedGateway,
      );
      state = const BookingWizardState();
      return BookingSubmissionOutcome(
        order: order,
        checkout: checkout,
        gateway: selectedGateway,
      );
    } catch (error) {
      state = state.copyWith(isSubmitting: false);
      rethrow;
    }
  }

  void clearCart() {
    state = const BookingWizardState();
  }
}

final bookingWizardControllerProvider =
    NotifierProvider<BookingWizardController, BookingWizardState>(
      BookingWizardController.new,
    );

/// Danh mục dòng phim từ `FilmStockCatalogController` (`GET /api/v1/film-stocks`).
final filmStocksProvider = FutureProvider<List<FilmStockItem>>((ref) {
  return ref.read(filmLabRepositoryProvider).getFilmStocks();
});

/// Chi tiết Phòng Lab (`GET /api/v1/labs/{slugOrId}`).
final labDetailProvider = FutureProvider.autoDispose
    .family<LabDetailData, String>((ref, slugOrId) {
      return ref.read(filmLabRepositoryProvider).getLabDetail(slugOrId);
    });
