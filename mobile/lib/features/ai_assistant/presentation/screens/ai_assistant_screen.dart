import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../../core/router/app_routes.dart';
import '../../../../core/theme/analog_colors.dart';
import '../../../../core/theme/analog_theme.dart';
import '../../../../core/utils/formatters.dart';
import '../../../../core/widgets/widgets.dart';
import '../../../archive/models/archive_models.dart';
import '../../models/ai_assistant_models.dart';
import '../controllers/ai_assistant_controllers.dart';
import '../widgets/ai_assistant_sheets.dart';

/// Màn hình Trợ lý Nhiếp ảnh AI (`MOB-09`).
///
/// Thiết kế đồng bộ Stitch `dfa566fa86554ef480cab008493cbfe8`:
/// - Drawer lịch sử hội thoại đồng bộ `/api/v1/ai/chat/sessions`, nút "+ Mới".
/// - 3 pill chế độ: Tư vấn chọn phim / Nhận xét ảnh scan / Hỏi đáp buồng tối.
/// - Chế độ 1: Bottom sheet cấu hình -> thẻ dòng phim khuyên dùng & thẻ Lab gợi ý mở Lab Detail.
/// - Chế độ 2: Nút đính kèm mở lưới thumbnail Kho ảnh số -> 4 thẻ Độ nét / Phơi sáng / Màu sắc / Bề mặt phim.
/// - Chế độ 3: MarkdownBox + huy hiệu trích dẫn xác thực + nút Đồ thị tri thức (`knowledgeGraphExpandedNodes`)
///   + banner cảnh báo hóa chất Amber (`safetyWarningAttached`) + nút hỏi Cộng đồng khi AI từ chối (`abstained`).
class AiAssistantScreen extends ConsumerStatefulWidget {
  const AiAssistantScreen({super.key, this.initialQuery});

  final String? initialQuery;

  @override
  ConsumerState<AiAssistantScreen> createState() => _AiAssistantScreenState();
}

class _AiAssistantScreenState extends ConsumerState<AiAssistantScreen> {
  final GlobalKey<ScaffoldState> _scaffoldKey = GlobalKey<ScaffoldState>();
  final TextEditingController _inputCtrl = TextEditingController();
  final ScrollController _scrollCtrl = ScrollController();
  bool _consumedInitialQuery = false;

  @override
  void initState() {
    super.initState();
    final q = widget.initialQuery?.trim();
    if (q != null && q.isNotEmpty) {
      _inputCtrl.text = q;
      Future.microtask(() {
        if (!_consumedInitialQuery && mounted) {
          _consumedInitialQuery = true;
          ref
              .read(aiAssistantControllerProvider.notifier)
              .sendDarkroomRagMessage(q);
          _inputCtrl.clear();
        }
      });
    }
  }

  @override
  void dispose() {
    _inputCtrl.dispose();
    _scrollCtrl.dispose();
    super.dispose();
  }

  void _scrollToBottom() {
    Future.delayed(const Duration(milliseconds: 120), () {
      if (!mounted || !_scrollCtrl.hasClients) return;
      _scrollCtrl.animateTo(
        _scrollCtrl.position.maxScrollExtent,
        duration: const Duration(milliseconds: 220),
        curve: Curves.easeOut,
      );
    });
  }

  Future<void> _openFilmAdvisor() async {
    final query = await showFilmAdvisorConfigSheet(context);
    if (query == null || !mounted) return;
    await ref
        .read(aiAssistantControllerProvider.notifier)
        .submitFilmAdvisor(query);
    _scrollToBottom();
  }

  Future<void> _openArchivePickerForCritique() async {
    final picked = await showArchiveFramePickerSheet(context);
    if (picked == null || !mounted) return;
    final note = _inputCtrl.text.trim();
    _inputCtrl.clear();
    await ref
        .read(aiAssistantControllerProvider.notifier)
        .submitScanCritique(
          roll: picked.roll,
          frame: picked.frame,
          symptomNote: note.isNotEmpty ? note : null,
        );
    _scrollToBottom();
  }

  Future<void> _handleSend(AiAssistantState state) async {
    final text = _inputCtrl.text.trim();
    final notifier = ref.read(aiAssistantControllerProvider.notifier);

    switch (state.mode) {
      case AiAssistantMode.filmAdvisor:
        if (text.length >= 5) {
          _inputCtrl.clear();
          await notifier.submitFilmAdvisor(
            FilmAdvisorQuery(
              shootingScenario: text,
              lightingCondition: LightingConditionOption.mixedLighting,
              filmFormat: FilmFormatOption.fmt135,
            ),
          );
          _scrollToBottom();
        } else {
          await _openFilmAdvisor();
        }
      case AiAssistantMode.scanCritique:
        await _openArchivePickerForCritique();
      case AiAssistantMode.darkroomRag:
        if (text.isEmpty) return;
        _inputCtrl.clear();
        await notifier.sendDarkroomRagMessage(text);
        _scrollToBottom();
    }
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(aiAssistantControllerProvider);
    final notifier = ref.read(aiAssistantControllerProvider.notifier);

    return Scaffold(
      key: _scaffoldKey,
      backgroundColor: AnalogColors.canvas,
      drawer: _AiHistoryDrawer(
        sessions: state.sessions,
        activeSessionId: state.activeSessionId,
        isLoading: state.isLoadingSessions,
        onNewChat: () {
          Navigator.of(context).pop();
          notifier.startNewConversation();
        },
        onSelectSession: (sessionId) {
          Navigator.of(context).pop();
          notifier.openSession(sessionId);
        },
        onRefresh: notifier.loadSessionsAndLatest,
      ),
      appBar: AppBar(
        leading: IconButton(
          key: const Key('ai_open_history_drawer_btn'),
          tooltip: 'Lịch sử hội thoại AI',
          onPressed: () => _scaffoldKey.currentState?.openDrawer(),
          icon: const Icon(Icons.menu_rounded),
        ),
        title: const Text('Trợ lý Nhiếp ảnh AI'),
        actions: [
          Padding(
            padding: const EdgeInsets.only(right: 10),
            child: TextButton.icon(
              key: const Key('ai_new_session_btn'),
              onPressed: notifier.startNewConversation,
              icon: const Icon(Icons.add_rounded, size: 18),
              label: const Text('Mới'),
            ),
          ),
        ],
      ),
      body: Column(
        children: [
          // 1. 3 Mode Pills
          Container(
            width: double.infinity,
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
            decoration: const BoxDecoration(
              color: AnalogColors.surface,
              border: Border(bottom: BorderSide(color: AnalogColors.border)),
            ),
            child: SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              child: Row(
                children: [
                  for (final mode in AiAssistantMode.values) ...[
                    Padding(
                      padding: const EdgeInsets.only(right: 8),
                      child: ChoiceChip(
                        key: Key('ai_mode_pill_${mode.name}'),
                        label: Text(mode.label),
                        selected: state.mode == mode,
                        onSelected: (_) => notifier.setMode(mode),
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ),

          if (state.errorMessage != null)
            Container(
              width: double.infinity,
              margin: const EdgeInsets.fromLTRB(16, 10, 16, 0),
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(
                color: AnalogColors.brickBg,
                borderRadius: BorderRadius.circular(AnalogRadii.control),
                border: Border.all(
                  color: AnalogColors.brick.withValues(alpha: 0.25),
                ),
              ),
              child: Text(
                state.errorMessage!,
                style: Theme.of(
                  context,
                ).textTheme.bodySmall?.copyWith(color: AnalogColors.brick),
              ),
            ),

          // 2. Chat Messages / Welcome State
          Expanded(
            child: state.isLoadingMessages
                ? const Center(
                    child: CircularProgressIndicator(
                      color: AnalogColors.terracottaCta,
                    ),
                  )
                : state.messages.isEmpty
                ? _AiEmptyWelcomeView(
                    mode: state.mode,
                    onLaunchFilmAdvisor: _openFilmAdvisor,
                    onLaunchScanPicker: _openArchivePickerForCritique,
                    onQuickRagPrompt: (prompt) {
                      notifier.sendDarkroomRagMessage(prompt);
                      _scrollToBottom();
                    },
                  )
                : ListView.separated(
                    controller: _scrollCtrl,
                    padding: const EdgeInsets.fromLTRB(16, 16, 16, 20),
                    itemCount:
                        state.messages.length + (state.isSending ? 1 : 0),
                    separatorBuilder: (_, _) => const SizedBox(height: 14),
                    itemBuilder: (context, idx) {
                      if (idx >= state.messages.length) {
                        return const _AiThinkingIndicator();
                      }
                      final msg = state.messages[idx];
                      return _AiMessageBubble(
                        message: msg,
                        onOpenLab: (slug) =>
                            context.push(AppRoutes.labDetailPath(slug)),
                        onAskCommunity: () {
                          final router = GoRouter.maybeOf(context);
                          if (router != null) {
                            router.push(
                              AppRoutes.communityTabPath('discussions'),
                            );
                          } else {
                            ScaffoldMessenger.of(context).showSnackBar(
                              const SnackBar(
                                content: Text(
                                  'Bạn có thể đăng câu hỏi chi tiết trong mục Cộng đồng để các chuyên gia buồng tối hỗ trợ.',
                                ),
                              ),
                            );
                          }
                        },
                      );
                    },
                  ),
          ),

          // 3. Bottom Composer Bar
          SafeArea(
            top: false,
            child: Container(
              padding: const EdgeInsets.fromLTRB(12, 10, 12, 12),
              decoration: const BoxDecoration(
                color: AnalogColors.canvas,
                border: Border(top: BorderSide(color: AnalogColors.border)),
              ),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  if (state.mode == AiAssistantMode.filmAdvisor)
                    IconButton(
                      key: const Key('ai_open_film_advisor_sheet_btn'),
                      tooltip: 'Mở cấu hình Tư vấn phim',
                      onPressed: state.isSending ? null : _openFilmAdvisor,
                      icon: const Icon(
                        Icons.tune_rounded,
                        color: AnalogColors.terracottaCta,
                      ),
                    )
                  else if (state.mode == AiAssistantMode.scanCritique)
                    IconButton(
                      key: const Key('ai_attach_archive_frame_btn'),
                      tooltip: 'Chọn khung hình từ Kho ảnh số',
                      onPressed: state.isSending
                          ? null
                          : _openArchivePickerForCritique,
                      icon: const Icon(
                        Icons.add_photo_alternate_outlined,
                        color: AnalogColors.terracottaCta,
                      ),
                    ),
                  Expanded(
                    child: TextField(
                      key: const Key('ai_prompt_input_field'),
                      controller: _inputCtrl,
                      minLines: 1,
                      maxLines: 4,
                      textInputAction: TextInputAction.send,
                      onSubmitted: (_) => _handleSend(state),
                      decoration: InputDecoration(
                        hintText: state.mode.inputHint,
                        contentPadding: const EdgeInsets.symmetric(
                          horizontal: 14,
                          vertical: 10,
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  IconButton.filled(
                    key: const Key('ai_send_btn'),
                    style: IconButton.styleFrom(
                      backgroundColor: AnalogColors.terracottaCta,
                      foregroundColor: Colors.white,
                    ),
                    onPressed: state.isSending
                        ? null
                        : () => _handleSend(state),
                    icon: const Icon(Icons.send_rounded, size: 19),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _AiHistoryDrawer extends StatelessWidget {
  const _AiHistoryDrawer({
    required this.sessions,
    required this.activeSessionId,
    required this.isLoading,
    required this.onNewChat,
    required this.onSelectSession,
    required this.onRefresh,
  });

  final List<AiChatSessionSummary> sessions;
  final String? activeSessionId;
  final bool isLoading;
  final VoidCallback onNewChat;
  final ValueChanged<String> onSelectSession;
  final VoidCallback onRefresh;

  @override
  Widget build(BuildContext context) {
    return Drawer(
      backgroundColor: AnalogColors.canvas,
      child: SafeArea(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 14, 12, 10),
              child: Row(
                children: [
                  Expanded(
                    child: Text(
                      'Lịch sử Trợ lý AI',
                      style: AnalogTheme.editorialStyle(
                        fontSize: 20,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                  IconButton(
                    tooltip: 'Làm mới',
                    onPressed: onRefresh,
                    icon: const Icon(Icons.refresh_rounded, size: 20),
                  ),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16),
              child: AnalogButton(
                label: '+ Cuộc trò chuyện mới',
                fullWidth: true,
                size: AnalogButtonSize.sm,
                onPressed: onNewChat,
              ),
            ),
            const Divider(height: 22),
            if (isLoading)
              const Padding(
                padding: EdgeInsets.all(24),
                child: Center(
                  child: CircularProgressIndicator(
                    strokeWidth: 2,
                    color: AnalogColors.terracottaCta,
                  ),
                ),
              )
            else if (sessions.isEmpty)
              Padding(
                padding: const EdgeInsets.all(20),
                child: Text(
                  'Chưa có phiên hội thoại nào được lưu trên máy chủ.',
                  style: Theme.of(context).textTheme.bodySmall,
                ),
              )
            else
              Expanded(
                child: ListView.separated(
                  padding: const EdgeInsets.symmetric(horizontal: 8),
                  itemCount: sessions.length,
                  separatorBuilder: (_, _) => const SizedBox(height: 4),
                  itemBuilder: (context, idx) {
                    final s = sessions[idx];
                    final selected = s.sessionId == activeSessionId;
                    return ListTile(
                      key: Key('ai_history_session_${s.sessionId}'),
                      selected: selected,
                      selectedTileColor: AnalogColors.terracottaSubtle,
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(
                          AnalogRadii.control,
                        ),
                      ),
                      leading: const Icon(
                        Icons.chat_bubble_outline_rounded,
                        size: 18,
                      ),
                      title: Text(
                        s.title,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                      subtitle: s.updatedAt != null
                          ? Text(formatRelativeTimeVi(s.updatedAt))
                          : null,
                      onTap: () => onSelectSession(s.sessionId),
                    );
                  },
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class _AiEmptyWelcomeView extends StatelessWidget {
  const _AiEmptyWelcomeView({
    required this.mode,
    required this.onLaunchFilmAdvisor,
    required this.onLaunchScanPicker,
    required this.onQuickRagPrompt,
  });

  final AiAssistantMode mode;
  final VoidCallback onLaunchFilmAdvisor;
  final VoidCallback onLaunchScanPicker;
  final ValueChanged<String> onQuickRagPrompt;

  static const List<String> _darkroomPrompts = [
    'Nhiệt độ và thời gian tráng chuẩn quy trình C-41 là bao nhiêu?',
    'Push Kodak Tri-X 400 lên 1600 với thuốc D-76 cần lưu ý gì?',
    'Lưu ý an toàn khi pha hóa chất tẩy Remjet cho phim điện ảnh ECN-2?',
  ];

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.fromLTRB(20, 26, 20, 24),
      children: [
        Align(
          alignment: Alignment.centerLeft,
          child: AnalogBadge(
            label: mode.label,
            icon: Icons.auto_awesome_rounded,
            variant: AnalogBadgeVariant.terracotta,
          ),
        ),
        const SizedBox(height: 12),
        Text(
          switch (mode) {
            AiAssistantMode.filmAdvisor =>
              'Chọn dòng phim hợp ánh sáng & gu màu chỉ trong 10 giây',
            AiAssistantMode.scanCritique =>
              'Nhận xét ảnh scan 2 tầng (CV + Vision AI)',
            AiAssistantMode.darkroomRag =>
              'Hỏi đáp kỹ thuật buồng tối có trích dẫn xác thực',
          },
          style: AnalogTheme.editorialStyle(
            fontSize: 23,
            fontWeight: FontWeight.w500,
          ),
        ),
        const SizedBox(height: 8),
        Text(
          switch (mode) {
            AiAssistantMode.filmAdvisor =>
              'AI phân tích điều kiện ánh sáng, khổ phim và ngân sách để gợi ý ISO/EI chụp chuẩn cùng Phòng Lab tráng phù hợp.',
            AiAssistantMode.scanCritique =>
              'Chọn ngay một khung hình từ Kho ảnh số để kiểm tra độ nét, phơi sáng, sắc độ màu và bụi/xước bề mặt.',
            AiAssistantMode.darkroomRag =>
              'Tổng hợp kiến thức từ cẩm nang chuyên gia & Đồ thị tri thức AnalogHub, tự động cảnh báo an toàn hóa chất.',
          },
          style: Theme.of(context).textTheme.bodyMedium,
        ),
        const SizedBox(height: 18),
        if (mode == AiAssistantMode.filmAdvisor)
          AnalogButton(
            key: const Key('ai_welcome_open_advisor_btn'),
            label: 'Mở cấu hình Tư vấn chọn phim',
            leadingIcon: Icons.tune_rounded,
            fullWidth: true,
            onPressed: onLaunchFilmAdvisor,
          )
        else if (mode == AiAssistantMode.scanCritique)
          AnalogButton(
            key: const Key('ai_welcome_pick_frame_btn'),
            label: 'Chọn ảnh từ Kho ảnh số để nhận xét',
            leadingIcon: Icons.photo_library_outlined,
            fullWidth: true,
            onPressed: onLaunchScanPicker,
          )
        else
          Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              for (final q in _darkroomPrompts) ...[
                Material(
                  color: AnalogColors.surface,
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(AnalogRadii.card),
                    side: const BorderSide(color: AnalogColors.border),
                  ),
                  clipBehavior: Clip.antiAlias,
                  child: InkWell(
                    onTap: () => onQuickRagPrompt(q),
                    child: Padding(
                      padding: const EdgeInsets.all(13),
                      child: Row(
                        children: [
                          const Icon(
                            Icons.tips_and_updates_outlined,
                            size: 18,
                            color: AnalogColors.terracottaAccent,
                          ),
                          const SizedBox(width: 10),
                          Expanded(
                            child: Text(
                              q,
                              style: Theme.of(context).textTheme.bodyMedium
                                  ?.copyWith(color: AnalogColors.ink),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
                const SizedBox(height: 8),
              ],
            ],
          ),
      ],
    );
  }
}

class _AiMessageBubble extends StatelessWidget {
  const _AiMessageBubble({
    required this.message,
    required this.onOpenLab,
    required this.onAskCommunity,
  });

  final AiChatMessageItem message;
  final ValueChanged<String> onOpenLab;
  final VoidCallback onAskCommunity;

  @override
  Widget build(BuildContext context) {
    if (message.isUser) {
      return Align(
        alignment: Alignment.centerRight,
        child: Container(
          constraints: BoxConstraints(
            maxWidth: MediaQuery.of(context).size.width * 0.82,
          ),
          padding: const EdgeInsets.all(13),
          decoration: BoxDecoration(
            color: AnalogColors.terracottaCta,
            borderRadius: BorderRadius.circular(AnalogRadii.card),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              if (message.attachedFrameThumbUrl != null &&
                  message.attachedFrameThumbUrl!.isNotEmpty) ...[
                ClipRRect(
                  borderRadius: BorderRadius.circular(AnalogRadii.control),
                  child: SizedBox(
                    height: 92,
                    child: CachedNetworkImage(
                      imageUrl: message.attachedFrameThumbUrl!,
                      fit: BoxFit.contain,
                    ),
                  ),
                ),
                const SizedBox(height: 8),
              ],
              Text(
                message.content,
                style: Theme.of(
                  context,
                ).textTheme.bodyMedium?.copyWith(color: Colors.white),
              ),
            ],
          ),
        ),
      );
    }

    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AnalogColors.surface,
        borderRadius: BorderRadius.circular(AnalogRadii.card),
        border: Border.all(color: AnalogColors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Banner cảnh báo an toàn hóa chất màu Amber (safetyWarningAttached)
          if (message.safetyWarningAttached) ...[
            Container(
              key: const Key('ai_safety_warning_banner'),
              margin: const EdgeInsets.only(bottom: 12),
              padding: const EdgeInsets.all(11),
              decoration: BoxDecoration(
                color: AnalogColors.amberBg,
                borderRadius: BorderRadius.circular(AnalogRadii.control),
                border: Border.all(
                  color: AnalogColors.amber.withValues(alpha: 0.35),
                ),
              ),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Icon(
                    Icons.warning_amber_rounded,
                    color: AnalogColors.amber,
                    size: 20,
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      message.safetyNoticeVi ??
                          'Cảnh báo an toàn hóa chất buồng tối: Luôn đeo găng tay nitrile, kính bảo hộ và làm việc nơi thông gió tốt khi pha chế thuốc tráng.',
                      style: Theme.of(context).textTheme.bodySmall?.copyWith(
                        color: AnalogColors.amber,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],

          // Nội dung chính Markdown
          MarkdownBox(data: message.content),

          // Huy hiệu Trích dẫn xác thực + Số nút Đồ thị tri thức (RAG + KG)
          if (message.citations.isNotEmpty ||
              message.knowledgeGraphExpandedNodes > 0) ...[
            const SizedBox(height: 12),
            Wrap(
              spacing: 6,
              runSpacing: 6,
              children: [
                if (message.citations.isNotEmpty)
                  AnalogBadge(
                    key: const Key('ai_verified_citations_badge'),
                    label: '${message.citations.length} trích dẫn xác thực',
                    icon: Icons.verified_outlined,
                    variant: AnalogBadgeVariant.sage,
                    compact: true,
                  ),
                if (message.knowledgeGraphExpandedNodes > 0)
                  AnalogBadge(
                    key: const Key('ai_kg_nodes_badge'),
                    label:
                        'Mở rộng ${message.knowledgeGraphExpandedNodes} nút đồ thị tri thức',
                    icon: Icons.hub_outlined,
                    variant: AnalogBadgeVariant.terracotta,
                    compact: true,
                  ),
              ],
            ),
          ],

          // Danh sách thẻ trích dẫn RAG
          if (message.citations.isNotEmpty) ...[
            const SizedBox(height: 10),
            for (final c in message.citations.take(3)) ...[
              Container(
                margin: const EdgeInsets.only(bottom: 6),
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(
                  color: AnalogColors.canvas,
                  borderRadius: BorderRadius.circular(AnalogRadii.control),
                  border: Border.all(color: AnalogColors.border),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      c.title,
                      style: Theme.of(context).textTheme.labelMedium?.copyWith(
                        color: AnalogColors.ink,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    if (c.quote.isNotEmpty) ...[
                      const SizedBox(height: 2),
                      Text(
                        c.quote,
                        maxLines: 3,
                        overflow: TextOverflow.ellipsis,
                        style: Theme.of(context).textTheme.bodySmall,
                      ),
                    ],
                  ],
                ),
              ),
            ],
          ],

          // Nút hỏi Cộng đồng khi AI chủ động từ chối trả lời (abstained)
          if (message.abstained) ...[
            const SizedBox(height: 12),
            Container(
              key: const Key('ai_abstained_community_card'),
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: AnalogColors.canvas,
                borderRadius: BorderRadius.circular(AnalogRadii.control),
                border: Border.all(color: AnalogColors.borderStrong),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Trợ lý chưa đủ nguồn xác thực để khẳng định câu hỏi này.',
                    style: Theme.of(context).textTheme.titleSmall,
                  ),
                  const SizedBox(height: 8),
                  AnalogButton(
                    key: const Key('ai_ask_community_btn'),
                    label: 'Hỏi Cộng đồng nhiếp ảnh gia',
                    variant: AnalogButtonVariant.outline,
                    size: AnalogButtonSize.sm,
                    leadingIcon: Icons.forum_outlined,
                    onPressed: onAskCommunity,
                  ),
                ],
              ),
            ),
          ],

          // Chế độ 1: Thẻ dòng phim khuyên dùng + Thẻ Phòng Lab gợi ý
          if (message.filmAdvisorResult != null) ...[
            const SizedBox(height: 14),
            for (final film in message.filmAdvisorResult!.films) ...[
              Container(
                margin: const EdgeInsets.only(bottom: 10),
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: AnalogColors.canvas,
                  borderRadius: BorderRadius.circular(AnalogRadii.control),
                  border: Border.all(color: AnalogColors.border),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: Text(
                            '#${film.rank} · ${film.brand} ${film.name}',
                            style: AnalogTheme.editorialStyle(
                              fontSize: 16,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                        ),
                        AnalogBadge(
                          label: 'ISO ${film.iso} · EI ${film.recommendedEiRating}',
                          variant: AnalogBadgeVariant.terracotta,
                          compact: true,
                        ),
                      ],
                    ),
                    const SizedBox(height: 6),
                    Text(
                      film.exposureAdvice,
                      style: Theme.of(context).textTheme.bodySmall?.copyWith(
                        color: AnalogColors.ink,
                      ),
                    ),
                    if (film.preferredScannerPairing != null) ...[
                      const SizedBox(height: 6),
                      Text(
                        'Máy scan hợp nhất: ${formatScannerLabel(film.preferredScannerPairing)}',
                        style: Theme.of(context).textTheme.labelSmall?.copyWith(
                          color: AnalogColors.sage,
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ],
            if (message.filmAdvisorResult!.suggestedLabs.isNotEmpty) ...[
              const SizedBox(height: 4),
              Text(
                'Phòng Lab gợi ý phù hợp',
                style: Theme.of(context).textTheme.titleSmall,
              ),
              const SizedBox(height: 8),
              for (final lab in message.filmAdvisorResult!.suggestedLabs) ...[
                Material(
                  color: AnalogColors.canvas,
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(AnalogRadii.control),
                    side: const BorderSide(color: AnalogColors.border),
                  ),
                  clipBehavior: Clip.antiAlias,
                  child: InkWell(
                    key: Key('ai_suggested_lab_${lab.slug}'),
                    onTap: () => onOpenLab(lab.slug),
                    child: Padding(
                      padding: const EdgeInsets.all(12),
                      child: Row(
                        children: [
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  lab.name,
                                  style: Theme.of(context).textTheme.titleSmall,
                                ),
                                Text(
                                  lab.fullAddress,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: Theme.of(context).textTheme.bodySmall,
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(width: 8),
                          const Icon(
                            Icons.arrow_forward_ios_rounded,
                            size: 14,
                            color: AnalogColors.terracottaCta,
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
                const SizedBox(height: 8),
              ],
            ],
          ],

          // Chế độ 2: 4 thẻ CV Scan Critique (Độ nét / Phơi sáng / Màu sắc / Bề mặt phim)
          if (message.scanReport != null) ...[
            const SizedBox(height: 12),
            _ScanCritiqueFourCards(report: message.scanReport!),
          ],
        ],
      ),
    );
  }
}

class _ScanCritiqueFourCards extends StatelessWidget {
  const _ScanCritiqueFourCards({required this.report});

  final ScanQualityReport report;

  @override
  Widget build(BuildContext context) {
    final cards = [
      ('Độ nét', report.sharpnessVi),
      ('Phơi sáng', report.exposureVi),
      ('Màu sắc', report.colorVi),
      ('Bề mặt phim', report.surfaceVi),
    ];

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        AnalogBadge(
          label: report.summaryLabel,
          variant: AnalogBadgeVariant.sage,
          compact: true,
        ),
        const SizedBox(height: 10),
        GridView.count(
          key: const Key('ai_scan_critique_4_cards'),
          shrinkWrap: true,
          physics: const NeverScrollableScrollPhysics(),
          crossAxisCount: 2,
          crossAxisSpacing: 8,
          mainAxisSpacing: 8,
          childAspectRatio: 1.32,
          children: [
            for (final (title, body) in cards)
              Container(
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(
                  color: AnalogColors.canvas,
                  borderRadius: BorderRadius.circular(AnalogRadii.control),
                  border: Border.all(color: AnalogColors.border),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      title,
                      style: Theme.of(context).textTheme.labelMedium?.copyWith(
                        color: AnalogColors.terracottaCta,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Expanded(
                      child: Text(
                        body,
                        maxLines: 4,
                        overflow: TextOverflow.ellipsis,
                        style: Theme.of(context).textTheme.bodySmall?.copyWith(
                          color: AnalogColors.ink,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
          ],
        ),
        const SizedBox(height: 8),
        Container(
          padding: const EdgeInsets.all(10),
          decoration: BoxDecoration(
            color: AnalogColors.terracottaSubtle,
            borderRadius: BorderRadius.circular(AnalogRadii.control),
          ),
          child: Text(
            'Gợi ý xử lý: ${report.recommendedActionVi}',
            style: Theme.of(
              context,
            ).textTheme.bodySmall?.copyWith(color: AnalogColors.ink),
          ),
        ),
      ],
    );
  }
}

class _AiThinkingIndicator extends StatelessWidget {
  const _AiThinkingIndicator();

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: AnalogColors.surface,
        borderRadius: BorderRadius.circular(AnalogRadii.card),
        border: Border.all(color: AnalogColors.border),
      ),
      child: Row(
        children: [
          const SizedBox(
            width: 16,
            height: 16,
            child: CircularProgressIndicator(
              strokeWidth: 2,
              color: AnalogColors.terracottaCta,
            ),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              'Trợ lý AI đang phân tích và tra cứu nguồn buồng tối...',
              style: Theme.of(context).textTheme.bodySmall,
            ),
          ),
        ],
      ),
    );
  }
}
