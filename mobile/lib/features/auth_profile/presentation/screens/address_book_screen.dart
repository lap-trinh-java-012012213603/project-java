import 'package:analoghub_mobile/core/network/api_envelope.dart';
import 'package:analoghub_mobile/core/theme/analog_colors.dart';
import 'package:analoghub_mobile/core/utils/vn_locations.dart';
import 'package:analoghub_mobile/core/widgets/widgets.dart';
import 'package:analoghub_mobile/features/auth_profile/models/auth_profile_models.dart';
import 'package:analoghub_mobile/features/auth_profile/presentation/controllers/auth_profile_controllers.dart';
import 'package:analoghub_mobile/features/auth_profile/presentation/widgets/inline_address_sheet.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

class AddressBookScreen extends ConsumerWidget {
  const AddressBookScreen({super.key});

  Future<void> _confirmDelete(
    BuildContext context,
    WidgetRef ref,
    UserAddress address,
  ) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Xóa địa chỉ này?'),
        content: Text(
          'Địa chỉ của ${address.recipientName} sẽ bị xóa khỏi sổ địa chỉ nhận & trả phim.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(false),
            child: const Text('Hủy'),
          ),
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(true),
            child: const Text(
              'Xóa',
              style: TextStyle(color: AnalogColors.brick),
            ),
          ),
        ],
      ),
    );
    if (confirmed != true) return;

    try {
      await ref
          .read(addressBookControllerProvider.notifier)
          .deleteAddress(address.id);
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Đã xóa địa chỉ khỏi sổ địa chỉ.')),
        );
      }
    } catch (error) {
      if (context.mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(parseApiError(error))));
      }
    }
  }

  Future<void> _setDefault(
    BuildContext context,
    WidgetRef ref,
    UserAddress address,
  ) async {
    try {
      await ref
          .read(addressBookControllerProvider.notifier)
          .setDefaultAddress(address);
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Đã cập nhật địa chỉ mặc định.')),
        );
      }
    } catch (error) {
      if (context.mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(parseApiError(error))));
      }
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final addressesAsync = ref.watch(addressBookControllerProvider);

    return Scaffold(
      appBar: AppBar(
        title: const Text('Sổ địa chỉ nhận & trả phim'),
        actions: [
          IconButton(
            tooltip: 'Thêm địa chỉ mới',
            onPressed: () => showInlineAddressSheet(
              context,
              startInFormMode: true,
            ),
            icon: const Icon(Icons.add_rounded),
          ),
        ],
      ),
      body: addressesAsync.when(
        loading: () => const Center(
          child: CircularProgressIndicator(color: AnalogColors.terracottaCta),
        ),
        error: (error, _) => ErrorRetryView(
          message: parseApiError(error),
          onRetry: () =>
              ref.read(addressBookControllerProvider.notifier).reload(),
        ),
        data: (addresses) {
          if (addresses.isEmpty) {
            return EmptyStateView(
              icon: Icons.location_on_outlined,
              title: 'Chưa có địa chỉ nhận & trả phim',
              description:
                  'Lưu sẵn địa chỉ nhà hoặc nơi làm việc để đặt lịch lấy cuộn phim và mua bán máy ảnh nhanh chóng.',
              actionLabel: 'Thêm địa chỉ đầu tiên',
              onAction: () =>
                  showInlineAddressSheet(context, startInFormMode: true),
            );
          }

          return RefreshIndicator(
            color: AnalogColors.terracottaCta,
            onRefresh: () =>
                ref.read(addressBookControllerProvider.notifier).reload(),
            child: ListView.separated(
              padding: const EdgeInsets.fromLTRB(16, 16, 16, 96),
              itemCount: addresses.length,
              separatorBuilder: (_, _) => const SizedBox(height: 12),
              itemBuilder: (context, index) {
                final addr = addresses[index];
                return _AddressCard(
                  address: addr,
                  onEdit: () => showInlineAddressSheet(
                    context,
                    editingAddress: addr,
                    startInFormMode: true,
                  ),
                  onSetDefault: addr.isDefault
                      ? null
                      : () => _setDefault(context, ref, addr),
                  onDelete: () => _confirmDelete(context, ref, addr),
                );
              },
            ),
          );
        },
      ),
      bottomNavigationBar: SafeArea(
        top: false,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 16),
          child: AnalogButton(
            key: const Key('address_book_add_button'),
            label: 'Thêm địa chỉ mới',
            leadingIcon: Icons.add_location_alt_outlined,
            fullWidth: true,
            size: AnalogButtonSize.lg,
            onPressed: () =>
                showInlineAddressSheet(context, startInFormMode: true),
          ),
        ),
      ),
    );
  }
}

class _AddressCard extends StatelessWidget {
  const _AddressCard({
    required this.address,
    required this.onEdit,
    required this.onSetDefault,
    required this.onDelete,
  });

  final UserAddress address;
  final VoidCallback onEdit;
  final VoidCallback? onSetDefault;
  final VoidCallback onDelete;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AnalogColors.canvas,
        borderRadius: BorderRadius.circular(AnalogRadii.card),
        border: Border.all(
          color: address.isDefault
              ? AnalogColors.sage.withValues(alpha: 0.4)
              : AnalogColors.border,
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  address.recipientName,
                  style: Theme.of(context).textTheme.titleMedium,
                ),
              ),
              if (address.isDefault)
                const AnalogBadge(
                  label: 'Mặc định',
                  variant: AnalogBadgeVariant.sage,
                  compact: true,
                ),
            ],
          ),
          const SizedBox(height: 4),
          Text(
            address.recipientPhone,
            style: Theme.of(context).textTheme.labelMedium?.copyWith(
              color: AnalogColors.inkSecondary,
            ),
          ),
          const SizedBox(height: 6),
          Text(
            address.fullAddress,
            style: Theme.of(context).textTheme.bodyMedium?.copyWith(
              color: AnalogColors.ink,
            ),
          ),
          const SizedBox(height: 2),
          Text(
            formatLocationArea(
              provinceCode: address.provinceCode,
              districtCode: address.districtCode,
              wardCode: address.wardCode,
            ),
            style: Theme.of(context).textTheme.bodySmall,
          ),
          const SizedBox(height: 12),
          const Divider(height: 1),
          const SizedBox(height: 8),
          Row(
            children: [
              if (onSetDefault != null)
                TextButton(
                  onPressed: onSetDefault,
                  style: TextButton.styleFrom(
                    padding: const EdgeInsets.symmetric(horizontal: 8),
                    minimumSize: Size.zero,
                  ),
                  child: const Text('Đặt mặc định'),
                ),
              const Spacer(),
              TextButton.icon(
                onPressed: onEdit,
                icon: const Icon(Icons.edit_outlined, size: 16),
                label: const Text('Sửa'),
              ),
              TextButton.icon(
                onPressed: onDelete,
                style: TextButton.styleFrom(
                  foregroundColor: AnalogColors.brick,
                ),
                icon: const Icon(Icons.delete_outline_rounded, size: 16),
                label: const Text('Xóa'),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
