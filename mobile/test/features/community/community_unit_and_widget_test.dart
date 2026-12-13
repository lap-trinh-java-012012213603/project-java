import 'dart:convert';
import 'dart:typed_data';

import 'package:analoghub_mobile/core/network/dio_client.dart';
import 'package:analoghub_mobile/core/storage/auth_session.dart';
import 'package:analoghub_mobile/core/storage/token_storage.dart';
import 'package:analoghub_mobile/core/theme/analog_theme.dart';
import 'package:analoghub_mobile/features/archive/models/archive_models.dart';
import 'package:analoghub_mobile/features/archive/presentation/controllers/archive_controllers.dart';
import 'package:analoghub_mobile/features/community/data/community_repository.dart';
import 'package:analoghub_mobile/features/community/models/community_models.dart';
import 'package:analoghub_mobile/features/community/presentation/screens/article_detail_screen.dart';
import 'package:analoghub_mobile/features/community/presentation/screens/community_hub_screen.dart';
import 'package:analoghub_mobile/features/community/presentation/screens/discussion_detail_screen.dart';
import 'package:analoghub_mobile/features/community/presentation/widgets/community_sheets.dart';
import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:material_ui/material_ui.dart';
import 'package:qr_flutter/qr_flutter.dart';

class _InMemoryTokenStorage implements TokenStorage {
  @override
  Future<void> clearAll() async {}
  @override
  Future<String?> readAccessToken() async => 'jwt-token';
  @override
  Future<String?> readRefreshToken() async => 'refresh-token';
  @override
  Future<String?> readUserJson() async => null;
  @override
  Future<void> saveTokens({
    required String accessToken,
    String? refreshToken,
  }) async {}
  @override
  Future<void> saveUserJson(String userJson) async {}
}

class _StubHttpAdapter implements HttpClientAdapter {
  _StubHttpAdapter(this.handler);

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

class _SeededAuthNotifier extends AuthSessionNotifier {
  _SeededAuthNotifier(this._initial);

  final AuthSessionState _initial;

  @override
  AuthSessionState build() => _initial;
}

class _SeededArchiveController extends ArchiveHubController {
  _SeededArchiveController(this._initial);

  final ArchiveHubState _initial;

  @override
  ArchiveHubState build() => _initial;
}

ResponseBody _okEnvelope(Object data, {int status = 200}) {
  return ResponseBody.fromString(
    jsonEncode({'success': true, 'code': 'SUCCESS', 'data': data}),
    status,
    headers: {
      Headers.contentTypeHeader: [Headers.jsonContentType],
    },
  );
}

void main() {
  setUpAll(() {
    GoogleFonts.config.allowRuntimeFetching = false;
  });

  group('MOB-10 Models & Label Formatting', () {
    test('maps community enum codes to Vietnamese labels without raw codes', () {
      expect(
        formatArticleCategoryLabel('DARKROOM_TECHNIQUE'),
        'Buồng tối & Hóa chất',
      );
      expect(formatDiscussionTypeLabel('QUESTION_QA'), 'Hỏi đáp kỹ thuật');
      expect(formatWorkshopTypeLabel('PHOTOWALK'), 'Photowalk dạo phố');
      expect(
        formatWorkshopRegistrationStatusLabel('CONFIRMED'),
        'Đã giữ chỗ',
      );
    });

    test('round-trips WorkshopRegistrationTicket list serialization', () {
      final ticket = WorkshopRegistrationTicket(
        registrationId: 'reg-1',
        workshopId: 'ws-1',
        checkinCode: 'AH-WALK-2026',
        status: 'CONFIRMED',
        workshopTitle: 'Photowalk Sài Gòn sáng Chủ nhật',
        locationAddress: 'Bưu điện TP → Bến Bạch Đằng',
        startTime: DateTime(2026, 6, 14, 7, 0),
        endTime: DateTime(2026, 6, 14, 10, 0),
      );

      final encoded = WorkshopRegistrationTicket.encodeList([ticket]);
      final decoded = WorkshopRegistrationTicket.decodeList(encoded);

      expect(decoded, hasLength(1));
      expect(decoded.first.checkinCode, 'AH-WALK-2026');
      expect(decoded.first.workshopTitle, 'Photowalk Sài Gòn sáng Chủ nhật');
    });
  });

  group('MOB-10 CommunityHubScreen & Workshop QR Ticket', () {
    testWidgets(
      'renders 3 tabs, registers Workshop and displays scannable QR ticket',
      (tester) async {
        tester.view.physicalSize = const Size(1080, 2400);
        tester.view.devicePixelRatio = 2.0;
        addTearDown(tester.view.reset);

        final ticketStore = InMemoryWorkshopTicketLocalStore();
        final dio = createAnalogDio(
          baseUrl: 'http://localhost:8080',
          tokenStorage: _InMemoryTokenStorage(),
          httpClientAdapter: _StubHttpAdapter((options) async {
            if (options.path == '/api/v1/community/articles') {
              return _okEnvelope({
                'items': [
                  {
                    'id': 'art-1',
                    'slug': 'push-tri-x-400-d76',
                    'title': 'Hướng dẫn Push Kodak Tri-X 400 lên 1600 với D-76',
                    'excerpt': 'Chi tiết công thức pha và thời gian lắc...',
                    'category': 'DARKROOM_TECHNIQUE',
                    'authorExpert': {
                      'userId': 'exp-1',
                      'fullName': 'KTS. Đặng Quốc Bảo',
                    },
                    'likeCount': 128,
                    'bookmarkCount': 34,
                    'commentCount': 12,
                    'approvedForRag': true,
                  },
                ],
                'page': 0,
                'size': 12,
                'totalElements': 1,
                'totalPages': 1,
                'hasNext': false,
              });
            }
            if (options.path == '/api/v1/community/discussions') {
              return _okEnvelope({
                'items': [
                  {
                    'id': 'disc-1',
                    'postType': 'QUESTION_QA',
                    'title': 'Đo sáng ngược nắng trên máy phim cơ thế nào?',
                    'excerpt': 'Mình dùng Nikon FM2 chụp ngoài trời...',
                    'author': {
                      'userId': 'u-author',
                      'fullName': 'Trần Minh Anh',
                    },
                    'hasAcceptedAnswer': true,
                    'likeCount': 18,
                    'commentCount': 14,
                  },
                ],
                'page': 0,
                'size': 15,
                'totalElements': 1,
                'totalPages': 1,
                'hasNext': false,
              });
            }
            if (options.path == '/api/v1/community/workshops' &&
                options.method == 'GET') {
              return _okEnvelope({
                'items': [
                  {
                    'id': 'ws-1',
                    'workshopType': 'PHOTOWALK',
                    'title': 'Photowalk Sài Gòn sáng Chủ nhật',
                    'descriptionMarkdown': 'Cùng nhau dạo phố chụp phim 35mm.',
                    'organizer': {
                      'userId': 'org-1',
                      'fullName': 'Saigon Film Club',
                    },
                    'locationAddress': 'Bưu điện TP → Bến Bạch Đằng',
                    'startTime': '2026-06-14T00:00:00Z',
                    'endTime': '2026-06-14T03:00:00Z',
                    'maxParticipants': 20,
                    'currentParticipants': 18,
                    'remainingSlots': 2,
                    'ticketPriceVnd': 0,
                    'status': 'OPEN',
                  },
                ],
                'page': 0,
                'size': 15,
                'totalElements': 1,
                'totalPages': 1,
                'hasNext': false,
              });
            }
            if (options.path == '/api/v1/community/workshops/ws-1/register' &&
                options.method == 'POST') {
              return _okEnvelope({
                'registrationId': 'reg-99',
                'workshopId': 'ws-1',
                'userId': 'u-me',
                'status': 'CONFIRMED',
                'ticketPriceVnd': 0,
                'checkinCode': 'AH-WALK-2026',
              }, status: 201);
            }
            return _okEnvelope({'items': []});
          }),
        );

        await tester.pumpWidget(
          ProviderScope(
            overrides: [
              dioProvider.overrideWithValue(dio),
              workshopTicketLocalStoreProvider.overrideWithValue(ticketStore),
              authSessionProvider.overrideWith(
                () => _SeededAuthNotifier(
                  const AuthSessionState(
                    isHydrated: true,
                    isAuthenticated: true,
                    accessToken: 'jwt-token',
                    user: SessionUser(
                      id: 'u-me',
                      email: 'khai@analoghub.vn',
                      fullName: 'Tô Nguyễn Khải',
                      roles: {'CUSTOMER'},
                    ),
                  ),
                ),
              ),
            ],
            child: MaterialApp(
              theme: AnalogTheme.light(),
              home: const CommunityHubScreen(),
            ),
          ),
        );
        await tester.pumpAndSettle();

        expect(
          find.text('Hướng dẫn Push Kodak Tri-X 400 lên 1600 với D-76'),
          findsOneWidget,
        );
        expect(find.text('Buồng tối & Hóa chất'), findsWidgets);

        await tester.tap(find.byKey(const Key('community_tab_discussions')));
        await tester.pumpAndSettle();
        expect(
          find.text('Đo sáng ngược nắng trên máy phim cơ thế nào?'),
          findsOneWidget,
        );
        expect(find.text('Đã có lời giải'), findsOneWidget);

        await tester.tap(find.byKey(const Key('community_tab_workshops')));
        await tester.pumpAndSettle();
        expect(find.text('Photowalk Sài Gòn sáng Chủ nhật'), findsOneWidget);

        await tester.tap(find.byKey(const Key('workshop_register_btn_ws-1')));
        await tester.pumpAndSettle();

        expect(find.byType(QrImageView), findsWidgets);
        expect(find.text('AH-WALK-2026'), findsWidgets);
        expect(find.text('Đã giữ chỗ'), findsWidgets);
      },
    );
  });

  group('MOB-10 Article Markdown & Q&A Accept Answer & Archive Picker', () {
    testWidgets('ArticleDetailScreen renders Markdown and toggles reactions', (
      tester,
    ) async {
      tester.view.physicalSize = const Size(1080, 2400);
      tester.view.devicePixelRatio = 2.0;
      addTearDown(tester.view.reset);

      final dio = createAnalogDio(
        baseUrl: 'http://localhost:8080',
        tokenStorage: _InMemoryTokenStorage(),
        httpClientAdapter: _StubHttpAdapter((options) async {
          if (options.path == '/api/v1/community/articles/push-tri-x') {
            return _okEnvelope({
              'id': 'art-1',
              'slug': 'push-tri-x',
              'title': 'Push Tri-X 400 lên 1600 chuẩn phòng tối',
              'contentMarkdown':
                  '## Bước 1: Pha thuốc D-76\n\nPha tỉ lệ **1+1** ở 20°C trong 13 phút 15 giây.',
              'category': 'DARKROOM_TECHNIQUE',
              'approvedForRag': true,
              'authorExpert': {
                'userId': 'exp-1',
                'fullName': 'KTS. Đặng Quốc Bảo',
              },
              'stats': {
                'likeCount': 10,
                'bookmarkCount': 3,
                'commentCount': 1,
                'likedByMe': false,
                'bookmarkedByMe': false,
              },
            });
          }
          if (options.path == '/api/v1/community/comments') {
            return _okEnvelope({
              'items': [
                {
                  'id': 'cmt-1',
                  'targetType': 'EXPERT_ARTICLE',
                  'targetId': 'art-1',
                  'author': {'userId': 'u-2', 'fullName': 'Minh Đức'},
                  'content': 'Bài viết rất chi tiết, cảm ơn anh!',
                  'helpfulCount': 2,
                  'replies': [],
                },
              ],
            });
          }
          if (options.path == '/api/v1/community/reactions') {
            final body = Map<String, dynamic>.from(options.data as Map);
            return _okEnvelope({
              'targetType': body['targetType'],
              'targetId': body['targetId'],
              'reactionType': body['reactionType'],
              'active': body['active'],
              'currentCount': body['reactionType'] == 'LIKE' ? 11 : 3,
            });
          }
          return _okEnvelope({});
        }),
      );

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            dioProvider.overrideWithValue(dio),
            authSessionProvider.overrideWith(
              () => _SeededAuthNotifier(
                const AuthSessionState(
                  isHydrated: true,
                  isAuthenticated: true,
                  accessToken: 'jwt',
                  user: SessionUser(
                    id: 'u-me',
                    email: 'khai@analoghub.vn',
                    fullName: 'Khải',
                    roles: {'CUSTOMER'},
                  ),
                ),
              ),
            ),
          ],
          child: MaterialApp(
            theme: AnalogTheme.light(),
            home: const ArticleDetailScreen(slugOrId: 'push-tri-x'),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('article_markdown_body')), findsOneWidget);
      expect(find.text('Bước 1: Pha thuốc D-76'), findsOneWidget);

      await tester.tap(find.byKey(const Key('article_like_btn')));
      await tester.pumpAndSettle();
      expect(find.text('11 tim'), findsOneWidget);

      await tester.tap(find.byKey(const Key('comment_helpful_btn_cmt-1')));
      await tester.pumpAndSettle();
      expect(find.text('Hữu ích (3)'), findsOneWidget);
    });

    testWidgets(
      'DiscussionDetailScreen lets author accept an answer and shows solved badge',
      (tester) async {
        tester.view.physicalSize = const Size(1080, 2400);
        tester.view.devicePixelRatio = 2.0;
        addTearDown(tester.view.reset);

        final dio = createAnalogDio(
          baseUrl: 'http://localhost:8080',
          tokenStorage: _InMemoryTokenStorage(),
          httpClientAdapter: _StubHttpAdapter((options) async {
            if (options.path == '/api/v1/community/discussions/disc-1') {
              return _okEnvelope({
                'id': 'disc-1',
                'postType': 'QUESTION_QA',
                'title': 'Đo sáng ngược nắng trên máy phim cơ thế nào?',
                'bodyMarkdown':
                    'Khi chụp chân dung ngược nắng nên bù sáng +1 hay +2 stop?',
                'author': {'userId': 'u-me', 'fullName': 'Tô Nguyễn Khải'},
                'likeCount': 4,
                'commentCount': 1,
                'likedByMe': false,
                'bookmarkedByMe': false,
              });
            }
            if (options.path == '/api/v1/community/comments') {
              return _okEnvelope({
                'items': [
                  {
                    'id': 'cmt-ans',
                    'targetType': 'DISCUSSION_POST',
                    'targetId': 'disc-1',
                    'author': {'userId': 'exp-2', 'fullName': 'Anh Tuấn'},
                    'content':
                        'Hãy đo sáng trực tiếp vào vùng tối khuôn mặt rồi mở thêm 1 stop cho phim màu C-41.',
                    'helpfulCount': 5,
                    'replies': [],
                  },
                ],
              });
            }
            if (options.path ==
                    '/api/v1/community/discussions/disc-1/accept-answer' &&
                options.method == 'PATCH') {
              return _okEnvelope({
                'discussionId': 'disc-1',
                'acceptedAnswerCommentId': 'cmt-ans',
                'answerAuthorUserId': 'exp-2',
              });
            }
            return _okEnvelope({});
          }),
        );

        await tester.pumpWidget(
          ProviderScope(
            overrides: [
              dioProvider.overrideWithValue(dio),
              authSessionProvider.overrideWith(
                () => _SeededAuthNotifier(
                  const AuthSessionState(
                    isHydrated: true,
                    isAuthenticated: true,
                    accessToken: 'jwt',
                    user: SessionUser(
                      id: 'u-me',
                      email: 'khai@analoghub.vn',
                      fullName: 'Tô Nguyễn Khải',
                      roles: {'CUSTOMER'},
                    ),
                  ),
                ),
              ),
            ],
            child: MaterialApp(
              theme: AnalogTheme.light(),
              home: const DiscussionDetailScreen(discussionId: 'disc-1'),
            ),
          ),
        );
        await tester.pumpAndSettle();

        expect(
          find.byKey(const Key('accept_answer_btn_cmt-ans')),
          findsOneWidget,
        );
        await tester.tap(find.byKey(const Key('accept_answer_btn_cmt-ans')));
        await tester.pumpAndSettle();

        expect(find.byKey(const Key('discussion_solved_badge')), findsOneWidget);
        expect(find.byKey(const Key('accepted_answer_badge')), findsOneWidget);
      },
    );

    testWidgets(
      'CreateDiscussionSheet attaches an ArchiveFrame from ArchiveHubController',
      (tester) async {
        tester.view.physicalSize = const Size(1080, 2400);
        tester.view.devicePixelRatio = 2.0;
        addTearDown(tester.view.reset);

        Map<String, dynamic>? capturedPayload;
        final dio = createAnalogDio(
          baseUrl: 'http://localhost:8080',
          tokenStorage: _InMemoryTokenStorage(),
          httpClientAdapter: _StubHttpAdapter((options) async {
            if (options.path == '/api/v1/community/discussions' &&
                options.method == 'POST') {
              capturedPayload = Map<String, dynamic>.from(options.data as Map);
              return _okEnvelope({
                'id': 'disc-new',
                'postType': capturedPayload!['postType'],
                'title': capturedPayload!['title'],
                'bodyMarkdown': capturedPayload!['bodyMarkdown'],
                'author': {'userId': 'u-me', 'fullName': 'Tô Nguyễn Khải'},
                'attachedFrame': {
                  'frameId': capturedPayload!['attachedArchiveFrameId'],
                },
              }, status: 201);
            }
            return _okEnvelope({'items': []});
          }),
        );

        final seededArchive = ArchiveHubState(
          isLoading: false,
          rolls: [
            ArchiveRoll(
              id: 'roll-1',
              rollTitle: 'Kodak Portra 400',
              processType: 'C41',
              frames: const [
                ArchiveFrame(
                  id: 'frame-007',
                  frameNumber: 7,
                  thumbUrl: '',
                  webUrl: '',
                ),
              ],
            ),
          ],
        );

        await tester.pumpWidget(
          ProviderScope(
            overrides: [
              dioProvider.overrideWithValue(dio),
              workshopTicketLocalStoreProvider.overrideWithValue(
                InMemoryWorkshopTicketLocalStore(),
              ),
              archiveHubControllerProvider.overrideWith(
                () => _SeededArchiveController(seededArchive),
              ),
            ],
            child: MaterialApp(
              theme: AnalogTheme.light(),
              home: Builder(
                builder: (context) => Scaffold(
                  body: Center(
                    child: ElevatedButton(
                      onPressed: () => showCreateDiscussionSheet(
                        context,
                        initialPostType: 'PHOTO_SHOWCASE',
                      ),
                      child: const Text('Mở đăng bài'),
                    ),
                  ),
                ),
              ),
            ),
          ),
        );

        await tester.tap(find.text('Mở đăng bài'));
        await tester.pumpAndSettle();

        await tester.enterText(
          find.byKey(const Key('create_post_title_field')),
          'Khoe ảnh chiều hoàng hôn chụp bằng Kodak Portra 400',
        );
        await tester.enterText(
          find.byKey(const Key('create_post_body_field')),
          'Cuộn phim đầu tiên mình chụp tại Đà Lạt với máy Nikon FM2 và ống kính 50mm f/1.4.',
        );

        await tester.tap(find.byKey(const Key('create_post_pick_archive_btn')));
        await tester.pumpAndSettle();

        await tester.tap(find.byKey(const Key('community_pick_frame_frame-007')));
        await tester.pumpAndSettle();

        await tester.tap(find.byKey(const Key('create_post_submit_btn')));
        await tester.pumpAndSettle();

        expect(capturedPayload, isNotNull);
        expect(capturedPayload!['postType'], 'PHOTO_SHOWCASE');
        expect(capturedPayload!['attachedArchiveFrameId'], 'frame-007');
      },
    );
  });
}
