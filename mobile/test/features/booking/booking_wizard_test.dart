import 'package:analoghub_mobile/features/auth_profile/models/auth_profile_models.dart';
import 'package:analoghub_mobile/features/booking/models/booking_models.dart';
import 'package:analoghub_mobile/features/booking/presentation/controllers/booking_controllers.dart';
import 'package:analoghub_mobile/features/filmlab/models/filmlab_models.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

const _sampleLab = LabEntity(
  id: 'lab-1',
  ownerUserId: 'owner-1',
  slug: 'llab-saigon',
  name: 'Llab Saigon',
  fullAddress: '42 Nguyễn Văn Tráng, Quận 1, TP. Hồ Chí Minh',
);

const _samplePackage = ServicePackageItem(
  id: 'pkg-c41',
  labId: 'lab-1',
  categoryCode: 'DEV_SCAN',
  name: 'Tráng & Scan 35mm C-41 Tiêu chuẩn',
  filmFormat: 'FMT_135',
  processType: 'C41',
  scanResolution: 'STD_2000',
  unitPriceVnd: 65000,
  estimatedHours: 12,
);

const _sampleAddress = UserAddress(
  id: 'addr-1',
  recipientName: 'Nguyễn Quốc Huy',
  recipientPhone: '0912345678',
  fullAddress: '42 Nguyễn Huệ, Quận 1',
  provinceCode: '79',
  districtCode: '760',
  wardCode: '26734',
  isDefault: true,
);

void main() {
  group('MOB-04 Negative Handling Policy & Delivery Fee Rules', () {
    test('eliminates contradictory negative policy combinations for each fulfillmentOut', () {
      expect(
        allowedNegativePoliciesFor(FulfillmentOutOption.digitalOnly),
        isNot(contains(NegativeHandlingPolicyOption.returnImmediately)),
      );
      expect(
        allowedNegativePoliciesFor(FulfillmentOutOption.returnDeliveryNegative),
        equals([NegativeHandlingPolicyOption.returnImmediately]),
      );
      expect(
        sanitizeNegativePolicy(
          FulfillmentOutOption.returnDeliveryNegative,
          NegativeHandlingPolicyOption.disposeAfterScan,
        ),
        NegativeHandlingPolicyOption.returnImmediately,
      );
    });

    test('computes delivery fee accurately only when pickup or return delivery is selected', () {
      expect(
        calculateLabDeliveryFeeVnd(
          FulfillmentInOption.selfDropOff,
          FulfillmentOutOption.digitalOnly,
        ),
        0,
      );
      expect(
        calculateLabDeliveryFeeVnd(
          FulfillmentInOption.pickupDelivery,
          FulfillmentOutOption.digitalOnly,
        ),
        kLabDeliveryFeeVnd,
      );
      expect(
        calculateLabDeliveryFeeVnd(
          FulfillmentInOption.selfDropOff,
          FulfillmentOutOption.returnDeliveryNegative,
        ),
        kLabDeliveryFeeVnd,
      );
    });
  });

  group('MOB-04 3-Step Booking Wizard Stepper Locking & Printing Add-on', () {
    test('blocks Step 0 -> Step 1 when cart is empty and blocks Step 1 -> Step 2 when delivery address is missing', () {
      final container = ProviderContainer();
      addTearDown(container.dispose);

      final notifier = container.read(bookingWizardControllerProvider.notifier);

      // Step 0 rỗng -> khóa
      expect(notifier.tryAdvanceStep(availableWalletBalanceVnd: 500000), isFalse);
      expect(container.read(bookingWizardControllerProvider).currentStep, 0);

      // Thêm gói + bật in ảnh 10x15 Matte
      notifier.addPackage(_sampleLab, _samplePackage);
      final groupId = container
          .read(bookingWizardControllerProvider)
          .items
          .first
          .localId;
      notifier.updateGroup(
        groupId,
        (c) => c.copyWith(
          rollQuantity: 2,
          pushPullStops: 1,
          printOptions: const PrintAddOnConfig(
            enabled: true,
            paperSize: PrintPaperSize.size10x15,
            finish: PrintPaperFinish.matte,
          ),
        ),
      );

      final s1 = container.read(bookingWizardControllerProvider);
      expect(s1.baseSubtotalVnd, 130000);
      expect(s1.printAddonVnd, 180000);
      expect(s1.totalAmountVnd, 310000);

      // Hợp lệ Step 0 -> sang Step 1
      expect(notifier.tryAdvanceStep(availableWalletBalanceVnd: 500000), isTrue);
      expect(container.read(bookingWizardControllerProvider).currentStep, 1);

      // Chọn Shipper lấy phim nhưng chưa có địa chỉ -> khóa Step 1 -> Step 2
      notifier.setFulfillmentIn(FulfillmentInOption.pickupDelivery);
      expect(notifier.tryAdvanceStep(availableWalletBalanceVnd: 500000), isFalse);
      expect(container.read(bookingWizardControllerProvider).currentStep, 1);

      // Gắn địa chỉ -> sang Step 2
      notifier.setAddress(_sampleAddress);
      expect(notifier.tryAdvanceStep(availableWalletBalanceVnd: 500000), isTrue);
      expect(container.read(bookingWizardControllerProvider).currentStep, 2);
      expect(
        container.read(bookingWizardControllerProvider).totalAmountVnd,
        340000, // 130k + 180k + 30k ship
      );
    });

    test('blocks wallet payment when available wallet balance is insufficient', () {
      final result = validateBookingStep(
        stepIndex: 2,
        items: const [
          BookingRollGroupItem(localId: 'r1', servicePackage: _samplePackage),
        ],
        fulfillmentIn: FulfillmentInOption.selfDropOff,
        fulfillmentOut: FulfillmentOutOption.digitalOnly,
        negativePolicy: NegativeHandlingPolicyOption.hold30Days,
        selectedAddress: null,
        paymentGateway: BookingPaymentGateway.internalWallet,
        totalAmountVnd: 200000,
        availableWalletBalanceVnd: 50000,
      );
      expect(result.isValid, isFalse);
      expect(result.errorMessage, contains('chưa đủ'));
    });

    test('detects lab conflict when adding package from another Lab', () {
      final container = ProviderContainer();
      addTearDown(container.dispose);

      final notifier = container.read(bookingWizardControllerProvider.notifier);
      notifier.addPackage(_sampleLab, _samplePackage);

      expect(
        container
            .read(bookingWizardControllerProvider)
            .hasConflictWithLab('lab-2'),
        isTrue,
      );
    });
  });
}
