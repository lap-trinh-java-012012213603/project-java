import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/network/api_envelope.dart';
import '../../../../core/storage/auth_session.dart';
import '../../data/archive_repository.dart';
import '../../models/archive_models.dart';

class ArchiveHubState {
  const ArchiveHubState({
    this.albums = const [],
    this.rolls = const [],
    this.selectedAlbumId,
    this.searchQuery = '',
    this.isLoading = false,
    this.isMutating = false,
    this.errorMessage,
  });

  final List<ArchiveAlbum> albums;
  final List<ArchiveRoll> rolls;
  final String? selectedAlbumId;
  final String searchQuery;
  final bool isLoading;
  final bool isMutating;
  final String? errorMessage;

  List<ArchiveRoll> get filteredRolls {
    final q = searchQuery.trim().toLowerCase();
    return rolls.where((roll) {
      if (selectedAlbumId != null && roll.albumId != selectedAlbumId) {
        return false;
      }
      if (q.isEmpty) return true;
      final haystack =
          '${roll.rollTitle} ${roll.cameraModel ?? ''} ${roll.lensModel ?? ''} ${roll.processType ?? ''} ${roll.scanScannerModel ?? ''}'
              .toLowerCase();
      return haystack.contains(q);
    }).toList();
  }

  ArchiveAlbum? get selectedAlbum {
    if (selectedAlbumId == null) return null;
    for (final a in albums) {
      if (a.id == selectedAlbumId) return a;
    }
    return null;
  }

  ArchiveHubState copyWith({
    List<ArchiveAlbum>? albums,
    List<ArchiveRoll>? rolls,
    String? selectedAlbumId,
    bool clearSelectedAlbum = false,
    String? searchQuery,
    bool? isLoading,
    bool? isMutating,
    String? errorMessage,
    bool clearError = false,
  }) {
    return ArchiveHubState(
      albums: albums ?? this.albums,
      rolls: rolls ?? this.rolls,
      selectedAlbumId: clearSelectedAlbum
          ? null
          : (selectedAlbumId ?? this.selectedAlbumId),
      searchQuery: searchQuery ?? this.searchQuery,
      isLoading: isLoading ?? this.isLoading,
      isMutating: isMutating ?? this.isMutating,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
    );
  }
}

class ArchiveHubController extends Notifier<ArchiveHubState> {
  @override
  ArchiveHubState build() {
    ref.watch(authSessionProvider.select((s) => s.isAuthenticated));
    Future.microtask(() {
      if (ref.mounted) load();
    });
    return const ArchiveHubState(isLoading: true);
  }

  Future<void> load() async {
    if (!ref.mounted) return;
    state = state.copyWith(isLoading: true, clearError: true);
    try {
      final repo = ref.read(archiveRepositoryProvider);
      final albumsFuture = repo.listAlbums();
      final rollsFuture = repo.listRolls();
      final albums = await albumsFuture;
      final rolls = await rollsFuture;
      if (!ref.mounted) return;
      state = state.copyWith(
        albums: albums,
        rolls: rolls,
        isLoading: false,
        clearError: true,
      );
    } catch (error) {
      if (!ref.mounted) return;
      state = state.copyWith(
        isLoading: false,
        errorMessage: parseApiError(error),
      );
    }
  }

  void selectAlbum(String? albumId) {
    state = state.copyWith(
      selectedAlbumId: albumId,
      clearSelectedAlbum: albumId == null,
    );
  }

  void setSearchQuery(String query) {
    state = state.copyWith(searchQuery: query);
  }

  Future<ArchiveAlbum> createAlbum({
    required String title,
    String? description,
    String visibility = 'PRIVATE',
  }) async {
    state = state.copyWith(isMutating: true);
    try {
      final created = await ref
          .read(archiveRepositoryProvider)
          .createAlbum(
            title: title,
            description: description,
            visibility: visibility,
          );
      state = state.copyWith(
        albums: [created, ...state.albums],
        isMutating: false,
      );
      return created;
    } finally {
      state = state.copyWith(isMutating: false);
    }
  }

  Future<ArchiveAlbum> updateAlbum({
    required String albumId,
    required String title,
    String? description,
    String visibility = 'PRIVATE',
  }) async {
    state = state.copyWith(isMutating: true);
    try {
      final updated = await ref
          .read(archiveRepositoryProvider)
          .updateAlbum(
            albumId: albumId,
            title: title,
            description: description,
            visibility: visibility,
          );
      state = state.copyWith(
        albums: [
          for (final a in state.albums) if (a.id == albumId) updated else a,
        ],
        isMutating: false,
      );
      return updated;
    } finally {
      state = state.copyWith(isMutating: false);
    }
  }

  Future<void> deleteAlbum(String albumId) async {
    state = state.copyWith(isMutating: true);
    try {
      await ref.read(archiveRepositoryProvider).deleteAlbum(albumId);
      state = state.copyWith(
        albums: state.albums.where((a) => a.id != albumId).toList(),
        clearSelectedAlbum: state.selectedAlbumId == albumId,
        isMutating: false,
      );
    } finally {
      state = state.copyWith(isMutating: false);
    }
  }

  void applyUpdatedRoll(ArchiveRoll updated) {
    final idx = state.rolls.indexWhere((r) => r.id == updated.id);
    if (idx < 0) return;
    final next = List<ArchiveRoll>.from(state.rolls);
    next[idx] = updated;
    state = state.copyWith(rolls: next);
  }
}

final archiveHubControllerProvider =
    NotifierProvider<ArchiveHubController, ArchiveHubState>(
      ArchiveHubController.new,
    );

enum RollViewMode { naturalGrid, contactSheet }

class ArchiveRollDetailState {
  const ArchiveRollDetailState({
    required this.rollId,
    this.roll,
    this.viewMode = RollViewMode.naturalGrid,
    this.isLoading = false,
    this.isMutating = false,
    this.isRegeneratingContactSheet = false,
    this.errorMessage,
    this.aiReportsByFrameId = const {},
  });

  final String rollId;
  final ArchiveRoll? roll;
  final RollViewMode viewMode;
  final bool isLoading;
  final bool isMutating;
  final bool isRegeneratingContactSheet;
  final String? errorMessage;
  final Map<String, ScanQualityReport> aiReportsByFrameId;

  ArchiveRollDetailState copyWith({
    ArchiveRoll? roll,
    RollViewMode? viewMode,
    bool? isLoading,
    bool? isMutating,
    bool? isRegeneratingContactSheet,
    String? errorMessage,
    bool clearError = false,
    Map<String, ScanQualityReport>? aiReportsByFrameId,
  }) {
    return ArchiveRollDetailState(
      rollId: rollId,
      roll: roll ?? this.roll,
      viewMode: viewMode ?? this.viewMode,
      isLoading: isLoading ?? this.isLoading,
      isMutating: isMutating ?? this.isMutating,
      isRegeneratingContactSheet:
          isRegeneratingContactSheet ?? this.isRegeneratingContactSheet,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
      aiReportsByFrameId: aiReportsByFrameId ?? this.aiReportsByFrameId,
    );
  }
}

class ArchiveRollDetailController extends Notifier<ArchiveRollDetailState> {
  ArchiveRollDetailController(this.rollId);

  final String rollId;

  @override
  ArchiveRollDetailState build() {
    Future.microtask(() {
      if (ref.mounted) load();
    });
    return ArchiveRollDetailState(rollId: rollId, isLoading: true);
  }

  Future<void> load({bool silent = false}) async {
    if (!ref.mounted) return;
    if (!silent) {
      state = state.copyWith(isLoading: true, clearError: true);
    }
    try {
      final roll = await ref
          .read(archiveRepositoryProvider)
          .getRollDetail(rollId);
      if (!ref.mounted) return;
      state = state.copyWith(roll: roll, isLoading: false, clearError: true);
      ref.read(archiveHubControllerProvider.notifier).applyUpdatedRoll(roll);
    } catch (error) {
      if (!ref.mounted) return;
      state = state.copyWith(
        isLoading: false,
        errorMessage: parseApiError(error),
      );
    }
  }

  void setViewMode(RollViewMode mode) {
    state = state.copyWith(viewMode: mode);
  }

  Future<void> updateRollMetadata({
    String? albumId,
    String? rollTitle,
    String? cameraModel,
    String? lensModel,
    int? shotIso,
  }) async {
    state = state.copyWith(isMutating: true);
    try {
      final updated = await ref
          .read(archiveRepositoryProvider)
          .updateRollMetadata(
            rollId: rollId,
            albumId: albumId,
            rollTitle: rollTitle,
            cameraModel: cameraModel,
            lensModel: lensModel,
            shotIso: shotIso,
          );
      state = state.copyWith(roll: updated, isMutating: false);
      ref.read(archiveHubControllerProvider.notifier).applyUpdatedRoll(updated);
    } finally {
      state = state.copyWith(isMutating: false);
    }
  }

  Future<void> regenerateContactSheet() async {
    state = state.copyWith(isRegeneratingContactSheet: true);
    try {
      await ref.read(archiveRepositoryProvider).regenerateContactSheet(rollId);
      await load(silent: true);
    } finally {
      state = state.copyWith(isRegeneratingContactSheet: false);
    }
  }

  Future<ArchiveFrame?> toggleFavorite(ArchiveFrame frame) async {
    final nextFav = !frame.isFavorite;
    // Optimistic update
    _replaceFrameInState(frame.copyWith(isFavorite: nextFav));
    try {
      final updated = await ref
          .read(archiveRepositoryProvider)
          .updateFrame(frameId: frame.id, isFavorite: nextFav);
      _replaceFrameInState(updated);
      return updated;
    } catch (_) {
      _replaceFrameInState(frame);
      rethrow;
    }
  }

  Future<ArchiveFrame?> saveExifNotes(
    ArchiveFrame frame,
    FrameExifNotes notes,
  ) async {
    state = state.copyWith(isMutating: true);
    try {
      final updated = await ref
          .read(archiveRepositoryProvider)
          .updateFrame(frameId: frame.id, exifNotes: notes);
      _replaceFrameInState(updated);
      return updated;
    } finally {
      state = state.copyWith(isMutating: false);
    }
  }

  Future<void> saveFrameToGallery(ArchiveFrame frame) async {
    final repo = ref.read(archiveRepositoryProvider);
    final saver = ref.read(galleryImageSaverProvider);
    String downloadUrl;
    try {
      downloadUrl = await repo.getFrameDownloadUrl(frame.id);
    } catch (_) {
      downloadUrl = frame.displayImageUrl;
    }
    if (downloadUrl.isEmpty) {
      throw const ApiException(
        code: 'NO_IMAGE_URL',
        message: 'Khung hình này chưa có đường dẫn ảnh để lưu.',
      );
    }
    final bytes = await repo.downloadOriginalBytes(downloadUrl);
    await saver(bytes, album: 'AnalogHub');
  }

  Future<ScanQualityReport> runAiScanCritique(ArchiveFrame frame) async {
    final report = await ref
        .read(archiveRepositoryProvider)
        .diagnoseFrameQuality(frame.id);
    final updatedMap = Map<String, ScanQualityReport>.from(
      state.aiReportsByFrameId,
    )..[frame.id] = report;
    state = state.copyWith(aiReportsByFrameId: updatedMap);
    return report;
  }

  void _replaceFrameInState(ArchiveFrame updated) {
    final currentRoll = state.roll;
    if (currentRoll == null) return;
    final nextFrames = [
      for (final f in currentRoll.frames) if (f.id == updated.id) updated else f,
    ];
    final nextRoll = currentRoll.copyWith(frames: nextFrames);
    state = state.copyWith(roll: nextRoll);
    ref.read(archiveHubControllerProvider.notifier).applyUpdatedRoll(nextRoll);
  }
}

final archiveRollDetailControllerProvider = NotifierProvider.autoDispose
    .family<ArchiveRollDetailController, ArchiveRollDetailState, String>(
      ArchiveRollDetailController.new,
    );
