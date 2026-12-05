import 'package:analoghub_mobile/core/network/api_envelope.dart';
import 'package:analoghub_mobile/core/storage/auth_session.dart';
import 'package:analoghub_mobile/core/theme/analog_colors.dart';
import 'package:analoghub_mobile/core/theme/analog_theme.dart';
import 'package:analoghub_mobile/core/utils/formatters.dart';
import 'package:analoghub_mobile/core/utils/vn_locations.dart';
import 'package:analoghub_mobile/core/widgets/widgets.dart';
import 'package:analoghub_mobile/features/auth_profile/models/auth_profile_models.dart';
import 'package:analoghub_mobile/features/auth_profile/presentation/controllers/auth_profile_controllers.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

/// Màn hình đăng ký nâng cấp vai trò đối tác (`DELIVERY_PARTNER`, `LAB_OWNER`, `EXPERT`)
/// khớp `RoleApplicationController` & `RoleApplicationPayloadValidator.java`.
class RoleApplicationScreen extends ConsumerStatefulWidget {
  const RoleApplicationScreen({super.key, this.initialRole});

  final String? initialRole;

  @override
  ConsumerState<RoleApplicationScreen> createState() =>
      _RoleApplicationScreenState();
}

class _RoleApplicationScreenState extends ConsumerState<RoleApplicationScreen> {
  final _formKey = GlobalKey<FormState>();

  late String _selectedRole;

  // DELIVERY_PARTNER fields
  String _vehicleType = 'Xe máy';
  final _licensePlateCtrl = TextEditingController();
  String _operatingProvinceCode = '79';

  // LAB_OWNER fields
  final _labNameCtrl = TextEditingController();
  final _labAddressCtrl = TextEditingController();
  final _equipmentCtrl = TextEditingController(
    text: 'Noritsu HS-1800, Fuji Frontier SP-3000',
  );
  final Set<String> _labProcesses = {'C41', 'BW'};

  // EXPERT fields
  final _yearsExpCtrl = TextEditingController(text: '3');
  final _bioCtrl = TextEditingController();
  final Set<String> _expertAreas = {'Buồng tối & Hóa chất'};

  bool _submitting = false;
  String? _errorMessage;

  @override
  void initState() {
    super.initState();
    const validRoles = {
      UserRoles.deliveryPartner,
      UserRoles.labOwner,
      UserRoles.expert,
    };
    _selectedRole = validRoles.contains(widget.initialRole)
        ? widget.initialRole!
        : UserRoles.deliveryPartner;
  }

  @override
  void dispose() {
    _licensePlateCtrl.dispose();
    _labNameCtrl.dispose();
    _labAddressCtrl.dispose();
    _equipmentCtrl.dispose();
    _yearsExpCtrl.dispose();
    _bioCtrl.dispose();
    super.dispose();
  }

  Map<String, dynamic> _buildPortfolioPayload() {
    switch (_selectedRole) {
      case UserRoles.deliveryPartner:
        return {
          'vehicleType': _vehicleType,
          'licensePlate': _licensePlateCtrl.text.trim(),
          'operatingArea': getProvinceName(_operatingProvinceCode),
          'provinceCode': _operatingProvinceCode,
        };
      case UserRoles.labOwner:
        final equipment = _equipmentCtrl.text
            .split(',')
            .map((e) => e.trim())
            .where((e) => e.isNotEmpty)
            .toList();
        return {
          'proposedLabName': _labNameCtrl.text.trim(),
          'labAddress': _labAddressCtrl.text.trim(),
          'provinceCode': _operatingProvinceCode,
          'equipmentList': equipment,
          'supportedProcesses': _labProcesses.toList(),
        };
      case UserRoles.expert:
      default:
        return {
          'specialtyAreas': _expertAreas.toList(),
          'yearsOfExperience': int.tryParse(_yearsExpCtrl.text.trim()) ?? 1,
          if (_bioCtrl.text.trim().isNotEmpty)
            'portfolioBio': _bioCtrl.text.trim(),
        };
    }
  }

  Future<void> _submitApplication() async {
    if (!(_formKey.currentState?.validate() ?? false)) return;

    if (_selectedRole == UserRoles.labOwner && _labProcesses.isEmpty) {
      setState(() => _errorMessage = 'Vui lòng chọn ít nhất 1 quy trình tráng.');
      return;
    }
    if (_selectedRole == UserRoles.expert && _expertAreas.isEmpty) {
      setState(
        () => _errorMessage = 'Vui lòng chọn ít nhất 1 lĩnh vực chuyên môn.',
      );
      return;
    }

    setState(() {
      _submitting = true;
      _errorMessage = null;
    });

    try {
      await ref
          .read(roleApplicationControllerProvider.notifier)
          .submit(
            requestedRole: _selectedRole,
            portfolioPayload: _buildPortfolioPayload(),
          );
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text(
              'Đã nộp hồ sơ thành công. AnalogHub sẽ xét duyệt trong 24–48 giờ.',
            ),
          ),
        );
        _licensePlateCtrl.clear();
        _labNameCtrl.clear();
        _labAddressCtrl.clear();
        _bioCtrl.clear();
      }
    } catch (error) {
      if (mounted) {
        setState(() => _errorMessage = parseApiError(error));
      }
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final appsAsync = ref.watch(roleApplicationControllerProvider);

    return Scaffold(
      appBar: AppBar(title: const Text('Đăng ký Đối tác AnalogHub')),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 16, 16, 36),
        children: [
          Text(
            'Nâng cấp vai trò đồng hành',
            style: AnalogTheme.editorialStyle(fontSize: 24),
          ),
          const SizedBox(height: 6),
          Text(
            'Chọn vai trò bạn muốn đăng ký. Hồ sơ sẽ được đội ngũ AnalogHub xét duyệt trong 24–48 giờ.',
            style: Theme.of(context).textTheme.bodyMedium,
          ),
          const SizedBox(height: 16),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              _roleChoiceChip(
                UserRoles.deliveryPartner,
                'Đối tác Giao nhận',
                Icons.two_wheeler_rounded,
              ),
              _roleChoiceChip(
                UserRoles.labOwner,
                'Chủ Phòng Lab',
                Icons.storefront_outlined,
              ),
              _roleChoiceChip(
                UserRoles.expert,
                'Chuyên gia Nhiếp ảnh',
                Icons.auto_stories_outlined,
              ),
            ],
          ),
          const SizedBox(height: 18),
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: AnalogColors.canvas,
              borderRadius: BorderRadius.circular(AnalogRadii.card),
              border: Border.all(color: AnalogColors.border),
            ),
            child: Form(
              key: _formKey,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  if (_errorMessage != null) ...[
                    Container(
                      padding: const EdgeInsets.all(10),
                      decoration: BoxDecoration(
                        color: AnalogColors.brickBg,
                        borderRadius: BorderRadius.circular(
                          AnalogRadii.control,
                        ),
                      ),
                      child: Text(
                        _errorMessage!,
                        style: Theme.of(context).textTheme.bodySmall?.copyWith(
                          color: AnalogColors.brick,
                        ),
                      ),
                    ),
                    const SizedBox(height: 12),
                  ],
                  if (_selectedRole == UserRoles.deliveryPartner)
                    ..._buildDeliveryFields()
                  else if (_selectedRole == UserRoles.labOwner)
                    ..._buildLabOwnerFields()
                  else
                    ..._buildExpertFields(),
                  const SizedBox(height: 18),
                  AnalogButton(
                    key: const Key('role_application_submit_btn'),
                    label: 'Gửi hồ sơ xét duyệt',
                    fullWidth: true,
                    size: AnalogButtonSize.lg,
                    isLoading: _submitting,
                    onPressed: _submitting ? null : _submitApplication,
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 24),
          Text(
            'Hồ sơ đã nộp của bạn',
            style: AnalogTheme.editorialStyle(fontSize: 20),
          ),
          const SizedBox(height: 10),
          appsAsync.when(
            loading: () => const Padding(
              padding: EdgeInsets.all(24),
              child: Center(
                child: CircularProgressIndicator(
                  color: AnalogColors.terracottaCta,
                ),
              ),
            ),
            error: (error, _) => ErrorRetryView(
              message: parseApiError(error),
              onRetry: () =>
                  ref.read(roleApplicationControllerProvider.notifier).reload(),
            ),
            data: (apps) {
              if (apps.isEmpty) {
                return const EmptyStateView(
                  icon: Icons.assignment_outlined,
                  title: 'Chưa có hồ sơ nào',
                  description:
                      'Hồ sơ đăng ký Đối tác Giao nhận, Phòng Lab hoặc Chuyên gia của bạn sẽ hiển thị trạng thái tại đây.',
                );
              }
              return Column(
                children: [
                  for (final app in apps) ...[
                    _ApplicationStatusCard(application: app),
                    const SizedBox(height: 10),
                  ],
                ],
              );
            },
          ),
        ],
      ),
    );
  }

  Widget _roleChoiceChip(String roleCode, String label, IconData icon) {
    final selected = _selectedRole == roleCode;
    return ChoiceChip(
      avatar: Icon(
        icon,
        size: 16,
        color: selected ? AnalogColors.terracottaCta : AnalogColors.inkSecondary,
      ),
      label: Text(label),
      selected: selected,
      onSelected: _submitting
          ? null
          : (_) => setState(() {
              _selectedRole = roleCode;
              _errorMessage = null;
            }),
    );
  }

  List<Widget> _buildDeliveryFields() {
    return [
      DropdownButtonFormField<String>(
        initialValue: _vehicleType,
        decoration: const InputDecoration(labelText: 'Phương tiện giao nhận'),
        items: const [
          DropdownMenuItem(value: 'Xe máy', child: Text('Xe máy')),
          DropdownMenuItem(value: 'Xe tay ga', child: Text('Xe tay ga')),
          DropdownMenuItem(
            value: 'Ô tô nhỏ (có thùng cách nhiệt)',
            child: Text('Ô tô nhỏ (có thùng cách nhiệt)'),
          ),
        ],
        onChanged: _submitting
            ? null
            : (v) {
                if (v != null) setState(() => _vehicleType = v);
              },
      ),
      const SizedBox(height: 12),
      TextFormField(
        key: const Key('role_license_plate_field'),
        controller: _licensePlateCtrl,
        enabled: !_submitting,
        textCapitalization: TextCapitalization.characters,
        decoration: const InputDecoration(
          labelText: 'Biển kiểm soát',
          hintText: '59-X1 123.45',
        ),
        validator: (v) => (v == null || v.trim().length < 5)
            ? 'Vui lòng nhập biển kiểm soát phương tiện.'
            : null,
      ),
      const SizedBox(height: 12),
      DropdownButtonFormField<String>(
        initialValue: _operatingProvinceCode,
        decoration: const InputDecoration(labelText: 'Khu vực hoạt động chính'),
        items: [
          for (final p in vnProvinces)
            DropdownMenuItem(value: p.code, child: Text(p.name)),
        ],
        onChanged: _submitting
            ? null
            : (v) {
                if (v != null) setState(() => _operatingProvinceCode = v);
              },
      ),
    ];
  }

  List<Widget> _buildLabOwnerFields() {
    return [
      TextFormField(
        controller: _labNameCtrl,
        enabled: !_submitting,
        decoration: const InputDecoration(
          labelText: 'Tên phòng Lab dự kiến',
          hintText: 'Saigon Analog Darkroom',
        ),
        validator: (v) => (v == null || v.trim().length < 2)
            ? 'Vui lòng nhập tên phòng Lab.'
            : null,
      ),
      const SizedBox(height: 12),
      TextFormField(
        controller: _labAddressCtrl,
        enabled: !_submitting,
        decoration: const InputDecoration(
          labelText: 'Địa chỉ phòng Lab',
          hintText: '120 Lý Tự Trọng, Quận 1, TP. Hồ Chí Minh',
        ),
        validator: (v) => (v == null || v.trim().length < 8)
            ? 'Vui lòng nhập địa chỉ phòng Lab chi tiết.'
            : null,
      ),
      const SizedBox(height: 12),
      TextFormField(
        controller: _equipmentCtrl,
        enabled: !_submitting,
        decoration: const InputDecoration(
          labelText: 'Máy tráng & Máy scan (ngăn cách dấu phẩy)',
          hintText: 'Noritsu HS-1800, Fuji Frontier SP-3000',
        ),
        validator: (v) => (v == null || v.trim().isEmpty)
            ? 'Vui lòng liệt kê thiết bị hiện có.'
            : null,
      ),
      const SizedBox(height: 12),
      Text(
        'Quy trình hỗ trợ',
        style: Theme.of(context).textTheme.labelMedium,
      ),
      const SizedBox(height: 6),
      Wrap(
        spacing: 6,
        children: [
          for (final code in ['C41', 'ECN2', 'BW', 'E6'])
            FilterChip(
              label: Text(formatProcessLabel(code)),
              selected: _labProcesses.contains(code),
              showCheckmark: false,
              onSelected: (_) => setState(() {
                _labProcesses.contains(code)
                    ? _labProcesses.remove(code)
                    : _labProcesses.add(code);
              }),
            ),
        ],
      ),
    ];
  }

  List<Widget> _buildExpertFields() {
    const areas = [
      'Buồng tối & Hóa chất',
      'Kỹ thuật quét & Màu sắc',
      'Sửa chữa máy phim cơ',
      'Đánh giá dòng phim',
    ];
    return [
      Text(
        'Lĩnh vực chuyên môn',
        style: Theme.of(context).textTheme.labelMedium,
      ),
      const SizedBox(height: 6),
      Wrap(
        spacing: 6,
        runSpacing: 6,
        children: [
          for (final area in areas)
            FilterChip(
              label: Text(area),
              selected: _expertAreas.contains(area),
              showCheckmark: false,
              onSelected: (_) => setState(() {
                _expertAreas.contains(area)
                    ? _expertAreas.remove(area)
                    : _expertAreas.add(area);
              }),
            ),
        ],
      ),
      const SizedBox(height: 12),
      TextFormField(
        controller: _yearsExpCtrl,
        enabled: !_submitting,
        keyboardType: TextInputType.number,
        decoration: const InputDecoration(labelText: 'Số năm kinh nghiệm'),
        validator: (v) {
          final parsed = int.tryParse(v?.trim() ?? '');
          if (parsed == null || parsed < 1 || parsed > 60) {
            return 'Vui lòng nhập số năm kinh nghiệm hợp lệ (1–60).';
          }
          return null;
        },
      ),
      const SizedBox(height: 12),
      TextFormField(
        controller: _bioCtrl,
        enabled: !_submitting,
        maxLines: 3,
        decoration: const InputDecoration(
          labelText: 'Giới thiệu kinh nghiệm / Workshop đã dẫn (tùy chọn)',
        ),
      ),
    ];
  }
}

class _ApplicationStatusCard extends StatelessWidget {
  const _ApplicationStatusCard({required this.application});

  final RoleApplication application;

  String _roleTitle(String role) {
    return switch (role.toUpperCase()) {
      'DELIVERY_PARTNER' => 'Đối tác Giao nhận (Shipper)',
      'LAB_OWNER' => 'Chủ Phòng Lab',
      'EXPERT' => 'Chuyên gia Nhiếp ảnh',
      _ => 'Đối tác AnalogHub',
    };
  }

  (String, AnalogBadgeVariant) _statusMeta(String status) {
    return switch (status.toUpperCase()) {
      'APPROVED' => ('Đã phê duyệt', AnalogBadgeVariant.sage),
      'REJECTED' => ('Chưa được duyệt', AnalogBadgeVariant.brick),
      _ => ('Đang chờ duyệt', AnalogBadgeVariant.amber),
    };
  }

  @override
  Widget build(BuildContext context) {
    final (statusLabel, variant) = _statusMeta(application.status);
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
          Row(
            children: [
              Expanded(
                child: Text(
                  _roleTitle(application.requestedRole),
                  style: Theme.of(context).textTheme.titleSmall,
                ),
              ),
              AnalogBadge(label: statusLabel, variant: variant, compact: true),
            ],
          ),
          if (application.createdAt != null) ...[
            const SizedBox(height: 4),
            Text(
              'Nộp ngày ${formatDateVi(application.createdAt)}',
              style: Theme.of(context).textTheme.bodySmall,
            ),
          ],
          if (application.reviewNote != null &&
              application.reviewNote!.trim().isNotEmpty) ...[
            const SizedBox(height: 6),
            Text(
              'Ghi chú xét duyệt: ${application.reviewNote}',
              style: Theme.of(context).textTheme.bodySmall?.copyWith(
                color: AnalogColors.inkSecondary,
              ),
            ),
          ],
        ],
      ),
    );
  }
}
