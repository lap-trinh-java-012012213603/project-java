import 'dart:math' as math;

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:geolocator/geolocator.dart';

import '../../../core/network/api_envelope.dart';
import '../../../core/network/dio_client.dart';
import '../models/filmlab_models.dart';
import 'curated_filmlab_fallback.dart';

class UserGeoPoint {
  const UserGeoPoint({required this.latitude, required this.longitude});

  final double latitude;
  final double longitude;
}

typedef LabGpsReaderFn = Future<UserGeoPoint> Function();

/// Đọc tọa độ GPS hiện tại qua `geolocator` 14.x (hỗ trợ override trong test).
final labGpsReaderProvider = Provider<LabGpsReaderFn>((ref) {
  return () async {
    final enabled = await Geolocator.isLocationServiceEnabled();
    if (!enabled) {
      throw const ApiException(
        code: 'GPS_DISABLED',
        message: 'Định vị GPS đang tắt. Hãy bật vị trí để tìm Phòng Lab gần bạn.',
      );
    }

    var permission = await Geolocator.checkPermission();
    if (permission == LocationPermission.denied) {
      permission = await Geolocator.requestPermission();
    }
    if (permission == LocationPermission.denied ||
        permission == LocationPermission.deniedForever) {
      throw const ApiException(
        code: 'GPS_DENIED',
        message: 'Bạn chưa cấp quyền truy cập vị trí cho AnalogHub.',
      );
    }

    final pos = await Geolocator.getCurrentPosition(
      locationSettings: const LocationSettings(
        accuracy: LocationAccuracy.medium,
        timeLimit: Duration(seconds: 10),
      ),
    );
    return UserGeoPoint(latitude: pos.latitude, longitude: pos.longitude);
  };
});

class FilmLabRepository {
  FilmLabRepository({required this.dio});

  final Dio dio;

  Future<ApiPage<LabSearchHit>> searchLabs(
    LabSearchFilter filter, {
    int page = 0,
    int size = 12,
    bool allowCuratedFallback = true,
  }) async {
    try {
      final response = await dio.get<dynamic>(
        '/api/v1/search/labs',
        queryParameters: filter.toQueryParameters(page: page, size: size),
      );
      final data = unwrapApiData<dynamic>(response.data);
      if (data is Map) {
        final parsed = ApiPage.fromJson(
          Map<String, dynamic>.from(data),
          (raw) => LabSearchHit.fromJson(Map<String, dynamic>.from(raw as Map)),
        );
        final filteredItems = filter.printingOnly
            ? parsed.items.where((e) => e.supportsPrinting).toList()
            : parsed.items;
        if (filteredItems.isNotEmpty || !allowCuratedFallback) {
          return ApiPage<LabSearchHit>(
            items: filteredItems,
            page: parsed.page,
            size: parsed.size,
            totalElements: filter.printingOnly
                ? filteredItems.length
                : parsed.totalElements,
            totalPages: parsed.totalPages,
            hasNext: parsed.hasNext,
            hasPrevious: parsed.hasPrevious,
          );
        }
      }
    } catch (_) {
      if (!allowCuratedFallback) rethrow;
    }

    return _searchCuratedFallback(filter, page: page, size: size);
  }

  Future<List<LabAutocompleteSuggestion>> autocompleteLabs({
    required String prefix,
    String? provinceCode,
    int limit = 6,
  }) async {
    final clean = prefix.trim();
    if (clean.length < 2) return const [];
    try {
      final response = await dio.get<dynamic>(
        '/api/v1/search/labs/autocomplete',
        queryParameters: {
          'prefix': clean,
          if (provinceCode != null && provinceCode.isNotEmpty)
            'provinceCode': provinceCode,
          'limit': limit,
        },
      );
      final data = unwrapApiData<dynamic>(response.data);
      if (data is Map && data['suggestions'] is List) {
        final list = (data['suggestions'] as List)
            .whereType<Map>()
            .map(
              (e) => LabAutocompleteSuggestion.fromJson(
                Map<String, dynamic>.from(e),
              ),
            )
            .toList();
        if (list.isNotEmpty) return list;
      }
    } catch (_) {
      // Fallback mượt sang danh sách gợi ý chuẩn khi ES chưa sẵn sàng.
    }

    final qLower = clean.toLowerCase();
    return curatedLabs
        .where(
          (lab) =>
              (provinceCode == null ||
                  provinceCode.isEmpty ||
                  lab.provinceCode == provinceCode) &&
              '${lab.name} ${lab.fullAddress}'.toLowerCase().contains(qLower),
        )
        .take(limit)
        .map(
          (lab) => LabAutocompleteSuggestion(
            labId: lab.labId,
            slug: lab.slug,
            name: lab.name,
            shortAddress: lab.fullAddress,
            avgRating: lab.avgRating,
            minPriceVnd: lab.minPriceVnd,
            isAcceptingOrders: lab.isAcceptingOrders,
          ),
        )
        .toList();
  }

  Future<LabDetailData> getLabDetail(
    String slugOrId, {
    bool allowCuratedFallback = true,
  }) async {
    try {
      final response = await dio.get<dynamic>(
        '/api/v1/labs/${Uri.encodeComponent(slugOrId)}',
      );
      final data = unwrapApiData<dynamic>(response.data);
      if (data is Map) {
        final detail = LabDetailData.fromJson(Map<String, dynamic>.from(data));
        if (detail.lab.id.isNotEmpty) return detail;
      }
    } catch (_) {
      if (!allowCuratedFallback) rethrow;
    }
    return buildCuratedLabDetail(slugOrId);
  }

  Future<List<FilmStockItem>> getFilmStocks() async {
    try {
      final response = await dio.get<dynamic>('/api/v1/film-stocks');
      final data = unwrapApiData<dynamic>(response.data);
      if (data is List && data.isNotEmpty) {
        return data
            .whereType<Map>()
            .map((e) => FilmStockItem.fromJson(Map<String, dynamic>.from(e)))
            .toList();
      }
    } catch (_) {
      // Fallback sang danh mục film chuẩn.
    }
    return curatedFilmStocks;
  }

  Future<LabReviewListData> getLabReviews(
    String labId, {
    int? rating,
    bool? hasPhotos,
    int page = 0,
    int size = 10,
  }) async {
    try {
      final response = await dio.get<dynamic>(
        '/api/v1/labs/${Uri.encodeComponent(labId)}/reviews',
        queryParameters: {
          if (rating != null) 'rating': rating,
          if (hasPhotos == true) 'hasPhotos': true,
          'page': page,
          'size': size,
        },
      );
      final data = unwrapApiData<dynamic>(response.data);
      if (data is Map) {
        final parsed = LabReviewListData.fromJson(
          Map<String, dynamic>.from(data),
        );
        if (parsed.items.isNotEmpty || parsed.totalReviews > 0) {
          return parsed;
        }
      }
    } catch (_) {
      // Fallback sang đánh giá mẫu khi backend offline.
    }
    final fallback = buildCuratedLabReviews(labId);
    final filtered = fallback.items.where((rev) {
      if (rating != null && rev.rating != rating) return false;
      if (hasPhotos == true && !rev.hasPhotos) return false;
      return true;
    }).toList();
    return LabReviewListData(
      avgRating: fallback.avgRating,
      totalReviews: fallback.totalReviews,
      ratingDistribution: fallback.ratingDistribution,
      items: filtered,
    );
  }

  Future<LabReviewItem> postLabReview({
    required String labId,
    required int rating,
    required String comment,
    String? orderId,
  }) async {
    final response = await dio.post<dynamic>(
      '/api/v1/labs/${Uri.encodeComponent(labId)}/reviews',
      data: {
        if (orderId != null && orderId.trim().isNotEmpty)
          'orderId': orderId.trim(),
        'rating': rating,
        'comment': comment.trim(),
      },
    );
    final data = unwrapApiData<dynamic>(response.data);
    if (data is Map) {
      return LabReviewItem.fromJson(Map<String, dynamic>.from(data));
    }
    return LabReviewItem(
      id: 'rev-${DateTime.now().millisecondsSinceEpoch}',
      labId: labId,
      authorName: 'Bạn',
      rating: rating,
      comment: comment.trim(),
      createdAt: DateTime.now(),
    );
  }

  Future<String?> openLabConversation({
    required String labId,
    required String ownerUserId,
    required String labName,
    String? initialMessage,
  }) async {
    final response = await dio.post<dynamic>(
      '/api/v1/conversations',
      data: {
        'contextType': 'LAB_ORDER',
        'contextReferenceId': labId,
        'recipientUserId': ownerUserId,
        'contextTitleSnapshot': labName,
        if (initialMessage != null && initialMessage.trim().isNotEmpty)
          'initialMessage': initialMessage.trim(),
      },
    );
    final data = unwrapApiData<dynamic>(response.data);
    if (data is Map) {
      return (data['conversationId'] ?? data['id'])?.toString();
    }
    return null;
  }

  ApiPage<LabSearchHit> _searchCuratedFallback(
    LabSearchFilter filter, {
    required int page,
    required int size,
  }) {
    final qLower = filter.query.trim().toLowerCase();
    final matched = curatedLabs.where((lab) {
      if (filter.provinceCode != null &&
          filter.provinceCode!.isNotEmpty &&
          lab.provinceCode != filter.provinceCode) {
        return false;
      }
      if (filter.processes.isNotEmpty &&
          !filter.processes.any(
            (p) => lab.supportedProcesses
                .map((e) => e.toUpperCase())
                .contains(p.toUpperCase()),
          )) {
        return false;
      }
      if (filter.scannerModels.isNotEmpty &&
          !filter.scannerModels.any(
            (sc) => lab.scannerModels.any(
              (m) => m.toUpperCase().contains(sc.toUpperCase()),
            ),
          )) {
        return false;
      }
      if (filter.formats.isNotEmpty &&
          !filter.formats.any((f) => lab.supportedFormats.contains(f))) {
        return false;
      }
      if (filter.onlyAccepting && !lab.isAcceptingOrders) {
        return false;
      }
      if (filter.printingOnly && !lab.supportsPrinting) {
        return false;
      }
      if (qLower.isNotEmpty) {
        final haystack = '${lab.name} ${lab.fullAddress} ${lab.bio ?? ''}'
            .toLowerCase();
        if (!haystack.contains(qLower)) return false;
      }
      return true;
    }).map((lab) {
      if (filter.hasGpsLocation && lab.hasCoordinates) {
        final dist = _haversineKm(
          filter.lat!,
          filter.lon!,
          lab.latitude!,
          lab.longitude!,
        );
        return LabSearchHit(
          labId: lab.labId,
          slug: lab.slug,
          name: lab.name,
          fullAddress: lab.fullAddress,
          bio: lab.bio,
          districtCode: lab.districtCode,
          provinceCode: lab.provinceCode,
          latitude: lab.latitude,
          longitude: lab.longitude,
          distanceKm: double.parse(dist.toStringAsFixed(1)),
          coverImageUrl: lab.coverImageUrl,
          supportedFormats: lab.supportedFormats,
          supportedProcesses: lab.supportedProcesses,
          scannerModels: lab.scannerModels,
          minPriceVnd: lab.minPriceVnd,
          maxPriceVnd: lab.maxPriceVnd,
          estimatedTurnaroundHours: lab.estimatedTurnaroundHours,
          isAcceptingOrders: lab.isAcceptingOrders,
          avgRating: lab.avgRating,
          reviewCount: lab.reviewCount,
          supportsPrinting: lab.supportsPrinting,
        );
      }
      return lab;
    }).toList();

    matched.sort((a, b) {
      return switch (filter.sortBy) {
        LabSortBy.priceAsc =>
          (a.minPriceVnd ?? 999999).compareTo(b.minPriceVnd ?? 999999),
        LabSortBy.turnaroundAsc => (a.estimatedTurnaroundHours ?? 99)
            .compareTo(b.estimatedTurnaroundHours ?? 99),
        LabSortBy.distance =>
          (a.distanceKm ?? 999.0).compareTo(b.distanceKm ?? 999.0),
        LabSortBy.rating => b.avgRating.compareTo(a.avgRating),
      };
    });

    final totalElements = matched.length;
    final totalPages = size > 0 ? (totalElements / size).ceil() : 1;
    final start = page * size;
    final slice = start < totalElements
        ? matched.sublist(start, math.min(start + size, totalElements))
        : <LabSearchHit>[];

    return ApiPage<LabSearchHit>(
      items: slice,
      page: page,
      size: size,
      totalElements: totalElements,
      totalPages: totalPages == 0 ? 1 : totalPages,
      hasNext: start + slice.length < totalElements,
      hasPrevious: page > 0,
    );
  }

  static double _haversineKm(
    double lat1,
    double lon1,
    double lat2,
    double lon2,
  ) {
    const r = 6371.0;
    final dLat = _deg2Rad(lat2 - lat1);
    final dLon = _deg2Rad(lon2 - lon1);
    final a =
        math.sin(dLat / 2) * math.sin(dLat / 2) +
        math.cos(_deg2Rad(lat1)) *
            math.cos(_deg2Rad(lat2)) *
            math.sin(dLon / 2) *
            math.sin(dLon / 2);
    final c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a));
    return r * c;
  }

  static double _deg2Rad(double deg) => deg * (math.pi / 180.0);
}

final filmLabRepositoryProvider = Provider<FilmLabRepository>((ref) {
  return FilmLabRepository(dio: ref.watch(dioProvider));
});
