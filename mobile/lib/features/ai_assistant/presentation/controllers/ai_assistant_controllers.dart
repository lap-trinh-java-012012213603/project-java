import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/network/api_envelope.dart';
import '../../../../core/storage/auth_session.dart';
import '../../../archive/models/archive_models.dart';
import '../../data/ai_assistant_repository.dart';
import '../../models/ai_assistant_models.dart';

class AiAssistantState {
  const AiAssistantState({
    this.mode = AiAssistantMode.darkroomRag,
    this.sessions = const [],
    this.activeSessionId,
    this.messages = const [],
    this.isLoadingSessions = false,
    this.isLoadingMessages = false,
    this.isSending = false,
    this.errorMessage,
  });

  final AiAssistantMode mode;
  final List<AiChatSessionSummary> sessions;
  final String? activeSessionId;
  final List<AiChatMessageItem> messages;
  final bool isLoadingSessions;
  final bool isLoadingMessages;
  final bool isSending;
  final String? errorMessage;

  AiAssistantState copyWith({
    AiAssistantMode? mode,
    List<AiChatSessionSummary>? sessions,
    String? activeSessionId,
    bool clearActiveSession = false,
    List<AiChatMessageItem>? messages,
    bool? isLoadingSessions,
    bool? isLoadingMessages,
    bool? isSending,
    String? errorMessage,
    bool clearError = false,
  }) {
    return AiAssistantState(
      mode: mode ?? this.mode,
      sessions: sessions ?? this.sessions,
      activeSessionId: clearActiveSession
          ? null
          : (activeSessionId ?? this.activeSessionId),
      messages: messages ?? this.messages,
      isLoadingSessions: isLoadingSessions ?? this.isLoadingSessions,
      isLoadingMessages: isLoadingMessages ?? this.isLoadingMessages,
      isSending: isSending ?? this.isSending,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
    );
  }
}

class AiAssistantController extends Notifier<AiAssistantState> {
  int _localMsgSeq = 0;

  @override
  AiAssistantState build() {
    final isAuth = ref.watch(
      authSessionProvider.select((s) => s.isAuthenticated),
    );
    if (isAuth) {
      Future.microtask(() {
        if (ref.mounted) loadSessionsAndLatest();
      });
    }
    return const AiAssistantState();
  }

  Future<void> loadSessionsAndLatest() async {
    if (!ref.mounted) return;
    state = state.copyWith(isLoadingSessions: true, clearError: true);
    try {
      final sessions = await ref
          .read(aiAssistantRepositoryProvider)
          .listSessions();
      if (!ref.mounted) return;
      state = state.copyWith(sessions: sessions, isLoadingSessions: false);

      // Giữ nguyên lịch sử chat khi thoát và mở lại app
      if (state.activeSessionId == null &&
          state.messages.isEmpty &&
          sessions.isNotEmpty) {
        await openSession(sessions.first.sessionId);
      }
    } catch (_) {
      if (!ref.mounted) return;
      state = state.copyWith(isLoadingSessions: false);
    }
  }

  Future<void> openSession(String sessionId) async {
    if (!ref.mounted) return;
    state = state.copyWith(
      activeSessionId: sessionId,
      mode: AiAssistantMode.darkroomRag,
      isLoadingMessages: true,
      clearError: true,
    );
    try {
      final history = await ref
          .read(aiAssistantRepositoryProvider)
          .getSessionMessages(sessionId);
      if (!ref.mounted) return;
      state = state.copyWith(
        messages: history,
        isLoadingMessages: false,
      );
    } catch (error) {
      if (!ref.mounted) return;
      state = state.copyWith(
        isLoadingMessages: false,
        errorMessage: parseApiError(error),
      );
    }
  }

  void startNewConversation() {
    state = state.copyWith(
      clearActiveSession: true,
      messages: const [],
      clearError: true,
    );
  }

  void setMode(AiAssistantMode nextMode) {
    state = state.copyWith(mode: nextMode, clearError: true);
  }

  /// Chế độ 1 — Tư vấn chọn phim + Phòng Lab gợi ý.
  Future<void> submitFilmAdvisor(FilmAdvisorQuery query) async {
    final userMsg = AiChatMessageItem(
      id: 'local-user-${++_localMsgSeq}',
      isUser: true,
      mode: AiAssistantMode.filmAdvisor,
      content:
          'Tư vấn phim: ${query.shootingScenario} · ${query.lightingCondition.label} · ${query.filmFormat.label}'
          '${query.preferredColorTone != null ? ' · ${query.preferredColorTone!.label}' : ''}',
      createdAt: DateTime.now(),
    );

    state = state.copyWith(
      mode: AiAssistantMode.filmAdvisor,
      messages: [...state.messages, userMsg],
      isSending: true,
      clearError: true,
    );

    try {
      final result = await ref
          .read(aiAssistantRepositoryProvider)
          .adviseFilmStocks(query);
      final aiMsg = AiChatMessageItem(
        id: 'local-ai-${++_localMsgSeq}',
        isUser: false,
        mode: AiAssistantMode.filmAdvisor,
        content: result.summary,
        createdAt: DateTime.now(),
        filmAdvisorResult: result,
      );
      state = state.copyWith(
        messages: [...state.messages, aiMsg],
        isSending: false,
      );
    } catch (error) {
      state = state.copyWith(
        isSending: false,
        errorMessage: parseApiError(error),
      );
    }
  }

  /// Chế độ 2 — Nhận xét ảnh scan từ khung hình Kho ảnh số.
  Future<void> submitScanCritique({
    required ArchiveRoll roll,
    required ArchiveFrame frame,
    String? symptomNote,
  }) async {
    final note = symptomNote?.trim() ?? '';
    final userMsg = AiChatMessageItem(
      id: 'local-user-${++_localMsgSeq}',
      isUser: true,
      mode: AiAssistantMode.scanCritique,
      content: note.isNotEmpty
          ? 'Nhận xét khung ${frame.frameLabel} (${roll.rollTitle}): $note'
          : 'Nhận xét chất lượng ảnh scan khung ${frame.frameLabel} (${roll.rollTitle})',
      createdAt: DateTime.now(),
      attachedFrameLabel: '${roll.rollTitle} · ${frame.frameLabel}',
      attachedFrameThumbUrl: frame.previewThumbUrl,
    );

    state = state.copyWith(
      mode: AiAssistantMode.scanCritique,
      messages: [...state.messages, userMsg],
      isSending: true,
      clearError: true,
    );

    try {
      final report = await ref
          .read(aiAssistantRepositoryProvider)
          .diagnoseFrame(frame.id, symptomNote: note.isNotEmpty ? note : null);
      final aiMsg = AiChatMessageItem(
        id: 'local-ai-${++_localMsgSeq}',
        isUser: false,
        mode: AiAssistantMode.scanCritique,
        content: report.visionCritiqueVi,
        createdAt: DateTime.now(),
        scanReport: report,
        attachedFrameLabel: '${roll.rollTitle} · ${frame.frameLabel}',
        attachedFrameThumbUrl: frame.previewThumbUrl,
      );
      state = state.copyWith(
        messages: [...state.messages, aiMsg],
        isSending: false,
      );
    } catch (error) {
      state = state.copyWith(
        isSending: false,
        errorMessage: parseApiError(error),
      );
    }
  }

  /// Chế độ 3 — Hỏi đáp buồng tối RAG + Knowledge Graph.
  Future<void> sendDarkroomRagMessage(String question) async {
    final clean = question.trim();
    if (clean.length < 3) {
      state = state.copyWith(
        errorMessage: 'Vui lòng nhập câu hỏi tối thiểu 3 ký tự.',
      );
      return;
    }

    final userMsg = AiChatMessageItem(
      id: 'local-user-${++_localMsgSeq}',
      isUser: true,
      mode: AiAssistantMode.darkroomRag,
      content: clean,
      createdAt: DateTime.now(),
    );

    state = state.copyWith(
      mode: AiAssistantMode.darkroomRag,
      messages: [...state.messages, userMsg],
      isSending: true,
      clearError: true,
    );

    try {
      final repo = ref.read(aiAssistantRepositoryProvider);
      var sessionId = state.activeSessionId;
      var sessions = List<AiChatSessionSummary>.from(state.sessions);

      if (sessionId == null || sessionId.isEmpty) {
        final created = await repo.createSession(
          title: clean.length > 60 ? '${clean.substring(0, 60)}...' : clean,
        );
        sessionId = created.sessionId;
        sessions = [created, ...sessions];
      }

      final aiMsg = await repo.sendRagQuestion(
        sessionId: sessionId,
        question: clean,
      );

      state = state.copyWith(
        activeSessionId: sessionId,
        sessions: sessions,
        messages: [...state.messages, aiMsg],
        isSending: false,
        clearError: true,
      );
    } catch (error) {
      state = state.copyWith(
        isSending: false,
        errorMessage: parseApiError(error),
      );
    }
  }
}

final aiAssistantControllerProvider =
    NotifierProvider<AiAssistantController, AiAssistantState>(
      AiAssistantController.new,
    );
