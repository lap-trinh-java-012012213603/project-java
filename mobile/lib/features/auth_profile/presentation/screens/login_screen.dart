import 'package:analoghub_mobile/core/network/api_envelope.dart';
import 'package:analoghub_mobile/core/router/app_routes.dart';
import 'package:analoghub_mobile/core/storage/auth_session.dart';
import 'package:analoghub_mobile/core/theme/analog_colors.dart';
import 'package:analoghub_mobile/core/theme/analog_theme.dart';
import 'package:analoghub_mobile/core/widgets/widgets.dart';
import 'package:analoghub_mobile/features/auth_profile/data/auth_profile_repository.dart';
import 'package:analoghub_mobile/features/auth_profile/presentation/validators.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

class LoginScreen extends ConsumerStatefulWidget {
  const LoginScreen({super.key, this.redirectFrom});

  final String? redirectFrom;

  @override
  ConsumerState<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends ConsumerState<LoginScreen> {
  final _formKey = GlobalKey<FormState>();
  final _emailController = TextEditingController();
  final _passwordController = TextEditingController();

  bool _obscurePassword = true;
  bool _isSubmitting = false;
  bool _isGoogleLoading = false;
  String? _errorMessage;

  @override
  void dispose() {
    _emailController.dispose();
    _passwordController.dispose();
    super.dispose();
  }

  String _resolvePostLoginDestination(SessionUser user) {
    final from = widget.redirectFrom;
    if (from != null && from.startsWith('/') && from != AppRoutes.login) {
      if (from.startsWith(AppRoutes.shipperPrefix) && !user.isDeliveryPartner) {
        return AppRoutes.profile;
      }
      return from;
    }
    return AppRoutes.explore;
  }

  Future<void> _submitEmailLogin() async {
    if (!(_formKey.currentState?.validate() ?? false)) {
      return;
    }

    setState(() {
      _isSubmitting = true;
      _errorMessage = null;
    });

    try {
      final repo = ref.read(authProfileRepositoryProvider);
      final payload = await repo.login(
        email: _emailController.text,
        password: _passwordController.text,
      );
      final sessionUser = payload.user.toSessionUser();
      await ref
          .read(authSessionProvider.notifier)
          .setAuthenticated(
            accessToken: payload.accessToken,
            refreshToken: payload.refreshToken,
            user: sessionUser,
          );
      if (mounted) {
        context.go(_resolvePostLoginDestination(sessionUser));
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

  Future<void> _submitGoogleLogin() async {
    setState(() {
      _isGoogleLoading = true;
      _errorMessage = null;
    });

    try {
      final repo = ref.read(authProfileRepositoryProvider);
      final payload = await repo.loginWithGoogle();
      if (payload == null) {
        return;
      }
      final sessionUser = payload.user.toSessionUser();
      await ref
          .read(authSessionProvider.notifier)
          .setAuthenticated(
            accessToken: payload.accessToken,
            refreshToken: payload.refreshToken,
            user: sessionUser,
          );
      if (mounted) {
        context.go(_resolvePostLoginDestination(sessionUser));
      }
    } catch (error) {
      if (mounted) {
        setState(() => _errorMessage = parseApiError(error));
      }
    } finally {
      if (mounted) {
        setState(() => _isGoogleLoading = false);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final busy = _isSubmitting || _isGoogleLoading;

    return Scaffold(
      appBar: AppBar(
        title: const AnalogLogo(iconSize: 22, fontSize: 19),
        leading: IconButton(
          tooltip: 'Quay lại',
          icon: const Icon(Icons.arrow_back_rounded),
          onPressed: () {
            if (context.canPop()) {
              context.pop();
            } else {
              context.go(AppRoutes.explore);
            }
          },
        ),
      ),
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(24, 24, 24, 32),
          child: Form(
            key: _formKey,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  'Chào mừng trở lại',
                  style: AnalogTheme.editorialStyle(
                    fontSize: 28,
                    fontWeight: FontWeight.w500,
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  'Đăng nhập để đặt tráng phim, theo dõi đơn hàng và mở kho ảnh số của bạn.',
                  style: Theme.of(context).textTheme.bodyMedium,
                ),
                const SizedBox(height: 24),
                if (_errorMessage != null) ...[
                  _AuthErrorBanner(message: _errorMessage!),
                  const SizedBox(height: 16),
                ],
                Text(
                  'Email',
                  style: Theme.of(context).textTheme.labelMedium?.copyWith(
                    color: AnalogColors.ink,
                  ),
                ),
                const SizedBox(height: 6),
                TextFormField(
                  key: const Key('login_email_field'),
                  controller: _emailController,
                  enabled: !busy,
                  keyboardType: TextInputType.emailAddress,
                  textInputAction: TextInputAction.next,
                  autofillHints: const [AutofillHints.email],
                  decoration: const InputDecoration(
                    hintText: 'ban@analoghub.vn',
                    prefixIcon: Icon(Icons.mail_outline_rounded, size: 20),
                  ),
                  validator: AuthValidators.validateEmail,
                ),
                const SizedBox(height: 16),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(
                      'Mật khẩu',
                      style: Theme.of(context).textTheme.labelMedium?.copyWith(
                        color: AnalogColors.ink,
                      ),
                    ),
                    TextButton(
                      onPressed: busy
                          ? null
                          : () => context.push(AppRoutes.forgotPassword),
                      style: TextButton.styleFrom(
                        padding: const EdgeInsets.symmetric(horizontal: 4),
                        minimumSize: Size.zero,
                        tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                      ),
                      child: const Text('Quên mật khẩu?'),
                    ),
                  ],
                ),
                const SizedBox(height: 6),
                TextFormField(
                  key: const Key('login_password_field'),
                  controller: _passwordController,
                  enabled: !busy,
                  obscureText: _obscurePassword,
                  textInputAction: TextInputAction.done,
                  autofillHints: const [AutofillHints.password],
                  onFieldSubmitted: (_) => _submitEmailLogin(),
                  decoration: InputDecoration(
                    hintText: 'Nhập mật khẩu của bạn',
                    prefixIcon: const Icon(Icons.lock_outline_rounded, size: 20),
                    suffixIcon: IconButton(
                      key: const Key('login_toggle_password'),
                      tooltip: _obscurePassword
                          ? 'Hiện mật khẩu'
                          : 'Ẩn mật khẩu',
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
                  validator: AuthValidators.validateLoginPassword,
                ),
                const SizedBox(height: 22),
                AnalogButton(
                  key: const Key('login_submit_button'),
                  label: 'Đăng nhập',
                  fullWidth: true,
                  size: AnalogButtonSize.lg,
                  isLoading: _isSubmitting,
                  onPressed: busy ? null : _submitEmailLogin,
                ),
                const SizedBox(height: 18),
                Row(
                  children: [
                    const Expanded(child: Divider()),
                    Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 12),
                      child: Text(
                        'hoặc',
                        style: Theme.of(context).textTheme.bodySmall,
                      ),
                    ),
                    const Expanded(child: Divider()),
                  ],
                ),
                const SizedBox(height: 18),
                AnalogButton(
                  key: const Key('login_google_button'),
                  label: 'Tiếp tục với Google',
                  variant: AnalogButtonVariant.outline,
                  fullWidth: true,
                  size: AnalogButtonSize.lg,
                  leadingIcon: Icons.g_mobiledata_rounded,
                  isLoading: _isGoogleLoading,
                  onPressed: busy ? null : _submitGoogleLogin,
                ),
                const SizedBox(height: 26),
                Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Text(
                      'Chưa có tài khoản AnalogHub? ',
                      style: Theme.of(context).textTheme.bodyMedium,
                    ),
                    TextButton(
                      key: const Key('login_go_register'),
                      onPressed: busy
                          ? null
                          : () => context.push(AppRoutes.register),
                      style: TextButton.styleFrom(
                        padding: EdgeInsets.zero,
                        minimumSize: Size.zero,
                        tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                      ),
                      child: const Text('Đăng ký ngay'),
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

class _AuthErrorBanner extends StatelessWidget {
  const _AuthErrorBanner({required this.message});

  final String message;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      decoration: BoxDecoration(
        color: AnalogColors.brickBg,
        borderRadius: BorderRadius.circular(AnalogRadii.control),
        border: Border.all(color: AnalogColors.brick.withValues(alpha: 0.25)),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Icon(
            Icons.error_outline_rounded,
            size: 18,
            color: AnalogColors.brick,
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              message,
              style: Theme.of(
                context,
              ).textTheme.bodyMedium?.copyWith(color: AnalogColors.brick),
            ),
          ),
        ],
      ),
    );
  }
}
