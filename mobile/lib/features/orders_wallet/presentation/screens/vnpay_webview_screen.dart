import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:webview_flutter/webview_flutter.dart';

import '../../../../core/network/api_envelope.dart';
import '../../../../core/theme/analog_colors.dart';
import '../../../../core/utils/formatters.dart';
import '../../../../core/widgets/widgets.dart';
import '../../data/orders_wallet_repository.dart';
import '../../models/orders_wallet_models.dart';

/// Màn hình thanh toán cổng VNPay QR trong WebView, tự chặn callback URL để xác thực IPN
/// và kiểm tra trạng thái giao dịch.
class VnpayWebViewScreen extends ConsumerStatefulWidget {
  const VnpayWebViewScreen({
    super.key,
    required this.checkoutUrl,
    required this.txnCode,
    required this.amountVnd,
    this.title = 'Thanh toán VNPay',
  });

  final String checkoutUrl;
  final String txnCode;
  final num amountVnd;
  final String title;

  @override
  ConsumerState<VnpayWebViewScreen> createState() => _VnpayWebViewScreenState();
}

class _VnpayWebViewScreenState extends ConsumerState<VnpayWebViewScreen> {
  late final WebViewController _webController;
  int _progress = 0;
  bool _verifyingCallback = false;
  bool _handledCallback = false;

  @override
  void initState() {
    super.initState();
    _webController = WebViewController()
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setNavigationDelegate(
        NavigationDelegate(
          onProgress: (p) {
            if (mounted) setState(() => _progress = p);
          },
          onNavigationRequest: (request) {
            if (_isCallbackUrl(request.url)) {
              _handleCallbackUri(Uri.tryParse(request.url));
              return NavigationDecision.prevent;
            }
            return NavigationDecision.navigate;
          },
          onPageStarted: (url) {
            if (_isCallbackUrl(url)) {
              _handleCallbackUri(Uri.tryParse(url));
            }
          },
        ),
      )
      ..loadRequest(Uri.parse(widget.checkoutUrl));
  }

  bool _isCallbackUrl(String rawUrl) {
    final lower = rawUrl.toLowerCase();
    return lower.contains('/orders/payment-callback') ||
        lower.startsWith('analoghub://payment-callback') ||
        (lower.contains('vnp_responsecode=') && lower.contains('vnp_txnref='));
  }

  Future<void> _handleCallbackUri(Uri? uri) async {
    if (_handledCallback || uri == null) return;
    _handledCallback = true;
    setState(() => _verifyingCallback = true);

    final vnpParams = <String, String>{};
    uri.queryParameters.forEach((key, value) {
      if (key.startsWith('vnp_')) {
        vnpParams[key] = value;
      }
    });

    final repo = ref.read(ordersWalletRepositoryProvider);
    final txnRef = (vnpParams['vnp_TxnRef'] ?? widget.txnCode).trim();
    final responseCode = vnpParams['vnp_ResponseCode']?.trim() ?? '';
    final txnStatusParam = vnpParams['vnp_TransactionStatus']?.trim();

    try {
      if (vnpParams.containsKey('vnp_SecureHash') &&
          vnpParams.containsKey('vnp_ResponseCode')) {
        final ipn = await repo.confirmVnpayIpn(vnpParams);
        final rspCode = ipn['RspCode']?.toString() ?? '';
        if (rspCode != '00' && rspCode != '02') {
          if (mounted) {
            Navigator.of(context).pop(
              VnpayPaymentResult(
                succeeded: false,
                txnCode: txnRef,
                amountVnd: widget.amountVnd,
                message:
                    'Không thể xác thực chữ ký giao dịch VNPay (mã $rspCode).',
              ),
            );
          }
          return;
        }
      }

      final txn = await repo.getTransactionStatus(txnRef);
      final isSuccess =
          txn.isSucceeded ||
          (responseCode == '00' &&
              (txnStatusParam == null || txnStatusParam == '00'));

      if (mounted) {
        Navigator.of(context).pop(
          VnpayPaymentResult(
            succeeded: isSuccess,
            txnCode: txn.txnCode,
            amountVnd: txn.amountVnd,
            message: isSuccess
                ? 'Thanh toán ${formatVnd(txn.amountVnd)} qua VNPay thành công.'
                : 'Giao dịch VNPay chưa hoàn tất (trạng thái: ${txn.status}).',
          ),
        );
      }
    } catch (error) {
      if (mounted) {
        Navigator.of(context).pop(
          VnpayPaymentResult(
            succeeded: false,
            txnCode: txnRef,
            amountVnd: widget.amountVnd,
            message: parseApiError(error),
          ),
        );
      }
    }
  }

  Future<void> _checkStatusManually() async {
    setState(() => _verifyingCallback = true);
    try {
      final txn = await ref
          .read(ordersWalletRepositoryProvider)
          .getTransactionStatus(widget.txnCode);
      if (!mounted) return;
      if (txn.isSucceeded) {
        Navigator.of(context).pop(
          VnpayPaymentResult(
            succeeded: true,
            txnCode: txn.txnCode,
            amountVnd: txn.amountVnd,
            message:
                'Giao dịch ${txn.txnCode} (${formatVnd(txn.amountVnd)}) đã được xác nhận thành công.',
          ),
        );
      } else {
        setState(() => _verifyingCallback = false);
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              'Giao dịch ${txn.txnCode} hiện ở trạng thái: ${txn.status}.',
            ),
          ),
        );
      }
    } catch (error) {
      if (mounted) {
        setState(() => _verifyingCallback = false);
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(parseApiError(error))));
      }
    }
  }

  Future<void> _openInExternalBrowser() async {
    final uri = Uri.tryParse(widget.checkoutUrl);
    if (uri != null && await canLaunchUrl(uri)) {
      await launchUrl(uri, mode: LaunchMode.externalApplication);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(widget.title),
            Text(
              '${widget.txnCode} · ${formatVnd(widget.amountVnd)}',
              style: Theme.of(context).textTheme.bodySmall,
            ),
          ],
        ),
        actions: [
          IconButton(
            tooltip: 'Mở trình duyệt ngoài',
            onPressed: _openInExternalBrowser,
            icon: const Icon(Icons.open_in_new_rounded, size: 20),
          ),
        ],
      ),
      body: Stack(
        children: [
          Column(
            children: [
              if (_progress < 100)
                LinearProgressIndicator(
                  value: _progress / 100,
                  minHeight: 2.5,
                  color: AnalogColors.terracottaCta,
                  backgroundColor: AnalogColors.pill,
                ),
              Expanded(child: WebViewWidget(controller: _webController)),
              SafeArea(
                top: false,
                child: Container(
                  padding: const EdgeInsets.fromLTRB(16, 10, 16, 12),
                  decoration: const BoxDecoration(
                    color: AnalogColors.canvas,
                    border: Border(top: BorderSide(color: AnalogColors.border)),
                  ),
                  child: Row(
                    children: [
                      Expanded(
                        child: AnalogButton(
                          label: 'Đóng',
                          variant: AnalogButtonVariant.outline,
                          onPressed: _verifyingCallback
                              ? null
                              : () => Navigator.of(context).pop(
                                  VnpayPaymentResult(
                                    succeeded: false,
                                    cancelled: true,
                                    txnCode: widget.txnCode,
                                    amountVnd: widget.amountVnd,
                                    message: 'Bạn đã đóng màn hình thanh toán.',
                                  ),
                                ),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        flex: 2,
                        child: AnalogButton(
                          key: const Key('vnpay_check_status_btn'),
                          label: 'Kiểm tra trạng thái',
                          isLoading: _verifyingCallback,
                          onPressed: _verifyingCallback
                              ? null
                              : _checkStatusManually,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ),
          if (_verifyingCallback)
            Positioned.fill(
              child: ColoredBox(
                color: Colors.white.withValues(alpha: 0.85),
                child: const Center(
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      CircularProgressIndicator(
                        color: AnalogColors.terracottaCta,
                      ),
                      SizedBox(height: 12),
                      Text('Đang xác thực kết quả thanh toán VNPay...'),
                    ],
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}
