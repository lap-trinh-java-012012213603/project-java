import 'package:material_ui/material_ui.dart';

import '../../../../core/theme/analog_colors.dart';
import '../../../../core/theme/analog_theme.dart';
import '../../../../core/utils/formatters.dart';
import '../../../../core/widgets/widgets.dart';
import '../../models/orders_wallet_models.dart';

/// Thẻ Ví AnalogHub chuẩn Stitch (`7da26fa3aab64966ab629ec3b2d15c3f`):
/// hiển thị Số dư khả dụng vs Tạm giữ Escrow, kèm nút Nạp tiền vào ví & Rút tiền.
class WalletSummaryCard extends StatelessWidget {
  const WalletSummaryCard({
    super.key,
    required this.wallet,
    required this.onTopup,
    required this.onWithdraw,
    this.onViewDetails,
    this.isLoading = false,
  });

  final WalletSummary? wallet;
  final VoidCallback onTopup;
  final VoidCallback onWithdraw;
  final VoidCallback? onViewDetails;
  final bool isLoading;

  @override
  Widget build(BuildContext context) {
    final available = wallet?.availableBalanceVnd ?? 0;
    final escrow = wallet?.pendingEscrowReceivableVnd ?? 0;
    final locked = wallet?.lockedBalanceVnd ?? 0;

    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AnalogColors.canvas,
        borderRadius: BorderRadius.circular(AnalogRadii.card),
        border: Border.all(color: AnalogColors.border),
        boxShadow: AnalogColors.cardShadow,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 30,
                height: 30,
                decoration: BoxDecoration(
                  color: AnalogColors.terracottaFixed.withValues(alpha: 0.7),
                  shape: BoxShape.circle,
                ),
                child: const Icon(
                  Icons.account_balance_wallet_outlined,
                  size: 16,
                  color: AnalogColors.terracottaCta,
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  'Ví AnalogHub',
                  style: AnalogTheme.editorialStyle(
                    fontSize: 17,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ),
              if (onViewDetails != null)
                TextButton(
                  onPressed: onViewDetails,
                  style: TextButton.styleFrom(
                    padding: const EdgeInsets.symmetric(horizontal: 6),
                    minimumSize: const Size(0, 32),
                  ),
                  child: const Text('Xem chi tiết →'),
                )
              else
                Text(
                  'An toàn & Bảo mật',
                  style: Theme.of(context).textTheme.labelSmall,
                ),
            ],
          ),
          const SizedBox(height: 12),
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: AnalogColors.pill,
              borderRadius: BorderRadius.circular(AnalogRadii.control),
            ),
            child: isLoading && wallet == null
                ? const Center(
                    child: Padding(
                      padding: EdgeInsets.symmetric(vertical: 10),
                      child: SizedBox(
                        width: 20,
                        height: 20,
                        child: CircularProgressIndicator(
                          strokeWidth: 2,
                          color: AnalogColors.terracottaCta,
                        ),
                      ),
                    ),
                  )
                : IntrinsicHeight(
                    child: Row(
                      children: [
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                'Số dư khả dụng',
                                style: Theme.of(context).textTheme.labelSmall,
                              ),
                              const SizedBox(height: 4),
                              Text(
                                formatVnd(available),
                                key: const Key('wallet_available_balance_text'),
                                style: Theme.of(context)
                                    .textTheme
                                    .titleMedium
                                    ?.copyWith(
                                      fontWeight: FontWeight.w700,
                                      fontFeatures: const [
                                        FontFeature.tabularFigures(),
                                      ],
                                    ),
                              ),
                            ],
                          ),
                        ),
                        Container(
                          width: 1,
                          margin: const EdgeInsets.symmetric(horizontal: 12),
                          color: AnalogColors.borderStrong,
                        ),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                'Tạm giữ Escrow',
                                style: Theme.of(context).textTheme.labelSmall,
                              ),
                              const SizedBox(height: 4),
                              Text(
                                formatVnd(escrow),
                                key: const Key('wallet_escrow_balance_text'),
                                style: Theme.of(context)
                                    .textTheme
                                    .titleMedium
                                    ?.copyWith(
                                      color: AnalogColors.terracottaCta,
                                      fontWeight: FontWeight.w600,
                                      fontFeatures: const [
                                        FontFeature.tabularFigures(),
                                      ],
                                    ),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
          ),
          if (locked > 0) ...[
            const SizedBox(height: 8),
            Container(
              width: double.infinity,
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
              decoration: BoxDecoration(
                color: AnalogColors.amberBg,
                borderRadius: BorderRadius.circular(AnalogRadii.control),
              ),
              child: Text(
                'Đang tạm khóa chờ đối soát rút tiền: ${formatVnd(locked)}',
                style: Theme.of(context).textTheme.labelSmall?.copyWith(
                  color: AnalogColors.amber,
                  fontWeight: FontWeight.w500,
                ),
              ),
            ),
          ],
          const SizedBox(height: 14),
          Row(
            children: [
              Expanded(
                child: AnalogButton(
                  key: const Key('wallet_topup_btn'),
                  label: 'Nạp tiền vào ví',
                  variant: AnalogButtonVariant.outline,
                  onPressed: onTopup,
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: AnalogButton(
                  key: const Key('wallet_withdraw_btn'),
                  label: 'Rút tiền',
                  variant: AnalogButtonVariant.primary,
                  onPressed: onWithdraw,
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
