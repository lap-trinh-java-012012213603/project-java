import 'package:analoghub_mobile/core/network/api_envelope.dart';
import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('unwrapApiData', () {
    test('unwraps ApiResponse envelope with success=true', () {
      final payload = {
        'success': true,
        'code': 'SUCCESS',
        'message': 'Thành công',
        'data': {'id': 'lab-1', 'name': 'Saigon Analog Lab'},
      };

      final result = unwrapApiData<Map<String, dynamic>>(
        payload,
        (raw) => Map<String, dynamic>.from(raw as Map),
      );
      expect(result['name'], 'Saigon Analog Lab');
    });

    test('passes through bare DTO maps and lists unchanged', () {
      final bareDto = {'id': 'roll-9', 'frames': 36};
      final unwrappedDto = unwrapApiData<Map<String, dynamic>>(bareDto);
      expect(unwrappedDto, bareDto);

      final bareList = ['C41', 'ECN2', 'BW'];
      final unwrappedList = unwrapApiData<List<String>>(bareList);
      expect(unwrappedList, bareList);
    });

    test('throws ApiException with Vietnamese message when envelope success=false', () {
      final errorPayload = {
        'success': false,
        'code': 'INSUFFICIENT_WALLET_BALANCE',
        'message': 'Raw error',
        'data': null,
      };

      expect(
        () => unwrapApiData<dynamic>(errorPayload),
        throwsA(
          isA<ApiException>()
              .having((e) => e.code, 'code', 'INSUFFICIENT_WALLET_BALANCE')
              .having((e) => e.message, 'message', contains('Số dư khả dụng')),
        ),
      );
    });
  });

  group('ApiPage & parseApiError', () {
    test('supports both items and item pagination keys', () {
      final pageA = ApiPage<String>.fromJson(
        {
          'items': ['A', 'B'],
          'page': 0,
          'size': 2,
          'totalElements': 5,
          'totalPages': 3,
        },
        (e) => e.toString(),
      );
      expect(pageA.items, ['A', 'B']);
      expect(pageA.hasNext, isTrue);
      expect(pageA.hasPrevious, isFalse);

      final pageB = ApiPage<String>.fromJson(
        {
          'item': ['C'],
          'page': 1,
          'size': 2,
          'totalElements': 3,
          'totalPages': 2,
        },
        (e) => e.toString(),
      );
      expect(pageB.items, ['C']);
      expect(pageB.hasNext, isFalse);
      expect(pageB.hasPrevious, isTrue);
    });

    test('maps known backend error codes to Vietnamese consumer messages', () {
      final dioErr = DioException(
        requestOptions: RequestOptions(path: '/api/v1/orders'),
        response: Response<dynamic>(
          requestOptions: RequestOptions(path: '/api/v1/orders'),
          statusCode: 409,
          data: {
            'success': false,
            'code': 'LAB_CAPACITY_EXCEEDED',
            'message': 'Capacity exceeded',
          },
        ),
        type: DioExceptionType.badResponse,
      );

      expect(parseApiError(dioErr), contains('Phòng Lab đã nhận đủ'));
    });
  });
}
