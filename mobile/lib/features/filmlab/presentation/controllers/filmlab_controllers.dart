import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/network/api_envelope.dart';
import '../../data/filmlab_repository.dart';
import '../../models/filmlab_models.dart';

class LabDiscoveryState {
  const LabDiscoveryState({
    this.searchContext = HomeSearchContext.labs,
    this.filter = const LabSearchFilter(),
    this.items = const [],
    this.page = 0,
    this.hasNext = false,
    this.totalElements = 0,
    this.isLoading = false,
    this.isLoadingMore = false,
    this.errorMessage,
    this.suggestions = const [],
    this.isAutocompleteLoading = false,
    this.compareLabIds = const [],
    this.selectedMapLabId,
    this.isLocatingGps = false,
    this.gpsMessage,
  });

  final HomeSearchContext searchContext;
  final LabSearchFilter filter;
  final List<LabSearchHit> items;
  final int page;
  final bool hasNext;
  final int totalElements;
  final bool isLoading;
  final bool isLoadingMore;
  final String? errorMessage;
  final List<LabAutocompleteSuggestion> suggestions;
  final bool isAutocompleteLoading;
  final List<String> compareLabIds;
  final String? selectedMapLabId;
  final bool isLocatingGps;
  final String? gpsMessage;

  List<LabSearchHit> get compareLabs => items
      .where((lab) => compareLabIds.contains(lab.labId))
      .toList(growable: false);

  LabSearchHit? get selectedMapLab {
    if (selectedMapLabId == null) return items.isNotEmpty ? items.first : null;
    for (final lab in items) {
      if (lab.labId == selectedMapLabId) return lab;
    }
    return items.isNotEmpty ? items.first : null;
  }

  LabDiscoveryState copyWith({
    HomeSearchContext? searchContext,
    LabSearchFilter? filter,
    List<LabSearchHit>? items,
    int? page,
    bool? hasNext,
    int? totalElements,
    bool? isLoading,
    bool? isLoadingMore,
    String? errorMessage,
    bool clearError = false,
    List<LabAutocompleteSuggestion>? suggestions,
    bool? isAutocompleteLoading,
    List<String>? compareLabIds,
    String? selectedMapLabId,
    bool clearSelectedMapLab = false,
    bool? isLocatingGps,
    String? gpsMessage,
    bool clearGpsMessage = false,
  }) {
    return LabDiscoveryState(
      searchContext: searchContext ?? this.searchContext,
      filter: filter ?? this.filter,
      items: items ?? this.items,
      page: page ?? this.page,
      hasNext: hasNext ?? this.hasNext,
      totalElements: totalElements ?? this.totalElements,
      isLoading: isLoading ?? this.isLoading,
      isLoadingMore: isLoadingMore ?? this.isLoadingMore,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
      suggestions: suggestions ?? this.suggestions,
      isAutocompleteLoading:
          isAutocompleteLoading ?? this.isAutocompleteLoading,
      compareLabIds: compareLabIds ?? this.compareLabIds,
      selectedMapLabId: clearSelectedMapLab
          ? null
          : (selectedMapLabId ?? this.selectedMapLabId),
      isLocatingGps: isLocatingGps ?? this.isLocatingGps,
      gpsMessage: clearGpsMessage ? null : (gpsMessage ?? this.gpsMessage),
    );
  }
}

class LabDiscoveryController extends Notifier<LabDiscoveryState> {
  static const int _pageSize = 10;
  static const int maxCompareLabs = 3;

  @override
  LabDiscoveryState build() {
    Future.microtask(() {
      if (ref.mounted) loadInitial();
    });
    return const LabDiscoveryState(isLoading: true);
  }

  Future<void> loadInitial() async {
    if (!ref.mounted) return;
    state = state.copyWith(isLoading: true, clearError: true);
    try {
      final res = await ref
          .read(filmLabRepositoryProvider)
          .searchLabs(state.filter, page: 0, size: _pageSize);
      if (!ref.mounted) return;
      state = state.copyWith(
        items: res.items,
        page: res.page,
        hasNext: res.hasNext,
        totalElements: res.totalElements,
        isLoading: false,
        clearError: true,
        selectedMapLabId: res.items.isNotEmpty ? res.items.first.labId : null,
      );
    } catch (error) {
      if (!ref.mounted) return;
      state = state.copyWith(
        isLoading: false,
        errorMessage: parseApiError(error),
      );
    }
  }

  Future<void> loadMore() async {
    if (!ref.mounted || state.isLoading || state.isLoadingMore || !state.hasNext) {
      return;
    }
    state = state.copyWith(isLoadingMore: true);
    try {
      final res = await ref
          .read(filmLabRepositoryProvider)
          .searchLabs(state.filter, page: state.page + 1, size: _pageSize);
      if (!ref.mounted) return;
      final seen = state.items.map((e) => e.labId).toSet();
      state = state.copyWith(
        items: [
          ...state.items,
          ...res.items.where((e) => !seen.contains(e.labId)),
        ],
        page: res.page,
        hasNext: res.hasNext,
        totalElements: res.totalElements,
        isLoadingMore: false,
      );
    } catch (_) {
      if (!ref.mounted) return;
      state = state.copyWith(isLoadingMore: false);
    }
  }

  void setSearchContext(HomeSearchContext ctx) {
    state = state.copyWith(searchContext: ctx, suggestions: const []);
  }

  Future<void> setProvince(String? provinceCode) async {
    final clear = provinceCode == null || provinceCode.isEmpty;
    state = state.copyWith(
      filter: state.filter.copyWith(
        provinceCode: clear ? null : provinceCode,
        clearProvince: clear,
      ),
      suggestions: const [],
    );
    await loadInitial();
  }

  Future<void> setQuery(String query) async {
    state = state.copyWith(
      filter: state.filter.copyWith(query: query),
      suggestions: const [],
    );
    await loadInitial();
  }

  Future<void> fetchAutocomplete(String prefix) async {
    final trimmed = prefix.trim();
    if (state.searchContext != HomeSearchContext.labs || trimmed.length < 2) {
      state = state.copyWith(
        suggestions: const [],
        isAutocompleteLoading: false,
      );
      return;
    }
    state = state.copyWith(isAutocompleteLoading: true);
    try {
      final list = await ref
          .read(filmLabRepositoryProvider)
          .autocompleteLabs(
            prefix: trimmed,
            provinceCode: state.filter.provinceCode,
          );
      state = state.copyWith(
        suggestions: list,
        isAutocompleteLoading: false,
      );
    } catch (_) {
      state = state.copyWith(
        suggestions: const [],
        isAutocompleteLoading: false,
      );
    }
  }

  void clearAutocomplete() {
    if (state.suggestions.isEmpty) return;
    state = state.copyWith(suggestions: const []);
  }

  Future<void> toggleProcess(String processCode) async {
    final current = List<String>.from(state.filter.processes);
    if (current.contains(processCode)) {
      current.remove(processCode);
    } else {
      current.add(processCode);
    }
    state = state.copyWith(
      filter: state.filter.copyWith(processes: current),
    );
    await loadInitial();
  }

  Future<void> toggleScanner(String scannerCode) async {
    final current = List<String>.from(state.filter.scannerModels);
    if (current.contains(scannerCode)) {
      current.remove(scannerCode);
    } else {
      current.add(scannerCode);
    }
    state = state.copyWith(
      filter: state.filter.copyWith(scannerModels: current),
    );
    await loadInitial();
  }

  Future<void> togglePrintingOnly() async {
    state = state.copyWith(
      filter: state.filter.copyWith(printingOnly: !state.filter.printingOnly),
    );
    await loadInitial();
  }

  Future<void> setSortBy(LabSortBy sortBy) async {
    if (sortBy == state.filter.sortBy) return;
    state = state.copyWith(filter: state.filter.copyWith(sortBy: sortBy));
    await loadInitial();
  }

  Future<void> toggleNearMe() async {
    if (state.filter.hasGpsLocation) {
      state = state.copyWith(
        filter: state.filter.copyWith(
          clearLocation: true,
          sortBy: LabSortBy.rating,
        ),
        clearGpsMessage: true,
      );
      await loadInitial();
      return;
    }

    state = state.copyWith(isLocatingGps: true, clearGpsMessage: true);
    try {
      final point = await ref.read(labGpsReaderProvider)();
      state = state.copyWith(
        isLocatingGps: false,
        filter: state.filter.copyWith(
          lat: point.latitude,
          lon: point.longitude,
          radiusKm: 25.0,
          sortBy: LabSortBy.distance,
        ),
      );
      await loadInitial();
    } catch (error) {
      state = state.copyWith(
        isLocatingGps: false,
        gpsMessage: parseApiError(error),
      );
    }
  }

  void selectMapLab(String labId) {
    state = state.copyWith(selectedMapLabId: labId);
  }

  /// Chọn/bỏ chọn Lab để so sánh (tối đa 3 phòng Lab). Trả về `false` nếu vượt giới hạn.
  bool toggleCompareLab(String labId) {
    final current = List<String>.from(state.compareLabIds);
    if (current.contains(labId)) {
      current.remove(labId);
      state = state.copyWith(compareLabIds: current);
      return true;
    }
    if (current.length >= maxCompareLabs) {
      return false;
    }
    current.add(labId);
    state = state.copyWith(compareLabIds: current);
    return true;
  }

  void clearCompare() {
    state = state.copyWith(compareLabIds: const []);
  }

  Future<void> resetFilters() async {
    state = state.copyWith(
      filter: const LabSearchFilter(),
      suggestions: const [],
      clearGpsMessage: true,
    );
    await loadInitial();
  }
}

final labDiscoveryControllerProvider =
    NotifierProvider<LabDiscoveryController, LabDiscoveryState>(
      LabDiscoveryController.new,
    );
