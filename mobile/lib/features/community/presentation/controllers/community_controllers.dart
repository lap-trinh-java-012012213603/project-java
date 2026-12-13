import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/network/api_envelope.dart';
import '../../data/community_repository.dart';
import '../../models/community_models.dart';

class CommunityHubState {
  const CommunityHubState({
    this.articles = const [],
    this.isLoadingArticles = false,
    this.isLoadingMoreArticles = false,
    this.articlesPage = 0,
    this.articlesHasNext = false,
    this.articlesError,
    this.selectedCategory,
    this.articleKeyword = '',
    this.likedArticleIds = const {},
    this.discussions = const [],
    this.isLoadingDiscussions = false,
    this.isLoadingMoreDiscussions = false,
    this.discussionsPage = 0,
    this.discussionsHasNext = false,
    this.discussionsError,
    this.selectedPostType,
    this.unansweredOnly = false,
    this.discussionSortBy = 'LATEST',
    this.workshops = const [],
    this.isLoadingWorkshops = false,
    this.workshopsError,
    this.selectedWorkshopType,
    this.freeWorkshopsOnly = false,
    this.registeredTickets = const {},
    this.registeringWorkshopIds = const {},
    this.isSubmittingPost = false,
  });

  final List<ExpertArticleSummary> articles;
  final bool isLoadingArticles;
  final bool isLoadingMoreArticles;
  final int articlesPage;
  final bool articlesHasNext;
  final String? articlesError;
  final String? selectedCategory;
  final String articleKeyword;
  final Set<String> likedArticleIds;

  final List<DiscussionPostSummary> discussions;
  final bool isLoadingDiscussions;
  final bool isLoadingMoreDiscussions;
  final int discussionsPage;
  final bool discussionsHasNext;
  final String? discussionsError;
  final String? selectedPostType;
  final bool unansweredOnly;
  final String discussionSortBy;

  final List<WorkshopItem> workshops;
  final bool isLoadingWorkshops;
  final String? workshopsError;
  final String? selectedWorkshopType;
  final bool freeWorkshopsOnly;

  final Map<String, WorkshopRegistrationTicket> registeredTickets;
  final Set<String> registeringWorkshopIds;
  final bool isSubmittingPost;

  List<WorkshopRegistrationTicket> get ticketsList {
    final items = registeredTickets.values.toList();
    items.sort((a, b) {
      final at = a.startTime ?? a.createdAt ?? DateTime(2000);
      final bt = b.startTime ?? b.createdAt ?? DateTime(2000);
      return bt.compareTo(at);
    });
    return items;
  }

  CommunityHubState copyWith({
    List<ExpertArticleSummary>? articles,
    bool? isLoadingArticles,
    bool? isLoadingMoreArticles,
    int? articlesPage,
    bool? articlesHasNext,
    String? articlesError,
    bool clearArticlesError = false,
    String? selectedCategory,
    bool clearCategory = false,
    String? articleKeyword,
    Set<String>? likedArticleIds,
    List<DiscussionPostSummary>? discussions,
    bool? isLoadingDiscussions,
    bool? isLoadingMoreDiscussions,
    int? discussionsPage,
    bool? discussionsHasNext,
    String? discussionsError,
    bool clearDiscussionsError = false,
    String? selectedPostType,
    bool clearPostType = false,
    bool? unansweredOnly,
    String? discussionSortBy,
    List<WorkshopItem>? workshops,
    bool? isLoadingWorkshops,
    String? workshopsError,
    bool clearWorkshopsError = false,
    String? selectedWorkshopType,
    bool clearWorkshopType = false,
    bool? freeWorkshopsOnly,
    Map<String, WorkshopRegistrationTicket>? registeredTickets,
    Set<String>? registeringWorkshopIds,
    bool? isSubmittingPost,
  }) {
    return CommunityHubState(
      articles: articles ?? this.articles,
      isLoadingArticles: isLoadingArticles ?? this.isLoadingArticles,
      isLoadingMoreArticles:
          isLoadingMoreArticles ?? this.isLoadingMoreArticles,
      articlesPage: articlesPage ?? this.articlesPage,
      articlesHasNext: articlesHasNext ?? this.articlesHasNext,
      articlesError: clearArticlesError
          ? null
          : (articlesError ?? this.articlesError),
      selectedCategory: clearCategory
          ? null
          : (selectedCategory ?? this.selectedCategory),
      articleKeyword: articleKeyword ?? this.articleKeyword,
      likedArticleIds: likedArticleIds ?? this.likedArticleIds,
      discussions: discussions ?? this.discussions,
      isLoadingDiscussions: isLoadingDiscussions ?? this.isLoadingDiscussions,
      isLoadingMoreDiscussions:
          isLoadingMoreDiscussions ?? this.isLoadingMoreDiscussions,
      discussionsPage: discussionsPage ?? this.discussionsPage,
      discussionsHasNext: discussionsHasNext ?? this.discussionsHasNext,
      discussionsError: clearDiscussionsError
          ? null
          : (discussionsError ?? this.discussionsError),
      selectedPostType: clearPostType
          ? null
          : (selectedPostType ?? this.selectedPostType),
      unansweredOnly: unansweredOnly ?? this.unansweredOnly,
      discussionSortBy: discussionSortBy ?? this.discussionSortBy,
      workshops: workshops ?? this.workshops,
      isLoadingWorkshops: isLoadingWorkshops ?? this.isLoadingWorkshops,
      workshopsError: clearWorkshopsError
          ? null
          : (workshopsError ?? this.workshopsError),
      selectedWorkshopType: clearWorkshopType
          ? null
          : (selectedWorkshopType ?? this.selectedWorkshopType),
      freeWorkshopsOnly: freeWorkshopsOnly ?? this.freeWorkshopsOnly,
      registeredTickets: registeredTickets ?? this.registeredTickets,
      registeringWorkshopIds:
          registeringWorkshopIds ?? this.registeringWorkshopIds,
      isSubmittingPost: isSubmittingPost ?? this.isSubmittingPost,
    );
  }
}

class WorkshopTicketsController
    extends Notifier<Map<String, WorkshopRegistrationTicket>> {
  bool _hydrated = false;

  @override
  Map<String, WorkshopRegistrationTicket> build() {
    if (!_hydrated) {
      _hydrated = true;
      Future.microtask(hydrate);
    }
    return const {};
  }

  WorkshopTicketLocalStore get _store =>
      ref.read(workshopTicketLocalStoreProvider);

  Future<void> hydrate() async {
    final stored = await _store.readTickets();
    if (stored.isEmpty) return;
    state = {for (final t in stored) t.workshopId: t};
  }

  Future<void> saveTicket(WorkshopRegistrationTicket ticket) async {
    final next = Map<String, WorkshopRegistrationTicket>.from(state)
      ..[ticket.workshopId] = ticket;
    state = next;
    await _store.saveTickets(next.values.toList());
  }
}

final workshopTicketsControllerProvider =
    NotifierProvider<
      WorkshopTicketsController,
      Map<String, WorkshopRegistrationTicket>
    >(WorkshopTicketsController.new);

class CommunityHubController extends Notifier<CommunityHubState> {
  bool _initialized = false;

  @override
  CommunityHubState build() {
    if (!_initialized) {
      _initialized = true;
      Future.microtask(_bootstrap);
    }
    return const CommunityHubState(
      isLoadingArticles: true,
      isLoadingDiscussions: true,
      isLoadingWorkshops: true,
    );
  }

  CommunityRepository get _repo => ref.read(communityRepositoryProvider);

  Future<void> _bootstrap() async {
    await hydrateTickets();
    await Future.wait([loadArticles(), loadDiscussions(), loadWorkshops()]);
  }

  Future<void> hydrateTickets() async {
    await ref.read(workshopTicketsControllerProvider.notifier).hydrate();
    final map = ref.read(workshopTicketsControllerProvider);
    if (map.isNotEmpty) {
      state = state.copyWith(registeredTickets: map);
    }
  }

  Future<void> loadArticles({bool silent = false}) async {
    if (!silent) {
      state = state.copyWith(isLoadingArticles: true, clearArticlesError: true);
    }
    try {
      final pageData = await _repo.fetchArticles(
        category: state.selectedCategory,
        keyword: state.articleKeyword,
        page: 0,
      );
      state = state.copyWith(
        articles: pageData.items,
        articlesPage: pageData.page,
        articlesHasNext: pageData.hasNext,
        isLoadingArticles: false,
        clearArticlesError: true,
      );
    } catch (error) {
      state = state.copyWith(
        isLoadingArticles: false,
        articlesError: parseApiError(error),
      );
    }
  }

  Future<void> loadMoreArticles() async {
    if (state.isLoadingArticles ||
        state.isLoadingMoreArticles ||
        !state.articlesHasNext) {
      return;
    }
    state = state.copyWith(isLoadingMoreArticles: true);
    try {
      final nextPage = state.articlesPage + 1;
      final pageData = await _repo.fetchArticles(
        category: state.selectedCategory,
        keyword: state.articleKeyword,
        page: nextPage,
      );
      state = state.copyWith(
        articles: [...state.articles, ...pageData.items],
        articlesPage: pageData.page,
        articlesHasNext: pageData.hasNext,
        isLoadingMoreArticles: false,
      );
    } catch (_) {
      state = state.copyWith(isLoadingMoreArticles: false);
    }
  }

  Future<void> setArticleCategory(String? category) async {
    if (category == null || category.isEmpty) {
      state = state.copyWith(clearCategory: true);
    } else {
      state = state.copyWith(selectedCategory: category);
    }
    await loadArticles();
  }

  Future<void> setArticleKeyword(String keyword) async {
    state = state.copyWith(articleKeyword: keyword.trim());
    await loadArticles();
  }

  Future<void> toggleArticleLikeFromFeed(ExpertArticleSummary article) async {
    final currentlyLiked = state.likedArticleIds.contains(article.id);
    final nextActive = !currentlyLiked;
    final res = await _repo.toggleReaction(
      targetType: 'EXPERT_ARTICLE',
      targetId: article.id,
      reactionType: 'LIKE',
      active: nextActive,
    );
    final nextLiked = Set<String>.from(state.likedArticleIds);
    if (res.active) {
      nextLiked.add(article.id);
    } else {
      nextLiked.remove(article.id);
    }
    final nextArticles = state.articles.map((item) {
      if (item.id != article.id) return item;
      return item.copyWith(likeCount: res.currentCount);
    }).toList();
    state = state.copyWith(
      likedArticleIds: nextLiked,
      articles: nextArticles,
    );
  }

  Future<void> loadDiscussions({bool silent = false}) async {
    if (!silent) {
      state = state.copyWith(
        isLoadingDiscussions: true,
        clearDiscussionsError: true,
      );
    }
    try {
      final pageData = await _repo.fetchDiscussions(
        postType: state.selectedPostType,
        unansweredOnly: state.unansweredOnly,
        sortBy: state.discussionSortBy,
        page: 0,
      );
      state = state.copyWith(
        discussions: pageData.items,
        discussionsPage: pageData.page,
        discussionsHasNext: pageData.hasNext,
        isLoadingDiscussions: false,
        clearDiscussionsError: true,
      );
    } catch (error) {
      state = state.copyWith(
        isLoadingDiscussions: false,
        discussionsError: parseApiError(error),
      );
    }
  }

  Future<void> loadMoreDiscussions() async {
    if (state.isLoadingDiscussions ||
        state.isLoadingMoreDiscussions ||
        !state.discussionsHasNext) {
      return;
    }
    state = state.copyWith(isLoadingMoreDiscussions: true);
    try {
      final nextPage = state.discussionsPage + 1;
      final pageData = await _repo.fetchDiscussions(
        postType: state.selectedPostType,
        unansweredOnly: state.unansweredOnly,
        sortBy: state.discussionSortBy,
        page: nextPage,
      );
      state = state.copyWith(
        discussions: [...state.discussions, ...pageData.items],
        discussionsPage: pageData.page,
        discussionsHasNext: pageData.hasNext,
        isLoadingMoreDiscussions: false,
      );
    } catch (_) {
      state = state.copyWith(isLoadingMoreDiscussions: false);
    }
  }

  Future<void> setDiscussionType(String? postType) async {
    if (postType == null || postType.isEmpty) {
      state = state.copyWith(clearPostType: true);
    } else {
      state = state.copyWith(selectedPostType: postType);
    }
    await loadDiscussions();
  }

  Future<void> setUnansweredOnly(bool value) async {
    state = state.copyWith(unansweredOnly: value);
    await loadDiscussions();
  }

  Future<DiscussionPostDetail> createDiscussion({
    required String postType,
    required String title,
    required String bodyMarkdown,
    String? attachedArchiveFrameId,
  }) async {
    state = state.copyWith(isSubmittingPost: true);
    try {
      final created = await _repo.createDiscussion(
        postType: postType,
        title: title,
        bodyMarkdown: bodyMarkdown,
        attachedArchiveFrameId: attachedArchiveFrameId,
      );
      final summary = DiscussionPostSummary(
        id: created.id,
        postType: created.postType,
        title: created.title,
        excerpt: created.bodyMarkdown.length > 140
            ? '${created.bodyMarkdown.substring(0, 140)}...'
            : created.bodyMarkdown,
        author: created.author,
        attachedArchiveFrameId: created.attachedFrame?.frameId,
        hasAcceptedAnswer: created.hasAcceptedAnswer,
        likeCount: created.likeCount,
        commentCount: created.commentCount,
        createdAt: created.createdAt ?? DateTime.now(),
      );
      state = state.copyWith(
        discussions: [summary, ...state.discussions],
        isSubmittingPost: false,
      );
      return created;
    } finally {
      state = state.copyWith(isSubmittingPost: false);
    }
  }

  Future<void> loadWorkshops({bool silent = false}) async {
    if (!silent) {
      state = state.copyWith(
        isLoadingWorkshops: true,
        clearWorkshopsError: true,
      );
    }
    try {
      final pageData = await _repo.fetchWorkshops(
        workshopType: state.selectedWorkshopType,
        freeOnly: state.freeWorkshopsOnly,
        page: 0,
      );
      state = state.copyWith(
        workshops: pageData.items,
        isLoadingWorkshops: false,
        clearWorkshopsError: true,
      );
    } catch (error) {
      state = state.copyWith(
        isLoadingWorkshops: false,
        workshopsError: parseApiError(error),
      );
    }
  }

  Future<void> setWorkshopType(String? type) async {
    if (type == null || type.isEmpty) {
      state = state.copyWith(clearWorkshopType: true);
    } else {
      state = state.copyWith(selectedWorkshopType: type);
    }
    await loadWorkshops();
  }

  Future<void> setFreeWorkshopsOnly(bool value) async {
    state = state.copyWith(freeWorkshopsOnly: value);
    await loadWorkshops();
  }

  Future<WorkshopRegistrationTicket> registerWorkshop(
    WorkshopItem workshop,
  ) async {
    final registering = Set<String>.from(state.registeringWorkshopIds)
      ..add(workshop.id);
    state = state.copyWith(registeringWorkshopIds: registering);
    try {
      final rawTicket = await _repo.registerWorkshop(workshop.id);
      final ticket = rawTicket.enrichWithWorkshop(workshop);

      await ref
          .read(workshopTicketsControllerProvider.notifier)
          .saveTicket(ticket);
      final nextTickets = ref.read(workshopTicketsControllerProvider);

      final nextWorkshops = state.workshops.map((item) {
        if (item.id != workshop.id) return item;
        final nextCur = (item.currentParticipants + 1).clamp(
          0,
          item.maxParticipants,
        );
        final nextRem = (item.remainingSlots - 1).clamp(
          0,
          item.maxParticipants,
        );
        return item.copyWith(
          currentParticipants: nextCur,
          remainingSlots: nextRem,
          status: nextRem == 0 ? 'FULL' : item.status,
        );
      }).toList();

      final doneRegistering = Set<String>.from(state.registeringWorkshopIds)
        ..remove(workshop.id);
      state = state.copyWith(
        registeredTickets: nextTickets,
        workshops: nextWorkshops,
        registeringWorkshopIds: doneRegistering,
      );
      return ticket;
    } catch (_) {
      final doneRegistering = Set<String>.from(state.registeringWorkshopIds)
        ..remove(workshop.id);
      state = state.copyWith(registeringWorkshopIds: doneRegistering);
      rethrow;
    }
  }
}

final communityHubControllerProvider =
    NotifierProvider<CommunityHubController, CommunityHubState>(
      CommunityHubController.new,
    );

// ---------------- Article Detail Controller ----------------

class ArticleDetailState {
  const ArticleDetailState({
    this.article,
    this.comments = const [],
    this.isLoading = true,
    this.isSubmittingComment = false,
    this.errorMessage,
  });

  final ExpertArticleDetail? article;
  final List<CommunityComment> comments;
  final bool isLoading;
  final bool isSubmittingComment;
  final String? errorMessage;

  ArticleDetailState copyWith({
    ExpertArticleDetail? article,
    List<CommunityComment>? comments,
    bool? isLoading,
    bool? isSubmittingComment,
    String? errorMessage,
    bool clearError = false,
  }) {
    return ArticleDetailState(
      article: article ?? this.article,
      comments: comments ?? this.comments,
      isLoading: isLoading ?? this.isLoading,
      isSubmittingComment: isSubmittingComment ?? this.isSubmittingComment,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
    );
  }
}

class ArticleDetailController extends Notifier<ArticleDetailState> {
  ArticleDetailController(this.slugOrId);

  final String slugOrId;
  bool _loaded = false;

  @override
  ArticleDetailState build() {
    if (!_loaded) {
      _loaded = true;
      Future.microtask(load);
    }
    return const ArticleDetailState(isLoading: true);
  }

  CommunityRepository get _repo => ref.read(communityRepositoryProvider);

  Future<void> load({bool silent = false}) async {
    if (!silent) {
      state = state.copyWith(isLoading: true, clearError: true);
    }
    try {
      final detail = await _repo.fetchArticleDetail(slugOrId);
      final commentsPage = await _repo.fetchComments(
        targetType: 'EXPERT_ARTICLE',
        targetId: detail.id,
      );
      state = state.copyWith(
        article: detail,
        comments: commentsPage.items,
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

  Future<void> toggleLike() async {
    final current = state.article;
    if (current == null) return;
    final res = await _repo.toggleReaction(
      targetType: 'EXPERT_ARTICLE',
      targetId: current.id,
      reactionType: 'LIKE',
      active: !current.likedByMe,
    );
    state = state.copyWith(
      article: current.copyWith(
        likedByMe: res.active,
        likeCount: res.currentCount,
      ),
    );
  }

  Future<void> toggleBookmark() async {
    final current = state.article;
    if (current == null) return;
    final res = await _repo.toggleReaction(
      targetType: 'EXPERT_ARTICLE',
      targetId: current.id,
      reactionType: 'BOOKMARK',
      active: !current.bookmarkedByMe,
    );
    state = state.copyWith(
      article: current.copyWith(
        bookmarkedByMe: res.active,
        bookmarkCount: res.currentCount,
      ),
    );
  }

  Future<void> addComment(String content, {String? parentCommentId}) async {
    final current = state.article;
    if (current == null || content.trim().length < 2) return;
    state = state.copyWith(isSubmittingComment: true);
    try {
      final created = await _repo.createComment(
        targetType: 'EXPERT_ARTICLE',
        targetId: current.id,
        parentCommentId: parentCommentId,
        content: content.trim(),
      );
      final updatedComments = _insertComment(
        state.comments,
        created,
        parentCommentId: parentCommentId,
      );
      state = state.copyWith(
        comments: updatedComments,
        article: current.copyWith(commentCount: current.commentCount + 1),
        isSubmittingComment: false,
      );
    } finally {
      state = state.copyWith(isSubmittingComment: false);
    }
  }

  Future<void> toggleCommentHelpful(CommunityComment comment) async {
    final res = await _repo.toggleReaction(
      targetType: 'COMMENT',
      targetId: comment.id,
      reactionType: 'HELPFUL',
      active: !comment.helpfulByMe,
    );
    state = state.copyWith(
      comments: _updateCommentHelpful(
        state.comments,
        comment.id,
        active: res.active,
        count: res.currentCount,
      ),
    );
  }
}

final articleDetailControllerProvider = NotifierProvider.autoDispose
    .family<ArticleDetailController, ArticleDetailState, String>(
      ArticleDetailController.new,
    );

// ---------------- Discussion Detail Controller ----------------

class DiscussionDetailState {
  const DiscussionDetailState({
    this.discussion,
    this.comments = const [],
    this.isLoading = true,
    this.isSubmittingComment = false,
    this.isAcceptingAnswer = false,
    this.errorMessage,
  });

  final DiscussionPostDetail? discussion;
  final List<CommunityComment> comments;
  final bool isLoading;
  final bool isSubmittingComment;
  final bool isAcceptingAnswer;
  final String? errorMessage;

  DiscussionDetailState copyWith({
    DiscussionPostDetail? discussion,
    List<CommunityComment>? comments,
    bool? isLoading,
    bool? isSubmittingComment,
    bool? isAcceptingAnswer,
    String? errorMessage,
    bool clearError = false,
  }) {
    return DiscussionDetailState(
      discussion: discussion ?? this.discussion,
      comments: comments ?? this.comments,
      isLoading: isLoading ?? this.isLoading,
      isSubmittingComment: isSubmittingComment ?? this.isSubmittingComment,
      isAcceptingAnswer: isAcceptingAnswer ?? this.isAcceptingAnswer,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
    );
  }
}

class DiscussionDetailController extends Notifier<DiscussionDetailState> {
  DiscussionDetailController(this.discussionId);

  final String discussionId;
  bool _loaded = false;

  @override
  DiscussionDetailState build() {
    if (!_loaded) {
      _loaded = true;
      Future.microtask(load);
    }
    return const DiscussionDetailState(isLoading: true);
  }

  CommunityRepository get _repo => ref.read(communityRepositoryProvider);

  Future<void> load({bool silent = false}) async {
    if (!silent) {
      state = state.copyWith(isLoading: true, clearError: true);
    }
    try {
      final detail = await _repo.fetchDiscussionDetail(discussionId);
      final commentsPage = await _repo.fetchComments(
        targetType: 'DISCUSSION_POST',
        targetId: detail.id,
      );
      state = state.copyWith(
        discussion: detail,
        comments: commentsPage.items,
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

  Future<void> toggleLike() async {
    final current = state.discussion;
    if (current == null) return;
    final res = await _repo.toggleReaction(
      targetType: 'DISCUSSION_POST',
      targetId: current.id,
      reactionType: 'LIKE',
      active: !current.likedByMe,
    );
    state = state.copyWith(
      discussion: current.copyWith(
        likedByMe: res.active,
        likeCount: res.currentCount,
      ),
    );
  }

  Future<void> toggleBookmark() async {
    final current = state.discussion;
    if (current == null) return;
    final res = await _repo.toggleReaction(
      targetType: 'DISCUSSION_POST',
      targetId: current.id,
      reactionType: 'BOOKMARK',
      active: !current.bookmarkedByMe,
    );
    state = state.copyWith(
      discussion: current.copyWith(bookmarkedByMe: res.active),
    );
  }

  Future<void> addComment(String content, {String? parentCommentId}) async {
    final current = state.discussion;
    if (current == null || content.trim().length < 2) return;
    state = state.copyWith(isSubmittingComment: true);
    try {
      final created = await _repo.createComment(
        targetType: 'DISCUSSION_POST',
        targetId: current.id,
        parentCommentId: parentCommentId,
        content: content.trim(),
      );
      final updatedComments = _insertComment(
        state.comments,
        created,
        parentCommentId: parentCommentId,
      );
      state = state.copyWith(
        comments: updatedComments,
        discussion: current.copyWith(commentCount: current.commentCount + 1),
        isSubmittingComment: false,
      );
    } finally {
      state = state.copyWith(isSubmittingComment: false);
    }
  }

  Future<void> toggleCommentHelpful(CommunityComment comment) async {
    final res = await _repo.toggleReaction(
      targetType: 'COMMENT',
      targetId: comment.id,
      reactionType: 'HELPFUL',
      active: !comment.helpfulByMe,
    );
    state = state.copyWith(
      comments: _updateCommentHelpful(
        state.comments,
        comment.id,
        active: res.active,
        count: res.currentCount,
      ),
    );
  }

  Future<void> acceptAnswer(String commentId) async {
    final current = state.discussion;
    if (current == null) return;
    state = state.copyWith(isAcceptingAnswer: true);
    try {
      final res = await _repo.acceptAnswer(
        discussionId: current.id,
        commentId: commentId,
      );
      state = state.copyWith(
        discussion: current.copyWith(
          acceptedAnswerCommentId: res.acceptedAnswerCommentId,
        ),
        isAcceptingAnswer: false,
      );
    } finally {
      state = state.copyWith(isAcceptingAnswer: false);
    }
  }
}

final discussionDetailControllerProvider = NotifierProvider.autoDispose
    .family<DiscussionDetailController, DiscussionDetailState, String>(
      DiscussionDetailController.new,
    );

// ---------------- Comment tree helpers ----------------

List<CommunityComment> _insertComment(
  List<CommunityComment> comments,
  CommunityComment created, {
  String? parentCommentId,
}) {
  if (parentCommentId == null || parentCommentId.isEmpty) {
    return [...comments, created];
  }
  return comments.map((item) {
    if (item.id == parentCommentId) {
      return item.copyWith(replies: [...item.replies, created]);
    }
    if (item.replies.isNotEmpty) {
      return item.copyWith(
        replies: _insertComment(
          item.replies,
          created,
          parentCommentId: parentCommentId,
        ),
      );
    }
    return item;
  }).toList();
}

List<CommunityComment> _updateCommentHelpful(
  List<CommunityComment> comments,
  String commentId, {
  required bool active,
  required int count,
}) {
  return comments.map((item) {
    final updatedReplies = item.replies.isNotEmpty
        ? _updateCommentHelpful(
            item.replies,
            commentId,
            active: active,
            count: count,
          )
        : item.replies;
    if (item.id == commentId) {
      return item.copyWith(
        helpfulByMe: active,
        helpfulCount: count,
        replies: updatedReplies,
      );
    }
    if (updatedReplies != item.replies) {
      return item.copyWith(replies: updatedReplies);
    }
    return item;
  }).toList();
}
