import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_envelope.dart';
import '../../../core/network/dio_client.dart';
import '../../orders_wallet/models/orders_wallet_models.dart';
import '../models/booking_models.dart';

class BookingRepository {
  BookingRepository({required this.dio});

  final Dio dio;

  Future<CreatedLabOrderResult> createLabOrder({
    required String labId,
    required FulfillmentInOption fulfillmentIn,
    required FulfillmentOutOption fulfillmentOut,
    required NegativeHandlingPolicyOption negativePolicy,
    required List<BookingRollGroupItem> items,
    String? addressId,
  }) async {
    final response = await dio.post<dynamic>(
      '/api/v1/bookings/orders',
      data: {
        'labId': labId,
        'fulfillmentIn': fulfillmentIn.wireValue,
        'fulfillmentOut': fulfillmentOut.wireValue,
        'negativeHandlingPolicy': negativePolicy.wireValue,
        if (addressId != null && addressId.isNotEmpty) 'addressId': addressId,
        'items': items.map((e) => e.toCreateOrderItemJson()).toList(),
      },
    );
    return unwrapApiData(
      response.data,
      (raw) => CreatedLabOrderResult.fromJson(
        Map<String, dynamic>.from(raw as Map),
      ),
    );
  }

  Future<CheckoutResult> createLabOrderCheckout({
    required String orderId,
    required String orderCode,
    required String payeeUserId,
    required num amountVnd,
    required BookingPaymentGateway gateway,
    String returnUrlOverride = 'analoghub://payment-callback',
  }) async {
    final response = await dio.post<dynamic>(
      '/api/v1/payments/checkout-url',
      data: {
        'paymentPurpose': 'LAB_ORDER',
        'referenceId': orderId,
        'referenceCode': orderCode,
        'payeeUserId': payeeUserId,
        'amountVnd': amountVnd,
        'gatewayProvider': gateway.wireValue,
        'locale': 'vn',
        if (gateway == BookingPaymentGateway.vnpay)
          'returnUrlOverride': returnUrlOverride,
      },
    );
    return unwrapApiData(
      response.data,
      (raw) => CheckoutResult.fromJson(Map<String, dynamic>.from(raw as Map)),
    );
  }
}

final bookingRepositoryProvider = Provider<BookingRepository>((ref) {
  return BookingRepository(dio: ref.watch(dioProvider));
});
