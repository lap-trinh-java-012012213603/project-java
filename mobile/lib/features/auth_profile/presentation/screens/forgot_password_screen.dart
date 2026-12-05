import 'package:analoghub_mobile/core/network/api_envelope.dart';
import 'package:analoghub_mobile/core/router/app_routes.dart';
import 'package:analoghub_mobile/core/theme/analog_colors.dart';
import 'package:analoghub_mobile/core/theme/analog_theme.dart';
import 'package:analoghub_mobile/core/widgets/widgets.dart';
import 'package:analoghub_mobile/features/auth_profile/data/auth_profile_repository.dart';
import 'package:analoghub_mobile/features/auth_profile/presentation/validators.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

/// Luồng Quên & Đặt lại mật khẩu 2 bước khớp `BE-05`:
/// - Bước 1: `POST /api/v1/auth/forgot-password`
/// - Bước 2: `POST /api/v1/auth/reset-password`
class ForgotPasswordScreen extends ConsumerStatefulWidget {
  const ForgotPasswordScreen({super.key});

  @override
  ConsumerState<ForgotPasswordScreen> createState() =>
      _ForgotPasswordScreenState();
}

class _ForgotPasswordScreenState extends ConsumerState<ForgotPasswordScreen> {
  final _requestFormKey = GlobalKey<FormState>();
  final _resetFormKey = GlobalKey<FormState>();

  final _emailController = TextEditingController();
  final _tokenController = TextEditingController();
  final _newPasswordController = TextEditingController();
  final _confirmPasswordController = TextEditingController();

  bool _isResetStep = false;
  bool _obscureNew = true;
  bool _obscureConfirm = true;
  bool _isSubmitting = false;
  String? _infoMessage;
  String? _errorMessage;

  @override
  void dispose() {
    _emailController.dispose();
    _tokenController.dispose();
    _newPasswordController.dispose();
    _confirmPasswordController.dispose();
    super.dispose();
  }

  Future<void> _sendResetRequest() async {
    if (!(_requestFormKey.currentState?.validate() ?? false)) return;

    setState(() {
      _isSubmitting = true;
      _errorMessage = null;
      _infoMessage = null;
    });

    try {
      await ref
          .read(authProfileRepositoryProvider)
          .forgotPassword(email: _emailController.text);
      if (mounted) {
        setState(() {
          _isResetStep = true;
          _infoMessage =
              'Nếu địa chỉ email tồn tại trên hệ thống, chúng tôi đã gửi mã đặt lại mật khẩu có hiệu lực trong 15 phút.';
        });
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

  Future<void> _submitResetPassword() async {
    if (!(_resetFormKey.currentState?.validate() ?? false)) return;

    setState(() {
      _isSubmitting = true;
      _errorMessage = null;
    });

    try {
      await ref
          .read(authProfileRepositoryProvider)
          .resetPassword(
            token: _tokenController.text,
            newPassword: _newPasswordController.text,
            confirmNewPassword: _confirmPasswordController.text,
          );
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text(
              'Đặt lại mật khẩu thành công. Vui lòng đăng nhập bằng mật khẩu mới.',
            ),
          ),
        );
        context.go(AppRoutes.login);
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

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Quên mật khẩu')),
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(24, 24, 24, 32),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                _isResetStep ? 'Đặt mật khẩu mới' : 'Khôi phục quyền truy cập',
                style: AnalogTheme.editorialStyle(
                  fontSize: 26,
                  fontWeight: FontWeight.w500,
                ),
              ),
              const SizedBox(height: 6),
              Text(
                _isResetStep
                    ? 'Nhập mã xác nhận đã gửi về email cùng mật khẩu mới của bạn.'
                    : 'Nhập email đã đăng ký tài khoản AnalogHub để nhận mã đặt lại mật khẩu.',
                style: Theme.of(context).textTheme.bodyMedium,
              ),
              const SizedBox(height: 20),
              if (_infoMessage != null) ...[
                Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: AnalogColors.sageBg,
                    borderRadius: BorderRadius.circular(AnalogRadii.control),
                    border: Border.all(
                      color: AnalogColors.sage.withValues(alpha: 0.25),
                    ),
                  ),
                  child: Text(
                    _infoMessage!,
                    style: Theme.of(
                      context,
                    ).textTheme.bodyMedium?.copyWith(color: AnalogColors.sage),
                  ),
                ),
                const SizedBox(height: 16),
              ],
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
              if (!_isResetStep)
                Form(
                  key: _requestFormKey,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      TextFormField(
                        key: const Key('forgot_email_field'),
                        controller: _emailController,
                        enabled: !_isSubmitting,
                        keyboardType: TextInputType.emailAddress,
                        decoration: const InputDecoration(
                          labelText: 'Email tài khoản',
                          hintText: 'ban@analoghub.vn',
                          prefixIcon: Icon(Icons.mail_outline_rounded, size: 20),
                        ),
                        validator: AuthValidators.validateEmail,
                      ),
                      const SizedBox(height: 20),
                      AnalogButton(
                        key: const Key('forgot_send_button'),
                        label: 'Gửi mã đặt lại mật khẩu',
                        fullWidth: true,
                        size: AnalogButtonSize.lg,
                        isLoading: _isSubmitting,
                        onPressed: _isSubmitting ? null : _sendResetRequest,
                      ),
                      const SizedBox(height: 12),
                      TextButton(
                        onPressed: _isSubmitting
                            ? null
                            : () => setState(() => _isResetStep = true),
                        child: const Text('Tôi đã có mã xác nhận'),
                      ),
                    ],
                  ),
                )
              else
                Form(
                  key: _resetFormKey,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      TextFormField(
                        key: const Key('reset_token_field'),
                        controller: _tokenController,
                        enabled: !_isSubmitting,
                        decoration: const InputDecoration(
                          labelText: 'Mã xác nhận từ email',
                          hintText: 'Dán mã đặt lại mật khẩu',
                          prefixIcon: Icon(Icons.key_outlined, size: 20),
                        ),
                        validator: (val) =>
                            (val == null || val.trim().isEmpty)
                            ? 'Vui lòng nhập mã xác nhận.'
                            : null,
                      ),
                      const SizedBox(height: 14),
                      TextFormField(
                        key: const Key('reset_new_password_field'),
                        controller: _newPasswordController,
                        enabled: !_isSubmitting,
                        obscureText: _obscureNew,
                        decoration: InputDecoration(
                          labelText: 'Mật khẩu mới',
                          prefixIcon: const Icon(
                            Icons.lock_outline_rounded,
                            size: 20,
                          ),
                          suffixIcon: IconButton(
                            icon: Icon(
                              _obscureNew
                                  ? Icons.visibility_outlined
                                  : Icons.visibility_off_outlined,
                              size: 20,
                            ),
                            onPressed: () =>
                                setState(() => _obscureNew = !_obscureNew),
                          ),
                        ),
                        validator: AuthValidators.validateStrongPassword,
                      ),
                      const SizedBox(height: 14),
                      TextFormField(
                        key: const Key('reset_confirm_password_field'),
                        controller: _confirmPasswordController,
                        enabled: !_isSubmitting,
                        obscureText: _obscureConfirm,
                        decoration: InputDecoration(
                          labelText: 'Xác nhận mật khẩu mới',
                          prefixIcon: const Icon(
                            Icons.lock_outline_rounded,
                            size: 20,
                          ),
                          suffixIcon: IconButton(
                            icon: Icon(
                              _obscureConfirm
                                  ? Icons.visibility_outlined
                                  : Icons.visibility_off_outlined,
                              size: 20,
                            ),
                            onPressed: () => setState(
                              () => _obscureConfirm = !_obscureConfirm,
                            ),
                          ),
                        ),
                        validator: (val) =>
                            AuthValidators.validateConfirmPassword(
                              val,
                              _newPasswordController.text,
                            ),
                      ),
                      const SizedBox(height: 20),
                      AnalogButton(
                        key: const Key('reset_submit_button'),
                        label: 'Xác nhận đổi mật khẩu',
                        fullWidth: true,
                        size: AnalogButtonSize.lg,
                        isLoading: _isSubmitting,
                        onPressed: _isSubmitting ? null : _submitResetPassword,
                      ),
                      const SizedBox(height: 12),
                      TextButton(
                        onPressed: _isSubmitting
                            ? null
                            : () => setState(() => _isResetStep = false),
                        child: const Text('Gửi lại mã về email'),
                      ),
                    ],
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}
