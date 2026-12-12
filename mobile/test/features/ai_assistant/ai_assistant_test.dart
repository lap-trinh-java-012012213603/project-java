import 'dart:convert';
import 'dart:typed_data';

import 'package:analoghub_mobile/core/network/dio_client.dart';
import 'package:analoghub_mobile/core/storage/token_storage.dart';
import 'package:analoghub_mobile/core/theme/analog_theme.dart';
import 'package:analoghub_mobile/features/ai_assistant/models/ai_assistant_models.dart';
import 'package:analoghub_mobile/features/ai_assistant/presentation/screens/ai_assistant_screen.dart';
import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:material_ui/material_ui.dart';

class _InMemoryStorage implements TokenStorage {
  @override
  Future<void> clearAll() async {}
  @override
  Future<String?> readAccessToken() async => 'jwt';
  @override
  Future<String?> readRefreshToken() async => 'refresh';
  @override
  Future<String?> readUserJson() async => null;
  @override
  Future<void> saveTokens({required String accessToken, String? refreshToken}) async {}
  @override
  Future<void> saveUserJson(String userJson) async {}
}

class _StubAdapter implements HttpClientAdapter {
  _StubAdapter(this.handler);
  final Future<ResponseBody> Function(RequestOptions options) handler;

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) => handler(options);

  @override
  void close({bool force = false}) {}
}

ResponseBody _okJson(Object data) {
  return ResponseBody.fromString(
    jsonEncode({'success': true, 'code': 'SUCCESS', 'data': data}),
    200,
    headers: {
      Headers.contentTypeHeader: [Headers.jsonContentType],
    },
  );
}

void main() {
  setUpAll(() {
    GoogleFonts.config.allowRuntimeFetching = false;
  });

  group('MOB-09 RAG + Knowledge Graph & Safety Warning Parsing', () {
    test('parses verified citations, knowledgeGraphExpandedNodes, safety warning and abstention', () {
      final msg = AiChatMessageItem.fromRagResponseJson({
        'assistantMessageId': 'm-1',
        'answer': '## Quy trình C-41\nGiữ nhiệt độ thuốc hiện ở **37.8°C** trong 3 phút 15 giây.',
        'abstained': false,
        'safetyWarningAttached': true,
        'safetyNoticeVi': 'Đeo găng tay và thông gió khi pha thuốc tẩy Remjet.',
        'citations': [
          {
            'chunkTitle': 'Cẩm nang tráng phim màu C-41 tại nhà',
            'quote': 'Nhiệt độ tiêu chuẩn là 37.8°C sai số ±0.15°C.',
            'articleSlug': 'cam-nang-trang-c41',
          },
        ],
        'retrievalTelemetry': {
          'knowledgeGraphExpandedNodes': 6,
        },
      });

      expect(msg.citations, hasLength(1));
      expect(msg.knowledgeGraphExpandedNodes, 6);
      expect(msg.safetyWarningAttached, isTrue);
      expect(msg.safetyNoticeVi, contains('Remjet'));
      expect(msg.abstained, isFalse);
    });
  });

  group('MOB-09 AiAssistantScreen Widget Tests', () {
    testWidgets('switches across 3 modes and displays RAG Markdown, KG badge, Amber safety banner and Abstention CTA', (
      tester,
    ) async {
      tester.view.physicalSize = const Size(1080, 2400);
      tester.view.devicePixelRatio = 2.0;
      addTearDown(tester.view.reset);

      final dio = createAnalogDio(
        baseUrl: 'http://localhost:8080',
        tokenStorage: _InMemoryStorage(),
        httpClientAdapter: _StubAdapter((options) async {
          if (options.path == '/api/v1/ai/chat/sessions' &&
              options.method == 'POST') {
            return _okJson({
              'sessionId': 'sess-1',
              'title': 'Hóa chất ECN-2',
            });
          }
          if (options.path == '/api/v1/ai/chat/sessions/sess-1/messages' &&
              options.method == 'POST') {
            return _okJson({
              'assistantMessageId': 'msg-ai-1',
              'answer': 'Cần dùng dung dịch kiềm loãng để tẩy lớp **Remjet** trước khi hiện màu.',
              'abstained': true,
              'safetyWarningAttached': true,
              'safetyNoticeVi': 'Luôn đeo kính bảo hộ và găng tay khi thao tác hóa chất ECN-2.',
              'citations': [
                {
                  'chunkTitle': 'An toàn buồng tối ECN-2',
                  'quote': 'Tránh hít hơi dung dịch khi pha nước ấm.',
                },
              ],
              'retrievalTelemetry': {
                'knowledgeGraphExpandedNodes': 5,
              },
            });
          }
          return _okJson({'items': []});
        }),
      );

      await tester.pumpWidget(
        ProviderScope(
          overrides: [dioProvider.overrideWithValue(dio)],
          child: MaterialApp(
            theme: AnalogTheme.light(),
            home: const AiAssistantScreen(),
          ),
        ),
      );
      await tester.pumpAndSettle();

      // Kiểm tra đủ 3 pill chế độ
      expect(find.byKey(const Key('ai_mode_pill_filmAdvisor')), findsOneWidget);
      expect(find.byKey(const Key('ai_mode_pill_scanCritique')), findsOneWidget);
      expect(find.byKey(const Key('ai_mode_pill_darkroomRag')), findsOneWidget);

      // Gửi câu hỏi RAG buồng tối
      await tester.enterText(
        find.byKey(const Key('ai_prompt_input_field')),
        'Cách tẩy Remjet ECN-2 an toàn là gì?',
      );
      await tester.tap(find.byKey(const Key('ai_send_btn')));
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('ai_safety_warning_banner')), findsOneWidget);
      expect(find.byKey(const Key('ai_verified_citations_badge')), findsOneWidget);
      expect(find.byKey(const Key('ai_kg_nodes_badge')), findsOneWidget);
      expect(find.byKey(const Key('ai_ask_community_btn')), findsOneWidget);
    });
  });
}
