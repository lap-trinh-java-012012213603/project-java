import 'package:analoghub_mobile/core/network/api_envelope.dart';
import 'package:analoghub_mobile/core/router/app_routes.dart';
import 'package:analoghub_mobile/core/storage/auth_session.dart';
import 'package:analoghub_mobile/core/theme/analog_colors.dart';
import 'package:analoghub_mobile/core/theme/analog_theme.dart';
import 'package:analoghub_mobile/core/widgets/widgets.dart';
import 'package:analoghub_mobile/features/auth_profile/data/auth_profile_repository.dart';
import 'package:analoghub_mobile/features/auth_profile/models/auth_profile_models.dart';
import 'package:analoghub_mobile/features/auth_profile/presentation/validators.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

const List<(String, String)> kFilmFormatOptions = [
  ('FMT_135', 'Phim 35mm'),
  ('FMT_120', 'Khổ trung 120'),
  ('HALF_FRAME', 'Nửa khung 35mm'),
];

const List<(String, String)> kFilmProcessOptions = [
  ('C41', 'Màu C-41'),
  ('ECN2', 'Điện ảnh ECN-2'),
  ('BW', 'Đen trắng thủ công'),
];

const List<(String, String)> kColorToneOptions = [
  ('WARM_PASTEL', 'Ấm áp kiểu Portra'),
  ('VINTAGE_GREEN', 'Hoài cổ ngả xanh'),
  ('CINEMATIC_TUNGSTEN', 'Điện ảnh Cinestill'),
  ('FINE_GRAIN_BW', 'Đen trắng hạt mịn'),
];

class RegisterScreen extends ConsumerStatefulWidget {
  const RegisterScreen({super.key});

  @override
  ConsumerState<RegisterScreen> createState() => _RegisterScreenState();
}

class _RegisterScreenState extends ConsumerState<RegisterScreen> {
  final _formKey = GlobalKey<FormState>();
  final _fullNameController = TextEditingController();
  final _emailController = TextEditingController();
  final _phoneController = TextEditingController();
  final _passwordController = TextEditingController();
  final _confirmPasswordController = TextEditingController();

  final Set<String> _selectedFormats = {'FMT_135'};
  final Set<String> _selectedProcesses = {'C41'};
  final Set<String> _selectedTones = {};

  bool _obscurePassword = true;
  bool _obscureConfirm = true;
  bool _acceptedTerms = false;
  bool _showTermsError = false;
  bool _isSubmitting = false;
  String? _errorMessage;

  @override
  void dispose() {
    _fullNameController.dispose();
    _emailController.dispose();
    _phoneController.dispose();
    _passwordController.dispose();
    _confirmPasswordController.dispose();
    super.dispose();
  }

  Future<void> _submitRegister() async {
    final formValid = _formKey.currentState?.validate() ?? false;
    setState(() {
      _showTermsError = !_acceptedTerms;
      _errorMessage = null;
    });

    if (!formValid || !_acceptedTerms) {
      return;
    }

    setState(() => _isSubmitting = true);

    try {
      final repo = ref.read(authProfileRepositoryProvider);
      final payload = await repo.register(
        email: _emailController.text,
        phoneNumber: _phoneController.text,
        password: _passwordController.text,
        fullName: _fullNameController.text,
        stylePreferences: StylePreferences(
          favoriteFormats: _selectedFormats.toList(),
          favoriteProcesses: _selectedProcesses.toList(),
          preferredColorTones: _selectedTones.toList(),
        ),
      );
      await ref
          .read(authSessionProvider.notifier)
          .setAuthenticated(
            accessToken: payload.accessToken,
            refreshToken: payload.refreshToken,
            user: payload.user.toSessionUser(),
          );
      if (mounted) {
        context.go(AppRoutes.explore);
      }
    } catch (error) {
      if (mounted) {
        setState(() => _errorMessage = parseApiError(error));
      }
    } finally {
      if (mounted) {
        setState(() => _isSubmitting = false);
      }
    }
  }

  void _toggleSelection(Set<String> target, String value) {
    setState(() {
      if (target.contains(value)) {
        target.remove(value);
      } else {
        target.add(value);
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const AnalogLogo(iconSize: 22, fontSize: 19),
      ),
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(24, 20, 24, 36),
          child: Form(
            key: _formKey,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  'Tạo tài khoản mới',
                  style: AnalogTheme.editorialStyle(
                    fontSize: 28,
                    fontWeight: FontWeight.w500,
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  'Tham gia cộng đồng nhiếp ảnh phim, đặt lịch tráng scan và lưu giữ từng khung hình.',
                  style: Theme.of(context).textTheme.bodyMedium,
                ),
                const SizedBox(height: 20),
                if (_errorMessage != null) ...[
                  Container(
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(
                      color: AnalogColors.brickBg,
                      borderRadius: BorderRadius.circular(AnalogRadii.control),
                      border: Border.all(
                        color: AnalogColors.brick.withValues(alpha: 0.25),
                      ),
                    ),
                    child: Text(
                      _errorMessage!,
                      style: Theme.of(
                        context,
                      ).textTheme.bodyMedium?.copyWith(color: AnalogColors.brick),
                    ),
                  ),
                  const SizedBox(height: 16),
                ],
                _FieldLabel('Họ và tên'),
                TextFormField(
                  key: const Key('register_fullname_field'),
                  controller: _fullNameController,
                  enabled: !_isSubmitting,
                  textInputAction: TextInputAction.next,
                  textCapitalization: TextCapitalization.words,
                  decoration: const InputDecoration(
                    hintText: 'Nguyễn Minh Quân',
                    prefixIcon: Icon(Icons.person_outline_rounded, size: 20),
                  ),
                  validator: AuthValidators.validateFullName,
                ),
                const SizedBox(height: 14),
                _FieldLabel('Email'),
                TextFormField(
                  key: const Key('register_email_field'),
                  controller: _emailController,
                  enabled: !_isSubmitting,
                  keyboardType: TextInputType.emailAddress,
                  textInputAction: TextInputAction.next,
                  decoration: const InputDecoration(
                    hintText: 'quan@analoghub.vn',
                    prefixIcon: Icon(Icons.mail_outline_rounded, size: 20),
                  ),
                  validator: AuthValidators.validateEmail,
                ),
                const SizedBox(height: 14),
                _FieldLabel('Số điện thoại (Việt Nam)'),
                TextFormField(
                  key: const Key('register_phone_field'),
                  controller: _phoneController,
                  enabled: !_isSubmitting,
                  keyboardType: TextInputType.phone,
                  textInputAction: TextInputAction.next,
                  decoration: const InputDecoration(
                    hintText: '0912345678',
                    prefixIcon: Icon(Icons.phone_outlined, size: 20),
                  ),
                  validator: AuthValidators.validateVnPhone,
                ),
                const SizedBox(height: 14),
                _FieldLabel('Mật khẩu'),
                TextFormField(
                  key: const Key('register_password_field'),
                  controller: _passwordController,
                  enabled: !_isSubmitting,
                  obscureText: _obscurePassword,
                  textInputAction: TextInputAction.next,
                  decoration: InputDecoration(
                    hintText: 'Ít nhất 8 ký tự (Hoa, thường, số, ký tự đặc biệt)',
                    prefixIcon: const Icon(Icons.lock_outline_rounded, size: 20),
                    suffixIcon: IconButton(
                      icon: Icon(
                        _obscurePassword
                            ? Icons.visibility_outlined
                            : Icons.visibility_off_outlined,
                        size: 20,
                      ),
                      onPressed: () =>
                          setState(() => _obscurePassword = !_obscurePassword),
                    ),
                  ),
                  validator: AuthValidators.validateStrongPassword,
                ),
                const SizedBox(height: 14),
                _FieldLabel('Xác nhận mật khẩu'),
                TextFormField(
                  key: const Key('register_confirm_password_field'),
                  controller: _confirmPasswordController,
                  enabled: !_isSubmitting,
                  obscureText: _obscureConfirm,
                  textInputAction: TextInputAction.done,
                  decoration: InputDecoration(
                    hintText: 'Nhập lại mật khẩu',
                    prefixIcon: const Icon(Icons.lock_outline_rounded, size: 20),
                    suffixIcon: IconButton(
                      icon: Icon(
                        _obscureConfirm
                            ? Icons.visibility_outlined
                            : Icons.visibility_off_outlined,
                        size: 20,
                      ),
                      onPressed: () =>
                          setState(() => _obscureConfirm = !_obscureConfirm),
                    ),
                  ),
                  validator: (val) => AuthValidators.validateConfirmPassword(
                    val,
                    _passwordController.text,
                  ),
                ),
                const SizedBox(height: 22),
                Container(
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(
                    color: AnalogColors.surface,
                    borderRadius: BorderRadius.circular(AnalogRadii.card),
                    border: Border.all(color: AnalogColors.border),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Gu chụp phim của bạn (tùy chọn)',
                        style: Theme.of(context).textTheme.titleSmall,
                      ),
                      const SizedBox(height: 4),
                      Text(
                        'Giúp AnalogHub gợi ý phòng Lab và dòng phim hợp gu hơn.',
                        style: Theme.of(context).textTheme.bodySmall,
                      ),
                      const SizedBox(height: 12),
                      _ChipGroup(
                        title: 'Khổ phim yêu thích',
                        options: kFilmFormatOptions,
                        selected: _selectedFormats,
                        onToggle: (v) => _toggleSelection(_selectedFormats, v),
                      ),
                      const SizedBox(height: 10),
                      _ChipGroup(
                        title: 'Quy trình tráng',
                        options: kFilmProcessOptions,
                        selected: _selectedProcesses,
                        onToggle: (v) =>
                            _toggleSelection(_selectedProcesses, v),
                      ),
                      const SizedBox(height: 10),
                      _ChipGroup(
                        title: 'Tông màu ưa thích',
                        options: kColorToneOptions,
                        selected: _selectedTones,
                        onToggle: (v) => _toggleSelection(_selectedTones, v),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 16),
                InkWell(
                  borderRadius: BorderRadius.circular(AnalogRadii.control),
                  onTap: _isSubmitting
                      ? null
                      : () => setState(() {
                          _acceptedTerms = !_acceptedTerms;
                          if (_acceptedTerms) _showTermsError = false;
                        }),
                  child: Padding(
                    padding: const EdgeInsets.symmetric(vertical: 4),
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Checkbox(
                          key: const Key('register_terms_checkbox'),
                          value: _acceptedTerms,
                          activeColor: AnalogColors.terracottaCta,
                          onChanged: _isSubmitting
                              ? null
                              : (val) => setState(() {
                                  _acceptedTerms = val ?? false;
                                  if (_acceptedTerms) _showTermsError = false;
                                }),
                        ),
                        Expanded(
                          child: Padding(
                            padding: const EdgeInsets.only(top: 10),
                            child: Text(
                              'Tôi đồng ý với Điều khoản dịch vụ, Chính sách bảo mật và cam kết bảo vệ giao dịch 72h của AnalogHub.',
                              style: Theme.of(context).textTheme.bodySmall
                                  ?.copyWith(color: AnalogColors.inkSecondary),
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
                if (_showTermsError)
                  Padding(
                    padding: const EdgeInsets.only(left: 12, top: 2),
                    child: Text(
                      'Bạn cần đồng ý với điều khoản sử dụng để tiếp tục.',
                      style: Theme.of(
                        context,
                      ).textTheme.bodySmall?.copyWith(color: AnalogColors.brick),
                    ),
                  ),
                const SizedBox(height: 18),
                AnalogButton(
                  key: const Key('register_submit_button'),
                  label: 'Tạo tài khoản',
                  fullWidth: true,
                  size: AnalogButtonSize.lg,
                  isLoading: _isSubmitting,
                  onPressed: _isSubmitting ? null : _submitRegister,
                ),
                const SizedBox(height: 18),
                Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Text(
                      'Đã có tài khoản? ',
                      style: Theme.of(context).textTheme.bodyMedium,
                    ),
                    TextButton(
                      onPressed: _isSubmitting
                          ? null
                          : () => context.go(AppRoutes.login),
                      style: TextButton.styleFrom(
                        padding: EdgeInsets.zero,
                        minimumSize: Size.zero,
                        tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                      ),
                      child: const Text('Đăng nhập'),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _FieldLabel extends StatelessWidget {
  const _FieldLabel(this.text);

  final String text;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 6),
      child: Text(
        text,
        style: Theme.of(
          context,
        ).textTheme.labelMedium?.copyWith(color: AnalogColors.ink),
      ),
    );
  }
}

class _ChipGroup extends StatelessWidget {
  const _ChipGroup({
    required this.title,
    required this.options,
    required this.selected,
    required this.onToggle,
  });

  final String title;
  final List<(String, String)> options;
  final Set<String> selected;
  final ValueChanged<String> onToggle;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          title,
          style: Theme.of(
            context,
          ).textTheme.labelSmall?.copyWith(color: AnalogColors.inkSecondary),
        ),
        const SizedBox(height: 6),
        Wrap(
          spacing: 8,
          runSpacing: 6,
          children: [
            for (final (code, label) in options)
              FilterChip(
                label: Text(label),
                selected: selected.contains(code),
                showCheckmark: false,
                selectedColor: AnalogColors.terracottaSubtle,
                side: BorderSide(
                  color: selected.contains(code)
                      ? AnalogColors.terracottaAccent
                      : AnalogColors.border,
                ),
                labelStyle: Theme.of(context).textTheme.labelSmall?.copyWith(
                  color: selected.contains(code)
                      ? AnalogColors.terracottaCta
                      : AnalogColors.inkSecondary,
                  fontWeight: selected.contains(code)
                      ? FontWeight.w600
                      : FontWeight.w500,
                ),
                onSelected: (_) => onToggle(code),
              ),
          ],
        ),
      ],
    );
  }
}
