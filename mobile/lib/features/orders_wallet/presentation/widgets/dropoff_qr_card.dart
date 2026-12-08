import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';
import 'package:qr_flutter/qr_flutter.dart';

import '../../../../core/theme/analog_colors.dart';
import '../../../../core/theme/analog_theme.dart';
import '../../../../core/widgets/widgets.dart';
import '../../models/orders_wallet_models.dart';

/// Thẻ Mã QR gửi phim chuẩn Stitch (`7da26fa3aab64966ab629ec3b2d15c3f`) dùng `qr_flutter`
/// kèm nút sao chép mã đơn & phóng to QR toàn màn hình cho Shipper / Quầy Lab quét.
class DropoffQrCard extends StatefulWidget {
  const DropoffQrCard({super.key, required this.order});

  final LabOrder order;

  @override
  State<DropoffQrCard> createState() => _DropoffQrCardState();
}

class _DropoffQrCardState extends State<DropoffQrCard> {
  int _selectedRollIndex = -1;

  String get _activeCode {
    if (_selectedRollIndex >= 0 &&
        _selectedRollIndex < widget.order.rolls.length) {
      final roll = widget.order.rolls[_selectedRollIndex];
      if (roll.qrToken != null && roll.qrToken!.isNotEmpty) {
        return roll.qrToken!;
      }
      if (roll.rollCode.isNotEmpty) {
        return roll.rollCode;
      }
    }
    return widget.order.orderCode;
  }

  String get _displayLabel {
    if (_selectedRollIndex >= 0 &&
        _selectedRollIndex < widget.order.rolls.length) {
      final roll = widget.order.rolls[_selectedRollIndex];
      if (roll.rollCode.isNotEmpty) return roll.rollCode;
    }
    return widget.order.orderCode;
  }

  Future<void> _copyCode() async {
    await Clipboard.setData(ClipboardData(text: _displayLabel));
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text('Đã sao chép mã đơn $_displayLabel')),
    );
  }

  @override
  Widget build(BuildContext context) {
    final rollsWithCode = widget.order.rolls
        .where((r) => r.rollCode.isNotEmpty)
        .toList();

    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AnalogColors.pill,
        borderRadius: BorderRadius.circular(AnalogRadii.card),
        border: Border.all(color: AnalogColors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              InkWell(
                onTap: () => showQrFullscreenDialog(
                  context,
                  qrPayload: _activeCode,
                  displayCode: _displayLabel,
                  labName: widget.order.labName ?? 'Phòng Lab đối tác',
                  totalRolls: widget.order.totalRolls,
                ),
                borderRadius: BorderRadius.circular(AnalogRadii.control),
                child: Container(
                  width: 84,
                  height: 84,
                  padding: const EdgeInsets.all(6),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(AnalogRadii.control),
                    border: Border.all(color: AnalogColors.borderStrong),
                  ),
                  child: QrImageView(
                    key: const Key('dropoff_qr_image'),
                    data: _activeCode,
                    version: QrVersions.auto,
                    errorCorrectionLevel: QrErrorCorrectLevel.M,
                    backgroundColor: Colors.white,
                    eyeStyle: const QrEyeStyle(
                      eyeShape: QrEyeShape.square,
                      color: AnalogColors.ink,
                    ),
                    dataModuleStyle: const QrDataModuleStyle(
                      dataModuleShape: QrDataModuleShape.square,
                      color: AnalogColors.ink,
                    ),
                  ),
                ),
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Mã QR gửi phim cho Shipper / Quầy Lab',
                      style: Theme.of(context).textTheme.bodySmall?.copyWith(
                        color: AnalogColors.inkSecondary,
                        fontWeight: FontWeight.w500,
                      ),
                    ),
                    const SizedBox(height: 8),
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: [
                        Material(
                          color: AnalogColors.canvas,
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(
                              AnalogRadii.control,
                            ),
                            side: const BorderSide(
                              color: AnalogColors.borderStrong,
                            ),
                          ),
                          clipBehavior: Clip.antiAlias,
                          child: InkWell(
                            key: const Key('copy_order_code_btn'),
                            onTap: _copyCode,
                            child: Padding(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 10,
                                vertical: 7,
                              ),
                              child: Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  Text(
                                    _displayLabel,
                                    style: Theme.of(context)
                                        .textTheme
                                        .labelMedium
                                        ?.copyWith(
                                          color: AnalogColors.ink,
                                          fontWeight: FontWeight.w600,
                                          fontFeatures: const [
                                            FontFeature.tabularFigures(),
                                          ],
                                        ),
                                  ),
                                  const SizedBox(width: 6),
                                  const Icon(
                                    Icons.copy_rounded,
                                    size: 15,
                                    color: AnalogColors.terracottaCta,
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ),
                        Material(
                          color: AnalogColors.terracottaSubtle,
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(
                              AnalogRadii.control,
                            ),
                            side: BorderSide(
                              color: AnalogColors.terracottaAccent.withValues(
                                alpha: 0.3,
                              ),
                            ),
                          ),
                          clipBehavior: Clip.antiAlias,
                          child: InkWell(
                            key: const Key('expand_qr_btn'),
                            onTap: () => showQrFullscreenDialog(
                              context,
                              qrPayload: _activeCode,
                              displayCode: _displayLabel,
                              labName:
                                  widget.order.labName ?? 'Phòng Lab đối tác',
                              totalRolls: widget.order.totalRolls,
                            ),
                            child: Padding(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 10,
                                vertical: 7,
                              ),
                              child: Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  const Icon(
                                    Icons.qr_code_scanner_rounded,
                                    size: 15,
                                    color: AnalogColors.terracottaCta,
                                  ),
                                  const SizedBox(width: 5),
                                  Text(
                                    'Phóng to QR',
                                    style: Theme.of(context)
                                        .textTheme
                                        .labelMedium
                                        ?.copyWith(
                                          color: AnalogColors.terracottaCta,
                                          fontWeight: FontWeight.w600,
                                        ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ],
          ),
          if (rollsWithCode.isNotEmpty) ...[
            const SizedBox(height: 10),
            SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              child: Row(
                children: [
                  ChoiceChip(
                    label: const Text('Mã đơn'),
                    selected: _selectedRollIndex == -1,
                    onSelected: (_) => setState(() => _selectedRollIndex = -1),
                  ),
                  const SizedBox(width: 6),
                  for (int i = 0; i < widget.order.rolls.length; i++)
                    if (widget.order.rolls[i].rollCode.isNotEmpty) ...[
                      ChoiceChip(
                        label: Text('Cuộn ${i + 1}'),
                        selected: _selectedRollIndex == i,
                        onSelected: (_) =>
                            setState(() => _selectedRollIndex = i),
                      ),
                      const SizedBox(width: 6),
                    ],
                ],
              ),
            ),
          ],
        ],
      ),
    );
  }
}

/// Hộp thoại phóng to mã QR độ sáng cao để Shipper hoặc nhân viên quầy Lab quét trực tiếp.
Future<void> showQrFullscreenDialog(
  BuildContext context, {
  required String qrPayload,
  required String displayCode,
  required String labName,
  required int totalRolls,
}) {
  return showDialog<void>(
    context: context,
    builder: (dialogContext) => Dialog(
      backgroundColor: Colors.white,
      surfaceTintColor: Colors.transparent,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(AnalogRadii.modal),
      ),
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Row(
              children: [
                Expanded(
                  child: Text(
                    'Mã QR gửi phim',
                    style: AnalogTheme.editorialStyle(fontSize: 20),
                  ),
                ),
                IconButton(
                  tooltip: 'Đóng',
                  onPressed: () => Navigator.of(dialogContext).pop(),
                  icon: const Icon(Icons.close_rounded),
                ),
              ],
            ),
            const SizedBox(height: 6),
            Text(
              '$labName · $totalRolls cuộn phim',
              textAlign: TextAlign.center,
              style: Theme.of(dialogContext).textTheme.bodySmall,
            ),
            const SizedBox(height: 18),
            Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(AnalogRadii.card),
                border: Border.all(color: AnalogColors.borderStrong),
              ),
              child: QrImageView(
                key: const Key('fullscreen_qr_image'),
                data: qrPayload,
                size: 230,
                version: QrVersions.auto,
                errorCorrectionLevel: QrErrorCorrectLevel.H,
                backgroundColor: Colors.white,
                eyeStyle: const QrEyeStyle(
                  eyeShape: QrEyeShape.square,
                  color: AnalogColors.ink,
                ),
                dataModuleStyle: const QrDataModuleStyle(
                  dataModuleShape: QrDataModuleShape.square,
                  color: AnalogColors.ink,
                ),
              ),
            ),
            const SizedBox(height: 14),
            SelectableText(
              displayCode,
              style: Theme.of(dialogContext).textTheme.titleMedium?.copyWith(
                fontFeatures: const [FontFeature.tabularFigures()],
                letterSpacing: 0.4,
              ),
            ),
            const SizedBox(height: 6),
            Text(
              'Đưa mã này cho Shipper hoặc quầy tiếp nhận Phòng Lab quét để bắt đầu tính thời gian SLA.',
              textAlign: TextAlign.center,
              style: Theme.of(dialogContext).textTheme.bodySmall,
            ),
            const SizedBox(height: 18),
            AnalogButton(
              label: 'Sao chép mã',
              variant: AnalogButtonVariant.outline,
              leadingIcon: Icons.copy_rounded,
              fullWidth: true,
              onPressed: () async {
                await Clipboard.setData(ClipboardData(text: displayCode));
                if (dialogContext.mounted) {
                  Navigator.of(dialogContext).pop();
                }
                if (context.mounted) {
                  ScaffoldMessenger.of(context).showSnackBar(
                    SnackBar(content: Text('Đã sao chép mã đơn $displayCode')),
                  );
                }
              },
            ),
          ],
        ),
      ),
    ),
  );
}
