import 'package:material_ui/material_ui.dart';
import 'package:mobile_scanner/mobile_scanner.dart';

import '../../../../core/theme/analog_colors.dart';
import '../../../../core/theme/analog_theme.dart';
import '../../../../core/utils/formatters.dart';
import '../../../../core/widgets/widgets.dart';

/// Header cố định chế độ Đối tác Giao nhận khớp Stitch `b824106e714447698fdc658a375a6a23`:
/// Công tắc "Đang nhận đơn" + dải "Thu nhập hôm nay".
class ShipperTopHeader extends StatelessWidget {
  const ShipperTopHeader({
    super.key,
    required this.isOnline,
    required this.todayEarningsVnd,
    required this.onToggleOnline,
  });

  final bool isOnline;
  final num todayEarningsVnd;
  final VoidCallback onToggleOnline;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.fromLTRB(16, 12, 16, 12),
      decoration: const BoxDecoration(
        color: AnalogColors.canvas,
        border: Border(bottom: BorderSide(color: AnalogColors.border)),
      ),
      child: Column(
        children: [
          Row(
            children: [
              Container(
                width: 34,
                height: 34,
                decoration: const BoxDecoration(
                  color: AnalogColors.terracottaFixed,
                  shape: BoxShape.circle,
                ),
                child: const Icon(
                  Icons.camera_alt_outlined,
                  size: 18,
                  color: AnalogColors.terracottaCta,
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Đối tác Giao nhận',
                      style: AnalogTheme.editorialStyle(
                        fontSize: 19,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    Text(
                      'AnalogHub · Ahamove / Lalamove',
                      style: Theme.of(context).textTheme.bodySmall?.copyWith(
                        fontSize: 11.5,
                        fontWeight: FontWeight.w500,
                      ),
                    ),
                  ],
                ),
              ),
              InkWell(
                key: const Key('shipper_online_toggle_btn'),
                onTap: onToggleOnline,
                borderRadius: BorderRadius.circular(AnalogRadii.pill),
                child: Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 12,
                    vertical: 7,
                  ),
                  decoration: BoxDecoration(
                    color: isOnline ? AnalogColors.sageBg : AnalogColors.pill,
                    borderRadius: BorderRadius.circular(AnalogRadii.pill),
                    border: Border.all(
                      color: isOnline
                          ? AnalogColors.sage.withValues(alpha: 0.35)
                          : AnalogColors.borderStrong,
                    ),
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Container(
                        width: 8,
                        height: 8,
                        decoration: BoxDecoration(
                          color: isOnline
                              ? AnalogColors.sage
                              : AnalogColors.inkMuted,
                          shape: BoxShape.circle,
                        ),
                      ),
                      const SizedBox(width: 6),
                      Text(
                        isOnline ? 'Đang nhận đơn' : 'Tạm nghỉ',
                        style: TextStyle(
                          color: isOnline
                              ? AnalogColors.sage
                              : AnalogColors.inkSecondary,
                          fontSize: 12,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 9),
            decoration: BoxDecoration(
              color: AnalogColors.surface,
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: AnalogColors.border),
            ),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text(
                  'Thu nhập hôm nay',
                  style: Theme.of(context).textTheme.bodySmall?.copyWith(
                    color: AnalogColors.inkSecondary,
                    fontWeight: FontWeight.w500,
                  ),
                ),
                Text(
                  formatVnd(todayEarningsVnd),
                  key: const Key('shipper_today_earnings_text'),
                  style: Theme.of(context).textTheme.titleSmall?.copyWith(
                    fontSize: 14,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// Mở Bottom Sheet Quét QR túi phim bằng `mobile_scanner` 7.5 (kèm ô nhập tay dự phòng).
Future<String?> showBagQrScannerSheet(
  BuildContext context, {
  required String expectedCode,
  bool enableLiveCamera = true,
}) {
  return showModalBottomSheet<String>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    builder: (_) => _BagQrScannerSheet(
      expectedCode: expectedCode,
      enableLiveCamera: enableLiveCamera,
    ),
  );
}

class _BagQrScannerSheet extends StatefulWidget {
  const _BagQrScannerSheet({
    required this.expectedCode,
    required this.enableLiveCamera,
  });

  final String expectedCode;
  final bool enableLiveCamera;

  @override
  State<_BagQrScannerSheet> createState() => _BagQrScannerSheetState();
}

class _BagQrScannerSheetState extends State<_BagQrScannerSheet> {
  MobileScannerController? _scannerController;
  final _manualCtrl = TextEditingController();
  bool _handledScan = false;

  @override
  void initState() {
    super.initState();
    if (widget.enableLiveCamera) {
      _scannerController = MobileScannerController();
    }
  }

  @override
  void dispose() {
    _scannerController?.dispose();
    _manualCtrl.dispose();
    super.dispose();
  }

  void _onBarcodeDetected(BarcodeCapture capture) {
    if (_handledScan) return;
    for (final barcode in capture.barcodes) {
      final raw = barcode.rawValue?.trim();
      if (raw != null && raw.isNotEmpty) {
        _handledScan = true;
        Navigator.of(context).pop(raw);
        return;
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final bottomInset = MediaQuery.of(context).viewInsets.bottom;

    return SingleChildScrollView(
      padding: EdgeInsets.fromLTRB(20, 18, 20, bottomInset + 24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        mainAxisSize: MainAxisSize.min,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  'Quét mã QR niêm phong túi phim',
                  style: AnalogTheme.editorialStyle(fontSize: 19),
                ),
              ),
              IconButton(
                onPressed: () => Navigator.of(context).pop(),
                icon: const Icon(Icons.close_rounded),
              ),
            ],
          ),
          Text(
            'Hướng camera vào tem QR trên túi đựng cuộn phim (mã kỳ vọng: ${widget.expectedCode}).',
            style: Theme.of(context).textTheme.bodySmall,
          ),
          const SizedBox(height: 14),
          if (widget.enableLiveCamera && _scannerController != null)
            ClipRRect(
              borderRadius: BorderRadius.circular(AnalogRadii.card),
              child: SizedBox(
                height: 220,
                child: MobileScanner(
                  controller: _scannerController!,
                  onDetect: _onBarcodeDetected,
                ),
              ),
            ),
          const SizedBox(height: 14),
          TextField(
            key: const Key('qr_manual_code_input'),
            controller: _manualCtrl,
            textCapitalization: TextCapitalization.characters,
            decoration: InputDecoration(
              labelText: 'Hoặc nhập mã trên tem túi phim',
              hintText: widget.expectedCode,
            ),
          ),
          const SizedBox(height: 12),
          AnalogButton(
            key: const Key('qr_confirm_code_btn'),
            label: 'Đối soát mã túi phim',
            fullWidth: true,
            onPressed: () {
              final code = _manualCtrl.text.trim();
              if (code.isNotEmpty) {
                Navigator.of(context).pop(code);
              }
            },
          ),
        ],
      ),
    );
  }
}
