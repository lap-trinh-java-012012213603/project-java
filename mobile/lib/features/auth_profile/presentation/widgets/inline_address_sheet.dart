import 'package:analoghub_mobile/core/network/api_envelope.dart';
import 'package:analoghub_mobile/core/theme/analog_colors.dart';
import 'package:analoghub_mobile/core/theme/analog_theme.dart';
import 'package:analoghub_mobile/core/utils/vn_locations.dart';
import 'package:analoghub_mobile/core/widgets/widgets.dart';
import 'package:analoghub_mobile/features/auth_profile/models/auth_profile_models.dart';
import 'package:analoghub_mobile/features/auth_profile/presentation/controllers/auth_profile_controllers.dart';
import 'package:analoghub_mobile/features/auth_profile/presentation/validators.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

/// Mở Bottom Sheet chọn hoặc thêm mới địa chỉ nhận & trả phim dùng chung cho
/// Sổ địa chỉ (`MOB-02`), Đặt lịch tráng phim (`MOB-04`) và Chợ máy (`MOB-07`).
Future<UserAddress?> showInlineAddressSheet(
  BuildContext context, {
  UserAddress? editingAddress,
  String? selectedAddressId,
  bool startInFormMode = false,
}) {
  return showModalBottomSheet<UserAddress>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    builder: (_) => InlineAddressSheet(
      editingAddress: editingAddress,
      selectedAddressId: selectedAddressId,
      startInFormMode: startInFormMode || editingAddress != null,
    ),
  );
}

class InlineAddressSheet extends ConsumerStatefulWidget {
  const InlineAddressSheet({
    super.key,
    this.editingAddress,
    this.selectedAddressId,
    this.startInFormMode = false,
  });

  final UserAddress? editingAddress;
  final String? selectedAddressId;
  final bool startInFormMode;

  @override
  ConsumerState<InlineAddressSheet> createState() => _InlineAddressSheetState();
}

class _InlineAddressSheetState extends ConsumerState<InlineAddressSheet> {
  final _formKey = GlobalKey<FormState>();
  late final TextEditingController _nameController;
  late final TextEditingController _phoneController;
  late final TextEditingController _addressController;

  late bool _isFormMode;
  late String _provinceCode;
  late String _districtCode;
  late String _wardCode;
  late bool _isDefault;
  bool _submitting = false;
  String? _errorMessage;

  @override
  void initState() {
    super.initState();
    final editing = widget.editingAddress;
    _isFormMode = widget.startInFormMode || editing != null;

    _nameController = TextEditingController(text: editing?.recipientName ?? '');
    _phoneController = TextEditingController(
      text: editing?.recipientPhone ?? '',
    );
    _addressController = TextEditingController(
      text: editing?.fullAddress ?? '',
    );
    _isDefault = editing?.isDefault ?? true;

    final initialProvince = _findProvinceOrFirst(editing?.provinceCode);
    _provinceCode = initialProvince.code;
    final initialDistrict = _findDistrictOrFirst(
      initialProvince,
      editing?.districtCode,
    );
    _districtCode = initialDistrict.code;
    final initialWard = _findWardOrFirst(initialDistrict, editing?.wardCode);
    _wardCode = initialWard.code;
  }

  @override
  void dispose() {
    _nameController.dispose();
    _phoneController.dispose();
    _addressController.dispose();
    super.dispose();
  }

  VnProvince _findProvinceOrFirst(String? code) {
    for (final p in vnProvinces) {
      if (p.code == code) return p;
    }
    return vnProvinces.first;
  }

  VnDistrict _findDistrictOrFirst(VnProvince province, String? code) {
    for (final d in province.districts) {
      if (d.code == code) return d;
    }
    return province.districts.first;
  }

  VnWard _findWardOrFirst(VnDistrict district, String? code) {
    for (final w in district.wards) {
      if (w.code == code) return w;
    }
    return district.wards.first;
  }

  void _onProvinceChanged(String? nextCode) {
    if (nextCode == null) return;
    final province = _findProvinceOrFirst(nextCode);
    final district = province.districts.first;
    final ward = district.wards.first;
    setState(() {
      _provinceCode = province.code;
      _districtCode = district.code;
      _wardCode = ward.code;
    });
  }

  void _onDistrictChanged(String? nextCode) {
    if (nextCode == null) return;
    final province = _findProvinceOrFirst(_provinceCode);
    final district = _findDistrictOrFirst(province, nextCode);
    setState(() {
      _districtCode = district.code;
      _wardCode = district.wards.first.code;
    });
  }

  Future<void> _submitForm() async {
    if (!(_formKey.currentState?.validate() ?? false)) return;

    setState(() {
      _submitting = true;
      _errorMessage = null;
    });

    final province = _findProvinceOrFirst(_provinceCode);
    final payload = UpsertAddressPayload(
      recipientName: _nameController.text,
      recipientPhone: _phoneController.text,
      fullAddress: _addressController.text,
      provinceCode: _provinceCode,
      districtCode: _districtCode,
      wardCode: _wardCode,
      latitude: province.lat,
      longitude: province.lon,
      isDefault: _isDefault,
    );

    try {
      final notifier = ref.read(addressBookControllerProvider.notifier);
      final saved = widget.editingAddress != null
          ? await notifier.updateAddress(widget.editingAddress!.id, payload)
          : await notifier.createAddress(payload);
      if (mounted) {
        Navigator.of(context).pop(saved);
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
    final bottomInset = MediaQuery.of(context).viewInsets.bottom;

    return Padding(
      padding: EdgeInsets.fromLTRB(20, 16, 20, bottomInset + 24),
      child: _isFormMode ? _buildFormView(context) : _buildPickerView(context),
    );
  }

  Widget _buildPickerView(BuildContext context) {
    final addressesAsync = ref.watch(addressBookControllerProvider);

    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            Expanded(
              child: Text(
                'Chọn địa chỉ nhận & trả phim',
                style: AnalogTheme.editorialStyle(fontSize: 20),
              ),
            ),
            TextButton.icon(
              key: const Key('inline_address_add_new_btn'),
              onPressed: () => setState(() => _isFormMode = true),
              icon: const Icon(Icons.add_rounded, size: 18),
              label: const Text('Thêm mới'),
            ),
          ],
        ),
        const SizedBox(height: 12),
        addressesAsync.when(
          loading: () => const Padding(
            padding: EdgeInsets.symmetric(vertical: 32),
            child: Center(
              child: CircularProgressIndicator(
                color: AnalogColors.terracottaCta,
              ),
            ),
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
                title: 'Chưa có địa chỉ đã lưu',
                description:
                    'Thêm địa chỉ nhận và giao trả cuộn phim để đặt lịch nhanh hơn.',
                actionLabel: '+ Thêm địa chỉ mới',
                onAction: () => setState(() => _isFormMode = true),
              );
            }
            return ConstrainedBox(
              constraints: const BoxConstraints(maxHeight: 360),
              child: ListView.separated(
                shrinkWrap: true,
                itemCount: addresses.length,
                separatorBuilder: (_, _) => const SizedBox(height: 10),
                itemBuilder: (context, index) {
                  final addr = addresses[index];
                  final selected = addr.id == widget.selectedAddressId;
                  return Material(
                    color: selected
                        ? AnalogColors.terracottaSubtle
                        : AnalogColors.canvas,
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(AnalogRadii.card),
                      side: BorderSide(
                        color: selected
                            ? AnalogColors.terracottaCta
                            : AnalogColors.border,
                      ),
                    ),
                    clipBehavior: Clip.antiAlias,
                    child: InkWell(
                      onTap: () => Navigator.of(context).pop(addr),
                      child: Padding(
                        padding: const EdgeInsets.all(14),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              children: [
                                Expanded(
                                  child: Text(
                                    '${addr.recipientName} • ${addr.recipientPhone}',
                                    style: Theme.of(
                                      context,
                                    ).textTheme.titleSmall,
                                  ),
                                ),
                                if (addr.isDefault)
                                  const AnalogBadge(
                                    label: 'Mặc định',
                                    variant: AnalogBadgeVariant.sage,
                                    compact: true,
                                  ),
                              ],
                            ),
                            const SizedBox(height: 4),
                            Text(
                              addr.fullAddress,
                              style: Theme.of(context).textTheme.bodyMedium,
                            ),
                            const SizedBox(height: 2),
                            Text(
                              formatLocationArea(
                                provinceCode: addr.provinceCode,
                                districtCode: addr.districtCode,
                                wardCode: addr.wardCode,
                              ),
                              style: Theme.of(context).textTheme.bodySmall,
                            ),
                          ],
                        ),
                      ),
                    ),
                  );
                },
              ),
            );
          },
        ),
      ],
    );
  }

  Widget _buildFormView(BuildContext context) {
    final province = _findProvinceOrFirst(_provinceCode);
    final district = _findDistrictOrFirst(province, _districtCode);
    final isEditing = widget.editingAddress != null;

    return SingleChildScrollView(
      child: Form(
        key: _formKey,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              children: [
                if (!widget.startInFormMode && !isEditing)
                  IconButton(
                    icon: const Icon(Icons.arrow_back_rounded),
                    onPressed: () => setState(() => _isFormMode = false),
                  ),
                Expanded(
                  child: Text(
                    isEditing ? 'Cập nhật địa chỉ' : 'Thêm địa chỉ mới',
                    style: AnalogTheme.editorialStyle(fontSize: 20),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),
            if (_errorMessage != null) ...[
              Container(
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(
                  color: AnalogColors.brickBg,
                  borderRadius: BorderRadius.circular(AnalogRadii.control),
                ),
                child: Text(
                  _errorMessage!,
                  style: Theme.of(
                    context,
                  ).textTheme.bodySmall?.copyWith(color: AnalogColors.brick),
                ),
              ),
              const SizedBox(height: 12),
            ],
            TextFormField(
              key: const Key('address_recipient_name_field'),
              controller: _nameController,
              enabled: !_submitting,
              textCapitalization: TextCapitalization.words,
              decoration: const InputDecoration(
                labelText: 'Tên người nhận',
                hintText: 'Nguyễn Minh Quân',
              ),
              validator: (v) =>
                  AuthValidators.validateFullName(v, label: 'Tên người nhận'),
            ),
            const SizedBox(height: 12),
            TextFormField(
              key: const Key('address_recipient_phone_field'),
              controller: _phoneController,
              enabled: !_submitting,
              keyboardType: TextInputType.phone,
              decoration: const InputDecoration(
                labelText: 'Số điện thoại nhận phim',
                hintText: '0912345678',
              ),
              validator: AuthValidators.validateVnPhone,
            ),
            const SizedBox(height: 12),
            DropdownButtonFormField<String>(
              key: ValueKey('province_$_provinceCode'),
              initialValue: _provinceCode,
              decoration: const InputDecoration(labelText: 'Tỉnh / Thành phố'),
              items: [
                for (final p in vnProvinces)
                  DropdownMenuItem(value: p.code, child: Text(p.name)),
              ],
              onChanged: _submitting ? null : _onProvinceChanged,
            ),
            const SizedBox(height: 12),
            Row(
              children: [
                Expanded(
                  child: DropdownButtonFormField<String>(
                    key: ValueKey('district_$_provinceCode-$_districtCode'),
                    initialValue: _districtCode,
                    isExpanded: true,
                    decoration: const InputDecoration(labelText: 'Quận / Huyện'),
                    items: [
                      for (final d in province.districts)
                        DropdownMenuItem(
                          value: d.code,
                          child: Text(d.name, overflow: TextOverflow.ellipsis),
                        ),
                    ],
                    onChanged: _submitting ? null : _onDistrictChanged,
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: DropdownButtonFormField<String>(
                    key: ValueKey('ward_$_districtCode-$_wardCode'),
                    initialValue: _wardCode,
                    isExpanded: true,
                    decoration: const InputDecoration(labelText: 'Phường / Xã'),
                    items: [
                      for (final w in district.wards)
                        DropdownMenuItem(
                          value: w.code,
                          child: Text(w.name, overflow: TextOverflow.ellipsis),
                        ),
                    ],
                    onChanged: _submitting
                        ? null
                        : (val) {
                            if (val != null) setState(() => _wardCode = val);
                          },
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),
            TextFormField(
              key: const Key('address_full_detail_field'),
              controller: _addressController,
              enabled: !_submitting,
              maxLines: 2,
              decoration: const InputDecoration(
                labelText: 'Số nhà, tên đường chi tiết',
                hintText: 'Số 42 Nguyễn Huệ, tầng 3, chung cư cũ',
              ),
              validator: AuthValidators.validateAddressDetail,
            ),
            const SizedBox(height: 8),
            SwitchListTile.adaptive(
              contentPadding: EdgeInsets.zero,
              activeThumbColor: AnalogColors.terracottaCta,
              title: const Text('Đặt làm địa chỉ mặc định'),
              value: _isDefault,
              onChanged: _submitting
                  ? null
                  : (val) => setState(() => _isDefault = val),
            ),
            const SizedBox(height: 14),
            AnalogButton(
              key: const Key('address_save_button'),
              label: isEditing ? 'Lưu thay đổi' : 'Lưu địa chỉ',
              fullWidth: true,
              size: AnalogButtonSize.lg,
              isLoading: _submitting,
              onPressed: _submitting ? null : _submitForm,
            ),
          ],
        ),
      ),
    );
  }
}
