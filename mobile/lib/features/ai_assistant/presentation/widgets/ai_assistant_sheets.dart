import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../../../core/theme/analog_colors.dart';
import '../../../../core/theme/analog_theme.dart';
import '../../../../core/utils/formatters.dart';
import '../../../../core/widgets/widgets.dart';
import '../../../archive/models/archive_models.dart';
import '../../../archive/presentation/controllers/archive_controllers.dart';
import '../../models/ai_assistant_models.dart';

/// Bottom sheet cấu hình nhanh cho Chế độ 1 — Tư vấn chọn phim (`MOB-09`).
Future<FilmAdvisorQuery?> showFilmAdvisorConfigSheet(BuildContext context) {
  return showModalBottomSheet<FilmAdvisorQuery>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    builder: (_) => const _FilmAdvisorConfigSheet(),
  );
}

class _FilmAdvisorConfigSheet extends StatefulWidget {
  const _FilmAdvisorConfigSheet();

  @override
  State<_FilmAdvisorConfigSheet> createState() =>
      _FilmAdvisorConfigSheetState();
}

class _FilmAdvisorConfigSheetState extends State<_FilmAdvisorConfigSheet> {
  final TextEditingController _scenarioCtrl = TextEditingController(
    text: 'Chụp chân dung dạo phố và cà phê cùng bạn bè',
  );
  LightingConditionOption _lighting = LightingConditionOption.goldenHour;
  FilmFormatOption _format = FilmFormatOption.fmt135;
  ColorToneOption? _colorTone = ColorToneOption.warmPastel;
  int _maxBudget = 350000;

  static const List<int> _budgetPresets = [180000, 280000, 350000, 500000];

  @override
  void dispose() {
    _scenarioCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final inset = MediaQuery.of(context).viewInsets.bottom;
    return SingleChildScrollView(
      padding: EdgeInsets.fromLTRB(20, 16, 20, inset + 24),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            'Cấu hình Tư vấn chọn phim',
            style: AnalogTheme.editorialStyle(
              fontSize: 20,
              fontWeight: FontWeight.w600,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            'Chọn ánh sáng, khổ phim, gu màu và ngân sách để AI gợi ý cuộn phim & Lab phù hợp nhất.',
            style: Theme.of(context).textTheme.bodySmall,
          ),
          const SizedBox(height: 14),
          TextField(
            key: const Key('film_advisor_scenario_field'),
            controller: _scenarioCtrl,
            maxLines: 2,
            decoration: const InputDecoration(
              labelText: 'Bối cảnh chụp',
              hintText: 'Ví dụ: chụp phố đêm Đà Lạt, biển nắng gắt...',
            ),
          ),
          const SizedBox(height: 14),
          Text('Điều kiện ánh sáng', style: Theme.of(context).textTheme.titleSmall),
          const SizedBox(height: 8),
          Wrap(
            spacing: 6,
            runSpacing: 6,
            children: [
              for (final opt in LightingConditionOption.values)
                ChoiceChip(
                  label: Text(opt.label),
                  selected: _lighting == opt,
                  onSelected: (_) => setState(() => _lighting = opt),
                ),
            ],
          ),
          const SizedBox(height: 14),
          Text('Khổ phim', style: Theme.of(context).textTheme.titleSmall),
          const SizedBox(height: 8),
          Wrap(
            spacing: 6,
            runSpacing: 6,
            children: [
              for (final opt in FilmFormatOption.values)
                ChoiceChip(
                  label: Text(opt.label),
                  selected: _format == opt,
                  onSelected: (_) => setState(() => _format = opt),
                ),
            ],
          ),
          const SizedBox(height: 14),
          Text('Gu màu yêu thích', style: Theme.of(context).textTheme.titleSmall),
          const SizedBox(height: 8),
          Wrap(
            spacing: 6,
            runSpacing: 6,
            children: [
              for (final opt in ColorToneOption.values)
                ChoiceChip(
                  label: Text(opt.label),
                  selected: _colorTone == opt,
                  onSelected: (_) => setState(() => _colorTone = opt),
                ),
            ],
          ),
          const SizedBox(height: 14),
          Text(
            'Ngân sách tối đa mỗi cuộn: ${formatVnd(_maxBudget)}',
            style: Theme.of(context).textTheme.titleSmall,
          ),
          const SizedBox(height: 8),
          Wrap(
            spacing: 6,
            children: [
              for (final preset in _budgetPresets)
                ChoiceChip(
                  label: Text('≤ ${formatCompactVnd(preset)}'),
                  selected: _maxBudget == preset,
                  onSelected: (_) => setState(() => _maxBudget = preset),
                ),
            ],
          ),
          const SizedBox(height: 18),
          AnalogButton(
            key: const Key('film_advisor_submit_btn'),
            label: 'Nhận gợi ý phim & Phòng Lab',
            fullWidth: true,
            size: AnalogButtonSize.lg,
            onPressed: () {
              final scenario = _scenarioCtrl.text.trim();
              Navigator.of(context).pop(
                FilmAdvisorQuery(
                  shootingScenario: scenario.length >= 5
                      ? scenario
                      : 'Chụp đời thường và chân dung bằng máy phim',
                  lightingCondition: _lighting,
                  filmFormat: _format,
                  preferredColorTone: _colorTone,
                  maxBudgetPerRollVnd: _maxBudget,
                ),
              );
            },
          ),
        ],
      ),
    );
  }
}

class PickedArchiveFrame {
  const PickedArchiveFrame({required this.roll, required this.frame});

  final ArchiveRoll roll;
  final ArchiveFrame frame;
}

/// Bottom sheet lưới thumbnail trực quan chọn khung hình từ Kho ảnh số (`MOB-09` Chế độ 2).
Future<PickedArchiveFrame?> showArchiveFramePickerSheet(BuildContext context) {
  return showModalBottomSheet<PickedArchiveFrame>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    builder: (_) => const _ArchiveFramePickerSheet(),
  );
}

class _ArchiveFramePickerSheet extends ConsumerWidget {
  const _ArchiveFramePickerSheet();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final archiveState = ref.watch(archiveHubControllerProvider);
    final rollsWithFrames = archiveState.rolls
        .where((r) => r.frames.isNotEmpty)
        .toList();

    return DraggableScrollableSheet(
      expand: false,
      initialChildSize: 0.72,
      minChildSize: 0.45,
      maxChildSize: 0.92,
      builder: (context, scrollCtrl) {
        return Padding(
          padding: const EdgeInsets.fromLTRB(16, 14, 16, 20),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'Chọn khung hình từ Kho ảnh số',
                          style: AnalogTheme.editorialStyle(
                            fontSize: 20,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                        Text(
                          'Chạm vào 1 khung ảnh để Trợ lý AI phân tích độ nét, phơi sáng, màu & bụi.',
                          style: Theme.of(context).textTheme.bodySmall,
                        ),
                      ],
                    ),
                  ),
                  IconButton(
                    onPressed: () => Navigator.of(context).pop(),
                    icon: const Icon(Icons.close_rounded),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              if (archiveState.isLoading)
                const Expanded(
                  child: Center(
                    child: CircularProgressIndicator(
                      color: AnalogColors.terracottaCta,
                    ),
                  ),
                )
              else if (rollsWithFrames.isEmpty)
                const Expanded(
                  child: EmptyStateView(
                    icon: Icons.photo_library_outlined,
                    title: 'Kho ảnh số chưa có khung hình',
                    description:
                        'Hoàn tất một đơn tráng & quét phim để chọn khung ảnh nhận xét AI.',
                  ),
                )
              else
                Expanded(
                  child: ListView.separated(
                    controller: scrollCtrl,
                    itemCount: rollsWithFrames.length,
                    separatorBuilder: (_, _) => const SizedBox(height: 16),
                    itemBuilder: (context, rIdx) {
                      final roll = rollsWithFrames[rIdx];
                      return Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            roll.rollTitle,
                            style: Theme.of(context).textTheme.titleSmall,
                          ),
                          const SizedBox(height: 8),
                          GridView.builder(
                            shrinkWrap: true,
                            physics: const NeverScrollableScrollPhysics(),
                            itemCount: roll.frames.length,
                            gridDelegate:
                                const SliverGridDelegateWithFixedCrossAxisCount(
                                  crossAxisCount: 3,
                                  crossAxisSpacing: 8,
                                  mainAxisSpacing: 8,
                                  childAspectRatio: 1.25,
                                ),
                            itemBuilder: (context, fIdx) {
                              final frame = roll.frames[fIdx];
                              return InkWell(
                                key: Key('ai_pick_frame_${frame.id}'),
                                borderRadius: BorderRadius.circular(
                                  AnalogRadii.control,
                                ),
                                onTap: () => Navigator.of(context).pop(
                                  PickedArchiveFrame(roll: roll, frame: frame),
                                ),
                                child: ClipRRect(
                                  borderRadius: BorderRadius.circular(
                                    AnalogRadii.control,
                                  ),
                                  child: Stack(
                                    fit: StackFit.expand,
                                    children: [
                                      Container(
                                        color: AnalogColors.surface,
                                        child: frame.previewThumbUrl.isNotEmpty
                                            ? CachedNetworkImage(
                                                imageUrl: frame.previewThumbUrl,
                                                fit: BoxFit.contain,
                                              )
                                            : const Icon(Icons.photo_outlined),
                                      ),
                                      Positioned(
                                        left: 4,
                                        bottom: 4,
                                        child: Container(
                                          padding: const EdgeInsets.symmetric(
                                            horizontal: 5,
                                            vertical: 2,
                                          ),
                                          decoration: BoxDecoration(
                                            color: AnalogColors.ink.withValues(
                                              alpha: 0.72,
                                            ),
                                            borderRadius: BorderRadius.circular(
                                              4,
                                            ),
                                          ),
                                          child: Text(
                                            frame.frameLabel,
                                            style: const TextStyle(
                                              color: Colors.white,
                                              fontSize: 10,
                                              fontWeight: FontWeight.w600,
                                            ),
                                          ),
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                              );
                            },
                          ),
                        ],
                      );
                    },
                  ),
                ),
            ],
          ),
        );
      },
    );
  }
}
