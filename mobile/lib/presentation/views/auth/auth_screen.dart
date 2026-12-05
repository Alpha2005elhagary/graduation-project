import 'dart:math';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../../core/routing/app_router.dart';
import '../../../domain/entities/entities.dart';
import '../../../presentation/viewmodels/app_state_view_model.dart';

class AuthScreen extends StatefulWidget {
  const AuthScreen({super.key});

  @override
  State<AuthScreen> createState() => _AuthScreenState();
}

/// 0 = login, 1 = signup, 2 = forgot (request OTP), 3 = forgot (reset)
class _AuthScreenState extends State<AuthScreen> {
  final _first = TextEditingController();
  final _last = TextEditingController();
  final _email = TextEditingController();
  final _password = TextEditingController();
  final _confirm = TextEditingController();
  final _otp = TextEditingController();
  final _newPass = TextEditingController();
  final _confirmNew = TextEditingController();
  int _mode = 0;
  bool _obscure = true;
  bool _obscureNew = true;
  String? _error;
  String? _success;
  String? _previewOtp;

  @override
  void initState() {
    super.initState();
    final vm = context.read<AppStateViewModel>();
    _first.text = vm.userFirstName;
    _last.text = vm.userLastName;
    _email.text = vm.userEmail;
  }

  @override
  void dispose() {
    _first.dispose();
    _last.dispose();
    _email.dispose();
    _password.dispose();
    _confirm.dispose();
    _otp.dispose();
    _newPass.dispose();
    _confirmNew.dispose();
    super.dispose();
  }

  void _submit(AppStateViewModel vm, bool isAr) {
    final email = _email.text.trim();
    final pass = _password.text;

    if (_mode == 2) {
      if (!email.contains('@')) {
        setState(() => _error = isAr ? 'أدخل بريداً إلكترونياً صحيحاً' : 'Enter a valid email');
        return;
      }
      final code = (Random().nextInt(900000) + 100000).toString();
      setState(() {
        _error = null;
        _previewOtp = code;
        _mode = 3;
        _success = isAr ? 'تم إرسال رمز التحقق إلى بريدك' : 'A verification code was sent to your email';
      });
      return;
    }

    if (_mode == 3) {
      if (_otp.text.trim() != _previewOtp) {
        setState(() => _error = isAr ? 'رمز التحقق غير صحيح' : 'Invalid verification code');
        return;
      }
      if (_newPass.text.length < 6) {
        setState(() => _error = isAr ? 'كلمة المرور يجب أن تكون 6 أحرف على الأقل' : 'Password must be at least 6 characters');
        return;
      }
      if (_newPass.text != _confirmNew.text) {
        setState(() => _error = isAr ? 'كلمتا المرور غير متطابقتين' : 'Passwords do not match');
        return;
      }
      setState(() {
        _error = null;
        _mode = 0;
        _previewOtp = null;
        _password.clear();
        _otp.clear();
        _newPass.clear();
        _confirmNew.clear();
        _success = isAr ? 'تم تحديث كلمة المرور بنجاح' : 'Password updated successfully';
      });
      return;
    }

    if (!email.contains('@')) {
      setState(() => _error = isAr ? 'أدخل بريداً إلكترونياً صحيحاً' : 'Enter a valid email');
      return;
    }
    if (pass.length < 4) {
      setState(() => _error = isAr ? 'كلمة المرور قصيرة جداً' : 'Password is too short');
      return;
    }
    if (_mode == 1 && _first.text.trim().isEmpty) {
      setState(() => _error = isAr ? 'أدخل الاسم الأول' : 'Enter your first name');
      return;
    }
    if (_mode == 1 && pass != _confirm.text) {
      setState(() => _error = isAr ? 'كلمتا المرور غير متطابقتين' : 'Passwords do not match');
      return;
    }
    setState(() => _error = null);
    vm.setUser(_first.text.trim(), _last.text.trim(), email, null);
    context.go(AppRouter.profiling);
  }

  String _title(bool isAr) {
    if (_mode == 1) return isAr ? 'أنشئ حسابك' : 'Create your account';
    if (_mode >= 2) return isAr ? 'استعادة كلمة المرور' : 'Reset your password';
    return isAr ? 'تسجيل الدخول' : 'Sign in';
  }

  @override
  Widget build(BuildContext context) {
    final vm = context.watch<AppStateViewModel>();
    final isAr = vm.lang == Language.ar;
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final isWide = MediaQuery.of(context).size.width >= 640;
    final isForgot = _mode >= 2;
    final border = isDark ? const Color(0xFF2E3D54) : const Color(0xFFE2E8F0);
    final fieldBg = isDark ? const Color(0xFF111A2B) : const Color(0xFFF8FAFC);
    final textPrimary = isDark ? const Color(0xFFF1F5F9) : const Color(0xFF0F172A);
    final textSecondary = isDark ? const Color(0xFF94A3B8) : const Color(0xFF64748B);
    final card = isDark ? const Color(0xFF182235) : Colors.white;

    InputDecoration deco(String label) => InputDecoration(
          labelText: label,
          isDense: true,
          filled: true,
          fillColor: fieldBg,
          contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
          border: OutlineInputBorder(borderRadius: BorderRadius.circular(16), borderSide: BorderSide(color: border)),
          enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(16), borderSide: BorderSide(color: border)),
          focusedBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(16), borderSide: const BorderSide(color: Color(0xFF14B8A6))),
        );

    Widget label(String text) => Padding(
          padding: const EdgeInsets.only(bottom: 8),
          child: Text(text, style: TextStyle(fontSize: 14, fontWeight: FontWeight.w500, color: isDark ? const Color(0xFFE2E8F0) : const Color(0xFF334155))),
        );

    return Directionality(
      textDirection: isAr ? TextDirection.rtl : TextDirection.ltr,
      child: Scaffold(
        backgroundColor: isDark ? const Color(0xFF0F172A) : const Color(0xFFF6F8FB),
        body: SafeArea(
          child: Column(
            children: [
              // Top utility bar
              Padding(
                padding: EdgeInsets.symmetric(horizontal: isWide ? 40 : 24, vertical: isWide ? 32 : 24),
                child: Row(
                  children: [
                    IconButton(
                      onPressed: () {
                        if (isForgot) {
                          setState(() { _mode = 0; _error = null; _success = null; _previewOtp = null; });
                        } else {
                          context.go(AppRouter.welcome);
                        }
                      },
                      icon: Icon(isAr ? Icons.arrow_forward : Icons.arrow_back, color: textSecondary),
                      tooltip: isForgot ? (isAr ? 'العودة لتسجيل الدخول' : 'Back to login') : (isAr ? 'رجوع' : 'Back'),
                    ),
                    const Spacer(),
                    IconButton(
                      onPressed: vm.toggleTheme,
                      icon: Icon(isDark ? Icons.wb_sunny_outlined : Icons.nightlight_outlined, color: textSecondary),
                    ),
                    IconButton(
                      onPressed: vm.toggleLang,
                      icon: const Icon(Icons.public, color: Color(0xFF14B8A6)),
                    ),
                  ],
                ),
              ),
              Expanded(
                child: Center(
                  child: SingleChildScrollView(
                    padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 16),
                    child: ConstrainedBox(
                      constraints: const BoxConstraints(maxWidth: 440),
                      child: Container(
                        padding: EdgeInsets.all(isWide ? 36 : 28),
                        decoration: BoxDecoration(
                          color: card,
                          borderRadius: BorderRadius.circular(16),
                          border: Border.all(color: border),
                          boxShadow: [BoxShadow(color: Colors.black.withValues(alpha: isDark ? 0.3 : 0.06), blurRadius: 40, offset: const Offset(0, 12))],
                        ),
                        child: Column(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Container(
                              width: 56,
                              height: 56,
                              margin: const EdgeInsets.only(bottom: 16),
                              decoration: BoxDecoration(
                                color: Colors.white,
                                borderRadius: BorderRadius.circular(16),
                                border: Border.all(color: isDark ? const Color(0xFF334155) : const Color(0xFFE2E8F0)),
                              ),
                              child: Padding(
                                padding: const EdgeInsets.all(6),
                                child: Image.asset('assets/images/logo.jpeg', fit: BoxFit.contain, errorBuilder: (_, __, ___) => const Icon(Icons.people, color: Color(0xFF14B8A6))),
                              ),
                            ),
                            Text(_title(isAr), style: TextStyle(fontSize: 24, fontWeight: FontWeight.bold, color: textPrimary), textAlign: TextAlign.center),
                            if (isForgot) ...[
                              const SizedBox(height: 8),
                              Text(isAr ? 'سنرسل رمز تحقق لإعادة تعيين كلمة المرور' : 'We will send a verification code to reset your password', textAlign: TextAlign.center, style: TextStyle(fontSize: 13, color: textSecondary, height: 1.5)),
                            ],
                            const SizedBox(height: 24),
                            if (_error != null) _banner(_error!, false, isDark, textSecondary),
                            if (_success != null) _banner(_success!, true, isDark, textSecondary),

                            if (_mode <= 1) ...[
                              // Google button
                              OutlinedButton(
                                onPressed: () {
                                  setState(() => _error = isAr ? 'تسجيل Google غير متاح في هذا الإصدار' : 'Google sign-in is not available in this build');
                                },
                                style: OutlinedButton.styleFrom(
                                  minimumSize: const Size(double.infinity, 48),
                                  side: BorderSide(color: border),
                                  backgroundColor: isDark ? const Color(0xFF131314) : Colors.white,
                                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                                ),
                                child: Row(
                                  mainAxisAlignment: MainAxisAlignment.center,
                                  children: [
                                    const SizedBox(width: 20, height: 20),
                                    const SizedBox(width: 12),
                                    Flexible(child: Text(isAr ? 'المتابعة باستخدام Google' : 'Continue with Google', style: TextStyle(fontSize: 14, fontWeight: FontWeight.w500, color: isDark ? const Color(0xFFE3E3E3) : const Color(0xFF1F1F1F)), overflow: TextOverflow.ellipsis)),
                                  ],
                                ),
                              ),
                              const SizedBox(height: 20),
                              Row(children: [
                                Expanded(child: Divider(color: border)),
                                Padding(padding: const EdgeInsets.symmetric(horizontal: 12), child: Text(isAr ? 'أو' : 'or', style: TextStyle(fontSize: 12, color: textSecondary))),
                                Expanded(child: Divider(color: border)),
                              ]),
                              const SizedBox(height: 20),
                            ],

                            if (_mode == 2) ...[
                              Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  label(isAr ? 'البريد الإلكتروني' : 'Email'),
                                  TextField(controller: _email, keyboardType: TextInputType.emailAddress, textDirection: TextDirection.ltr, decoration: deco(isAr ? 'البريد الإلكتروني' : 'Email')),
                                  const SizedBox(height: 20),
                                  SizedBox(
                                    width: double.infinity,
                                    height: 48,
                                    child: ElevatedButton(
                                      onPressed: () => _submit(vm, isAr),
                                      style: ElevatedButton.styleFrom(backgroundColor: const Color(0xFF14B8A6), shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)), elevation: 0),
                                      child: Text(isAr ? 'إرسال الرمز' : 'Send code', style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w600)),
                                    ),
                                  ),
                                ],
                              ),
                            ] else if (_mode == 3) ...[
                              if (_previewOtp != null)
                                Container(
                                  width: double.infinity,
                                  margin: const EdgeInsets.only(bottom: 16),
                                  padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
                                  decoration: BoxDecoration(
                                    color: isDark ? const Color(0xFF12243D) : const Color(0xFFEFF6FF),
                                    borderRadius: BorderRadius.circular(16),
                                    border: Border.all(color: isDark ? const Color(0xFF1E3A8A) : const Color(0xFFBFDBFE)),
                                  ),
                                  child: Row(
                                    children: [
                                      Expanded(child: Text(isAr ? 'رمز التحقق (للتجربة)' : 'Verification code (demo)', style: TextStyle(fontSize: 12, color: textSecondary))),
                                      Text(_previewOtp!, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w800, letterSpacing: 3, color: Color(0xFF2563EB))),
                                    ],
                                  ),
                                ),
                              Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  label(isAr ? 'رمز التحقق' : 'Verification code'),
                                  TextField(controller: _otp, keyboardType: TextInputType.number, textDirection: TextDirection.ltr, maxLength: 6, decoration: deco(isAr ? 'رمز التحقق' : 'Verification code')),
                                  const SizedBox(height: 12),
                                  label(isAr ? 'كلمة المرور الجديدة' : 'New password'),
                                  TextField(controller: _newPass, obscureText: _obscureNew, decoration: deco(isAr ? 'كلمة المرور الجديدة' : 'New password').copyWith(suffixIcon: IconButton(icon: Icon(_obscureNew ? Icons.visibility_off : Icons.visibility, size: 18, color: textSecondary), onPressed: () => setState(() => _obscureNew = !_obscureNew)))),
                                  const SizedBox(height: 12),
                                  label(isAr ? 'تأكيد كلمة المرور' : 'Confirm password'),
                                  TextField(controller: _confirmNew, obscureText: _obscureNew, decoration: deco(isAr ? 'تأكيد كلمة المرور' : 'Confirm password')),
                                  const SizedBox(height: 20),
                                  SizedBox(
                                    width: double.infinity,
                                    height: 48,
                                    child: ElevatedButton(
                                      onPressed: () => _submit(vm, isAr),
                                      style: ElevatedButton.styleFrom(backgroundColor: isDark ? const Color(0xFF14B8A6) : const Color(0xFF1E293B), shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)), elevation: 0),
                                      child: Text(isAr ? 'تحديث كلمة المرور' : 'Update password', style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w600)),
                                    ),
                                  ),
                                  const SizedBox(height: 12),
                                  Row(
                                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                    children: [
                                      TextButton(onPressed: () => _submit(vm, isAr), child: Text(isAr ? 'إعادة إرسال الرمز' : 'Resend code', style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: Color(0xFF14B8A6)))),
                                      TextButton(onPressed: () { setState(() { _mode = 0; _error = null; _success = null; }); }, child: Text(isAr ? 'العودة لتسجيل الدخول' : 'Back to login', style: TextStyle(fontSize: 12, color: textSecondary))),
                                    ],
                                  ),
                                ],
                              ),
                            ] else ...[
                              if (_mode == 1) ...[
                                Row(
                                  children: [
                                    Expanded(
                                      child: Column(
                                        crossAxisAlignment: CrossAxisAlignment.start,
                                        children: [
                                          label(isAr ? 'الاسم الأول' : 'First name'),
                                          TextField(controller: _first, decoration: deco(isAr ? 'الاسم الأول' : 'First name')),
                                        ],
                                      ),
                                    ),
                                    const SizedBox(width: 12),
                                    Expanded(
                                      child: Column(
                                        crossAxisAlignment: CrossAxisAlignment.start,
                                        children: [
                                          label(isAr ? 'اسم العائلة' : 'Last name'),
                                          TextField(controller: _last, decoration: deco(isAr ? 'اسم العائلة' : 'Last name')),
                                        ],
                                      ),
                                    ),
                                  ],
                                ),
                                const SizedBox(height: 16),
                              ],
                              Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  label(isAr ? 'البريد الإلكتروني' : 'Email'),
                                  TextField(controller: _email, keyboardType: TextInputType.emailAddress, textDirection: TextDirection.ltr, decoration: deco(isAr ? 'البريد الإلكتروني' : 'Email')),
                                ],
                              ),
                              const SizedBox(height: 16),
                              Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  label(isAr ? 'كلمة المرور' : 'Password'),
                                  TextField(
                                    controller: _password,
                                    obscureText: _obscure,
                                    decoration: deco(isAr ? 'كلمة المرور' : 'Password').copyWith(
                                      suffixIcon: IconButton(icon: Icon(_obscure ? Icons.visibility_off : Icons.visibility, size: 18, color: textSecondary), onPressed: () => setState(() => _obscure = !_obscure)),
                                    ),
                                    onSubmitted: (_) => _submit(vm, isAr),
                                  ),
                                  if (_mode == 0)
                                    Padding(
                                      padding: const EdgeInsets.only(top: 10),
                                      child: Align(
                                        alignment: AlignmentDirectional.centerStart,
                                        child: TextButton(
                                          onPressed: () => setState(() { _mode = 2; _error = null; _success = null; }),
                                          style: TextButton.styleFrom(padding: EdgeInsets.zero, minimumSize: const Size(0, 0)),
                                          child: Text(isAr ? 'نسيت كلمة المرور؟' : 'Forgot password?', style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: Color(0xFF14B8A6))),
                                        ),
                                      ),
                                    ),
                                ],
                              ),
                              if (_mode == 1) ...[
                                const SizedBox(height: 16),
                                Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    label(isAr ? 'تأكيد كلمة المرور' : 'Confirm password'),
                                    TextField(controller: _confirm, obscureText: _obscure, decoration: deco(isAr ? 'تأكيد كلمة المرور' : 'Confirm password'), onSubmitted: (_) => _submit(vm, isAr)),
                                  ],
                                ),
                              ],
                              const SizedBox(height: 24),
                              SizedBox(
                                width: double.infinity,
                                height: 48,
                                child: ElevatedButton(
                                  onPressed: () => _submit(vm, isAr),
                                  style: ElevatedButton.styleFrom(
                                    backgroundColor: isDark ? const Color(0xFF14B8A6) : const Color(0xFF1E293B),
                                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                                    elevation: 0,
                                  ),
                                  child: Text(_mode == 1 ? (isAr ? 'إنشاء حساب' : 'Sign up') : (isAr ? 'تسجيل الدخول' : 'Sign in'), style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w600)),
                                ),
                              ),
                              const SizedBox(height: 24),
                              Center(
                                child: TextButton(
                                  onPressed: () => setState(() {
                                    _mode = _mode == 1 ? 0 : 1;
                                    _error = null;
                                    _success = null;
                                    _confirm.clear();
                                  }),
                                  child: Text(
                                    _mode == 1 ? (isAr ? 'لديك حساب؟ سجّل الدخول' : 'Have an account? Sign in') : (isAr ? 'ليس لديك حساب؟ أنشئ حساباً' : 'No account? Create one'),
                                    style: TextStyle(fontSize: 14, fontWeight: FontWeight.w500, color: textSecondary),
                                  ),
                                ),
                              ),
                            ],
                            const SizedBox(height: 8),
                          ],
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _banner(String text, bool success, bool isDark, Color textSecondary) {
    final bg = success
        ? (isDark ? const Color(0xFF0F2E2B) : const Color(0xFFF0FDFA))
        : (isDark ? const Color(0xFF3F1D2B) : const Color(0xFFFFF1F2));
    final fg = success ? const Color(0xFF0F766E) : const Color(0xFFBE123C);
    final bd = success
        ? (isDark ? const Color(0xFF115E59) : const Color(0xFF99F6E4))
        : (isDark ? const Color(0xFF9F1239) : const Color(0xFFFECDD3));
    return Container(
      width: double.infinity,
      margin: const EdgeInsets.only(bottom: 20),
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
      decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(16), border: Border.all(color: bd)),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Padding(padding: const EdgeInsets.only(top: 1), child: Icon(success ? Icons.check_circle_outline : Icons.error_outline, size: 16, color: fg)),
          const SizedBox(width: 8),
          Expanded(child: Text(text, style: TextStyle(fontSize: 13, color: fg))),
        ],
      ),
    );
  }
}