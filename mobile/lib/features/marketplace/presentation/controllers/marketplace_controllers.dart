import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/network/api_envelope.dart';
import '../../../../core/storage/auth_session.dart';
import '../../data/marketplace_repository.dart';
import '../../models/marketplace_models.dart';

enum MarketplaceViewTab { explore, myListings }

class MarketplaceFeedState {
  const MarketplaceFeedState({
    this.activeTab = MarketplaceViewTab.explore,
    this.filter = const ListingSearchFilter(),
    this.items = const [],
    this.page = 0,
    this.hasNext = false,
    this.totalElements = 0,
    this.isLoading = false,
    this.isLoadingMore = false,
    this.errorMessage,
    this.savedListingIds = const {},
    this.myItems = const [],
    this.myPage = 0,
    this.myHasNext = false,
    this.myStatusFilter = MyListingStatusFilter.all,
    this.isLoadingMy = false,
    this.isLoadingMoreMy = false,
    this.myErrorMessage,
  });

  final MarketplaceViewTab activeTab;
  final ListingSearchFilter filter;
  final List<ListingSummary> items;
  final int page;
  final bool hasNext;
  final int totalElements;
  final bool isLoading;
  final bool isLoadingMore;
  final String? errorMessage;
  final Set<String> savedListingIds;

  final List<ListingSummary> myItems;
  final int myPage;
  final bool myHasNext;
  final MyListingStatusFilter myStatusFilter;
  final bool isLoadingMy;
  final bool isLoadingMoreMy;
  final String? myErrorMessage;

  List<ListingSummary> get filteredMyItems {
    return myItems
        .where((item) => myStatusFilter.matches(item.status))
        .toList();
  }

  MarketplaceFeedState copyWith({
    MarketplaceViewTab? activeTab,
    ListingSearchFilter? filter,
    List<ListingSummary>? items,
    int? page,
    bool? hasNext,
    int? totalElements,
    bool? isLoading,
    bool? isLoadingMore,
    String? errorMessage,
    bool clearError = false,
    Set<String>? savedListingIds,
    List<ListingSummary>? myItems,
    int? myPage,
    bool? myHasNext,
    MyListingStatusFilter? myStatusFilter,
    bool? isLoadingMy,
    bool? isLoadingMoreMy,
    String? myErrorMessage,
    bool clearMyError = false,
  }) {
    return MarketplaceFeedState(
      activeTab: activeTab ?? this.activeTab,
      filter: filter ?? this.filter,
      items: items ?? this.items,
      page: page ?? this.page,
      hasNext: hasNext ?? this.hasNext,
      totalElements: totalElements ?? this.totalElements,
      isLoading: isLoading ?? this.isLoading,
      isLoadingMore: isLoadingMore ?? this.isLoadingMore,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
      savedListingIds: savedListingIds ?? this.savedListingIds,
      myItems: myItems ?? this.myItems,
      myPage: myPage ?? this.myPage,
      myHasNext: myHasNext ?? this.myHasNext,
      myStatusFilter: myStatusFilter ?? this.myStatusFilter,
      isLoadingMy: isLoadingMy ?? this.isLoadingMy,
      isLoadingMoreMy: isLoadingMoreMy ?? this.isLoadingMoreMy,
      myErrorMessage:
          clearMyError ? null : (myErrorMessage ?? this.myErrorMessage),
    );
  }
}

class MarketplaceFeedController extends Notifier<MarketplaceFeedState> {
  static const int _pageSize = 12;

  @override
  MarketplaceFeedState build() {
    ref.watch(authSessionProvider.select((s) => s.isAuthenticated));
    Future.microtask(loadInitial);
    return const MarketplaceFeedState(isLoading: true);
  }

  Future<void> loadInitial() async {
    state = state.copyWith(isLoading: true, clearError: true);
    try {
      final res = await ref
          .read(marketplaceRepositoryProvider)
          .searchListings(state.filter, page: 0, size: _pageSize);
      state = state.copyWith(
        items: res.items,
        page: res.page,
        hasNext: res.hasNext,
        totalElements: res.totalElements,
        isLoading: false,
        clearError: true,
      );
    } catch (error) {
      state = state.copyWith(
        isLoading: false,
        errorMessage: parseApiError(error),
      );
    }
  }

  Future<void> loadMore() async {
    if (state.isLoading || state.isLoadingMore || !state.hasNext) return;
    state = state.copyWith(isLoadingMore: true);
    try {
      final nextPage = state.page + 1;
      final res = await ref
          .read(marketplaceRepositoryProvider)
          .searchListings(state.filter, page: nextPage, size: _pageSize);
      final seen = state.items.map((e) => e.listingId).toSet();
      final merged = [
        ...state.items,
        ...res.items.where((e) => !seen.contains(e.listingId)),
      ];
      state = state.copyWith(
        items: merged,
        page: res.page,
        hasNext: res.hasNext,
        totalElements: res.totalElements,
        isLoadingMore: false,
      );
    } catch (_) {
      state = state.copyWith(isLoadingMore: false);
    }
  }

  Future<void> switchTab(MarketplaceViewTab tab) async {
    if (tab == state.activeTab) return;
    state = state.copyWith(activeTab: tab);
    if (tab == MarketplaceViewTab.myListings) {
      await loadMyListings();
    }
  }

  Future<void> applyFilter(ListingSearchFilter nextFilter) async {
    state = state.copyWith(filter: nextFilter);
    await loadInitial();
  }

  Future<void> setQuery(String query) async {
    if (query.trim() == state.filter.query.trim()) return;
    await applyFilter(state.filter.copyWith(query: query));
  }

  Future<void> selectCategoryChip({
    String? category,
    bool swapOnly = false,
  }) async {
    if (swapOnly) {
      final toggled = !state.filter.allowSwapOnly;
      await applyFilter(
        state.filter.copyWith(clearCategory: true, allowSwapOnly: toggled),
      );
      return;
    }
    final isSame = category == state.filter.category && !state.filter.allowSwapOnly;
    await applyFilter(
      state.filter.copyWith(
        category: isSame ? null : category,
        clearCategory: isSame || category == null,
        allowSwapOnly: false,
      ),
    );
  }

  Future<void> resetFilters() async {
    await applyFilter(const ListingSearchFilter());
  }

  void toggleSaved(String listingId) {
    final updated = Set<String>.from(state.savedListingIds);
    if (!updated.add(listingId)) {
      updated.remove(listingId);
    }
    state = state.copyWith(savedListingIds: updated);
  }

  void setMyStatusFilter(MyListingStatusFilter filter) {
    state = state.copyWith(myStatusFilter: filter);
  }

  Future<void> loadMyListings() async {
    final isAuth = ref.read(authSessionProvider).isAuthenticated;
    if (!isAuth) {
      state = state.copyWith(myItems: const [], isLoadingMy: false);
      return;
    }
    state = state.copyWith(isLoadingMy: true, clearMyError: true);
    try {
      final res = await ref
          .read(marketplaceRepositoryProvider)
          .getMyListings(page: 0, size: 20);
      state = state.copyWith(
        myItems: res.items,
        myPage: res.page,
        myHasNext: res.hasNext,
        isLoadingMy: false,
        clearMyError: true,
      );
    } catch (error) {
      state = state.copyWith(
        isLoadingMy: false,
        myErrorMessage: parseApiError(error),
      );
    }
  }

  Future<void> loadMoreMyListings() async {
    if (state.isLoadingMy || state.isLoadingMoreMy || !state.myHasNext) return;
    state = state.copyWith(isLoadingMoreMy: true);
    try {
      final nextPage = state.myPage + 1;
      final res = await ref
          .read(marketplaceRepositoryProvider)
          .getMyListings(page: nextPage, size: 20);
      final seen = state.myItems.map((e) => e.listingId).toSet();
      state = state.copyWith(
        myItems: [
          ...state.myItems,
          ...res.items.where((e) => !seen.contains(e.listingId)),
        ],
        myPage: res.page,
        myHasNext: res.hasNext,
        isLoadingMoreMy: false,
      );
    } catch (_) {
      state = state.copyWith(isLoadingMoreMy: false);
    }
  }
}

final marketplaceFeedControllerProvider =
    NotifierProvider<MarketplaceFeedController, MarketplaceFeedState>(
      MarketplaceFeedController.new,
    );

class ListingDetailState {
  const ListingDetailState({
    required this.slugOrId,
    this.detail,
    this.receivedOffers = const [],
    this.isLoading = false,
    this.isMutating = false,
    this.errorMessage,
  });

  final String slugOrId;
  final ListingDetail? detail;
  final List<OfferSummaryItem> receivedOffers;
  final bool isLoading;
  final bool isMutating;
  final String? errorMessage;

  ListingDetailState copyWith({
    ListingDetail? detail,
    List<OfferSummaryItem>? receivedOffers,
    bool? isLoading,
    bool? isMutating,
    String? errorMessage,
    bool clearError = false,
  }) {
    return ListingDetailState(
      slugOrId: slugOrId,
      detail: detail ?? this.detail,
      receivedOffers: receivedOffers ?? this.receivedOffers,
      isLoading: isLoading ?? this.isLoading,
      isMutating: isMutating ?? this.isMutating,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
    );
  }
}

class ListingDetailController extends Notifier<ListingDetailState> {
  ListingDetailController(this.slugOrId);

  final String slugOrId;

  @override
  ListingDetailState build() {
    ref.watch(authSessionProvider.select((s) => s.user?.id));
    Future.microtask(load);
    return ListingDetailState(slugOrId: slugOrId, isLoading: true);
  }

  Future<void> load({bool silent = false}) async {
    if (!silent) {
      state = state.copyWith(isLoading: true, clearError: true);
    }
    try {
      final repo = ref.read(marketplaceRepositoryProvider);
      final detail = await repo.getListingDetail(slugOrId);
      final currentUserId = ref.read(authSessionProvider).user?.id;
      var offers = <OfferSummaryItem>[];
      if (currentUserId != null &&
          currentUserId.isNotEmpty &&
          currentUserId == detail.sellerProfile.userId) {
        try {
          offers = await repo.getListingOffers(detail.id);
        } catch (_) {
          offers = const [];
        }
      }
      state = state.copyWith(
        detail: detail,
        receivedOffers: offers,
        isLoading: false,
        clearError: true,
      );
    } catch (error) {
      state = state.copyWith(
        isLoading: false,
        errorMessage: parseApiError(error),
      );
    }
  }

  Future<OfferCreatedResult> submitOffer(CreateOfferPayload payload) async {
    final detail = state.detail;
    if (detail == null) {
      throw const ApiException(
        code: 'LISTING_NOT_LOADED',
        message: 'Chưa tải được thông tin thiết bị.',
      );
    }
    state = state.copyWith(isMutating: true);
    try {
      final created = await ref
          .read(marketplaceRepositoryProvider)
          .submitOffer(detail.id, payload);
      await load(silent: true);
      return created;
    } finally {
      state = state.copyWith(isMutating: false);
    }
  }

  Future<void> respondToOffer(
    String offerId, {
    required String action,
    num? counterAmountVnd,
    String? responseNote,
  }) async {
    state = state.copyWith(isMutating: true);
    try {
      await ref.read(marketplaceRepositoryProvider).respondToOffer(
            offerId,
            action: action,
            counterAmountVnd: counterAmountVnd,
            responseNote: responseNote,
          );
      await load(silent: true);
    } finally {
      state = state.copyWith(isMutating: false);
    }
  }

  Future<void> deleteListing() async {
    final detail = state.detail;
    if (detail == null) return;
    state = state.copyWith(isMutating: true);
    try {
      await ref.read(marketplaceRepositoryProvider).deleteListing(detail.id);
      await ref.read(marketplaceFeedControllerProvider.notifier).loadInitial();
      await ref
          .read(marketplaceFeedControllerProvider.notifier)
          .loadMyListings();
    } finally {
      state = state.copyWith(isMutating: false);
    }
  }
}

final listingDetailControllerProvider = NotifierProvider.autoDispose
    .family<ListingDetailController, ListingDetailState, String>(
      ListingDetailController.new,
    );
