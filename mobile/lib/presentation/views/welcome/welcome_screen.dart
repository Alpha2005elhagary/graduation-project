import 'dart:math' as math;
import 'dart:ui';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:just_audio/just_audio.dart';
import 'package:provider/provider.dart';

import '../../../core/routing/app_router.dart';
import '../../../domain/entities/entities.dart';
import '../../../presentation/viewmodels/app_state_view_model.dart';

class WelcomeScreen extends StatefulWidget {
  const WelcomeScreen({super.key});

  @override
  State<WelcomeScreen> createState() => _WelcomeScreenState();
}

class _WelcomeScreenState extends State<WelcomeScreen> with SingleTickerProviderStateMixin {
  late final AnimationController _ctrl;
  final _swish = AudioPlayer();
  final _drop = AudioPlayer();
  bool _soundOn = true;
  bool _soundStarted = false;

  @override
  void initState() {
    super.initState();
    _ctrl = AnimationController(vsync: this, duration: const Duration(milliseconds: 8700))..forward();
    _startSound();
  }

  @override
  void dispose() {
    _ctrl.dispose();
    _swish.dispose();
    _drop.dispose();
    super.dispose();
  }

  double _interval(double start, double end) {
    final t = _ctrl.value;
    if (t <= start) return 0;
    if (t >= end) return 1;
    return (t - start) / (end - start);
  }

  void _toggleSound() {
    final next = !_soundOn;
    setState(() => _soundOn = next);
    if (next) {
      _ctrl.reset();
      _ctrl.forward();
      _soundStarted = false;
      _startSound();
    } else {
      _swish.stop();
      _drop.stop();
    }
  }

  Future<void> _startSound() async {
    if (!_soundOn || _soundStarted) return;
    _soundStarted = true;
    try {
      await _swish.setAsset('assets/audio/ma3ak-swish.mp3');
      await _drop.setAsset('assets/audio/ma3ak-water-drop.mp3');
      final startedAt = DateTime.now();
      await _swish.setVolume(0.3);
      await _drop.setVolume(0.42);
      await _swish.play();
      // drop at 3480ms
      final elapsed = DateTime.now().difference(startedAt).inMilliseconds;
      final delay = 3480 - elapsed;
      if (delay > 0) {
        await Future.delayed(Duration(milliseconds: delay));
      }
      if (_soundOn) await _drop.play();
    } catch (_) {
      // silent on failure
    }
  }

  @override
  Widget build(BuildContext context) {
    final vm = context.watch<AppStateViewModel>();
    final isAr = vm.lang == Language.ar;
    final isDark = vm.theme == AppThemeMode.dark;
    final isWide = MediaQuery.of(context).size.width >= 640;
    final canvas = isDark ? const Color(0xFF0F172A) : const Color(0xFFF6F8FB);
    final card = isDark ? const Color(0xFF1E293B) : Colors.white;
    final border = isDark ? const Color(0xFF334155) : const Color(0xFFE2E8F0);
    final brandNameColor = isDark ? const Color(0xFFF1F5F9) : const Color(0xFF1E293B);
    final brandSubColor = isDark ? const Color(0xFF94A3B8) : const Color(0xFF64748B);
    final titleColor = isDark ? const Color(0xFFF1F5F9) : const Color(0xFF0F172A);
    final subtitleColor = isDark ? const Color(0xFF94A3B8) : const Color(0xFF64748B);
    final footerColor = isDark ? const Color(0xFF94A3B8) : const Color(0xFF64748B);
    final iconColor = isDark ? const Color(0xFFE2E8F0) : const Color(0xFF334155);
    final hPad = isWide ? 40.0 : 24.0;
    final vPad = isWide ? 32.0 : 24.0;
    final logoSize = isWide ? 128.0 : 112.0;

    return Directionality(
      textDirection: isAr ? TextDirection.rtl : TextDirection.ltr,
      child: Scaffold(
        backgroundColor: canvas,
        body: AnimatedBuilder(
          animation: _ctrl,
          builder: (context, _) {
            final headerT = Curves.easeOut.transform(_interval(4000 / 8700, 4700 / 8700));
            final titleT = Curves.easeOut.transform(_interval(4700 / 8700, 5800 / 8700));
            final subtitleT = Curves.easeOut.transform(_interval(5800 / 8700, 6900 / 8700));
            final ctaT = Curves.easeOut.transform(_interval(6900 / 8700, 7600 / 8700));
            final footerT = Curves.easeOut.transform(_interval(7600 / 8700, 8700 / 8700));
            final logoT = Curves.easeOutCubic.transform(_interval(3480 / 8700, 4580 / 8700));
            final flashT = Curves.easeOut.transform(_interval(3400 / 8700, 4400 / 8700));
            final ringT = Curves.easeOut.transform(_interval(3420 / 8700, 4920 / 8700));
            final orbitAngle = _ctrl.value * 8700 / 520 * 2 * math.pi;

            return Container(
              color: canvas,
              child: SafeArea(
                child: Padding(
                  padding: EdgeInsets.symmetric(horizontal: hPad, vertical: vPad),
                  child: Column(
                    children: [
                      // Header
                      Opacity(
                        opacity: headerT,
                        child: Transform.translate(
                          offset: Offset(0, 16 * (1 - headerT)),
                          child: ConstrainedBox(
                            constraints: const BoxConstraints(maxWidth: 1152),
                            child: Row(
                              children: [
                                Expanded(
                                  child: Row(
                                    children: [
                                      Text(isAr ? 'معاك' : 'MA3AK',
                                          style: TextStyle(fontSize: 14, fontWeight: FontWeight.bold, color: brandNameColor, letterSpacing: -0.2)),
                                      const SizedBox(width: 8),
                                      Text('·', style: TextStyle(fontSize: 14, color: isDark ? const Color(0xFF475569) : const Color(0xFFCBD5E1))),
                                      const SizedBox(width: 8),
                                      Text(isAr ? 'MA3AK' : 'معاك',
                                          style: TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: brandSubColor)),
                                    ],
                                  ),
                                ),
                                Row(
                                  mainAxisSize: MainAxisSize.min,
                                  children: [
                                    _squareBtn(
                                      icon: _soundOn ? Icons.volume_up : Icons.volume_off,
                                      onTap: _toggleSound,
                                      card: card,
                                      border: border,
                                      iconColor: iconColor,
                                    ),
                                    const SizedBox(width: 8),
                                    _squareBtn(
                                      icon: isDark ? Icons.light_mode : Icons.dark_mode,
                                      onTap: vm.toggleTheme,
                                      card: card,
                                      border: border,
                                      iconColor: iconColor,
                                    ),
                                    const SizedBox(width: 8),
                                    GestureDetector(
                                      onTap: vm.toggleLang,
                                      child: Container(
                                        constraints: const BoxConstraints(minHeight: 40),
                                        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
                                        decoration: BoxDecoration(
                                          color: card,
                                          borderRadius: BorderRadius.circular(12),
                                          border: Border.all(color: border),
                                        ),
                                        child: Row(
                                          mainAxisSize: MainAxisSize.min,
                                          children: [
                                            Icon(Icons.language, size: 14, color: const Color(0xFF14B8A6)),
                                            const SizedBox(width: 6),
                                            Text(isAr ? 'AR / EN' : 'EN / AR',
                                                style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: iconColor)),
                                          ],
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                              ],
                            ),
                          ),
                        ),
                      ),
                      Expanded(
                        child: Center(
                          child: ConstrainedBox(
                            constraints: const BoxConstraints(maxWidth: 576),
                            child: Padding(
                              padding: const EdgeInsets.symmetric(vertical: 40),
                              child: Column(
                                mainAxisAlignment: MainAxisAlignment.center,
                                children: [
                                  // Logo intro
                                  Container(
                                    margin: const EdgeInsets.only(bottom: 32),
                                    width: logoSize,
                                    height: logoSize,
                                    child: Stack(
                                      alignment: Alignment.center,
                                      children: [
                                        // glow
                                        Opacity(
                                          opacity: 0.42,
                                          child: ImageFiltered(
                                            imageFilter: ImageFilter.blur(sigmaX: 24, sigmaY: 24),
                                            child: Container(
                                              width: 160,
                                              height: 160,
                                              decoration: const BoxDecoration(
                                                shape: BoxShape.circle,
                                                gradient: RadialGradient(colors: [
                                                  Color(0x3814B8A6),
                                                  Color(0x1A3B82F6),
                                                  Colors.transparent,
                                                ], stops: [0.0, 0.5, 1.0]),
                                              ),
                                            ),
                                          ),
                                        ),
                                        // orbiting icons
                                        if (logoT < 1) ...[
                                          _OrbitIcon(color: const Color(0xFF14B8A6), darkColor: const Color(0xFF2DD4BF), angle: orbitAngle, radius: _orbitRadius(_ctrl.value), isDark: isDark, isTeal: true),
                                          _OrbitIcon(color: const Color(0xFF1E293B), darkColor: const Color(0xFFCBD5E1), angle: orbitAngle + math.pi, radius: _orbitRadius(_ctrl.value), isDark: isDark, isTeal: false),
                                        ],
                                        // flash
                                        Opacity(
                                          opacity: flashT * (1 - flashT),
                                          child: Transform.scale(
                                            scale: 0.25 + 1.55 * flashT,
                                            child: Container(
                                              width: 96,
                                              height: 96,
                                              decoration: BoxDecoration(
                                                shape: BoxShape.circle,
                                                color: const Color(0xFF14B8A6).withValues(alpha: 0.6),
                                              ),
                                            ),
                                          ),
                                        ),
                                        // ring
                                        Opacity(
                                          opacity: ringT * (1 - ringT) * 0.85,
                                          child: Transform.scale(
                                            scale: 0.65 + 0.85 * ringT,
                                            child: Container(
                                              width: 112,
                                              height: 112,
                                              decoration: BoxDecoration(
                                                shape: BoxShape.circle,
                                                border: Border.all(color: const Color(0xFF14B8A6).withValues(alpha: 0.5), width: 2),
                                              ),
                                            ),
                                          ),
                                        ),
                                        // logo final
                                        Opacity(
                                          opacity: logoT,
                                          child: Transform.scale(
                                            scale: 1.42 - 0.42 * logoT,
                                            child: Container(
                                              width: logoSize,
                                              height: logoSize,
                                              decoration: BoxDecoration(
                                                color: isDark ? const Color(0xFFF4F8FC) : Colors.white,
                                                borderRadius: BorderRadius.circular(28),
                                                border: Border.all(
                                                  color: isDark ? const Color(0xFF94A3B8).withValues(alpha: 0.35) : const Color(0xFFE2E8F0).withValues(alpha: 0.8),
                                                ),
                                                boxShadow: [
                                                  if (isDark)
                                                    BoxShadow(
                                                      color: const Color(0xFF2DD4BF).withValues(alpha: 0.16),
                                                      blurRadius: 0,
                                                      spreadRadius: 1,
                                                    ),
                                                  BoxShadow(
                                                    color: isDark ? const Color(0xFF14B8A6).withValues(alpha: 0.16) : const Color(0xFF1E293B).withValues(alpha: 0.08),
                                                    blurRadius: isDark ? 46 : 30,
                                                    offset: const Offset(0, 8),
                                                  ),
                                                  if (isDark)
                                                    BoxShadow(
                                                      color: Colors.black.withValues(alpha: 0.5),
                                                      blurRadius: 44,
                                                      offset: const Offset(0, 18),
                                                    ),
                                                ],
                                              ),
                                              child: ClipRRect(
                                                borderRadius: BorderRadius.circular(28),
                                                child: Padding(
                                                  padding: const EdgeInsets.all(6),
                                                  child: Image.asset(
                                                    'assets/images/logo.jpeg',
                                                    fit: BoxFit.contain,
                                                    errorBuilder: (_, __, ___) => const Center(
                                                      child: Icon(Icons.people, size: 48, color: Color(0xFF14B8A6)),
                                                    ),
                                                  ),
                                                ),
                                              ),
                                            ),
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                  // Title
                                  Opacity(
                                    opacity: titleT,
                                    child: Transform.translate(
                                      offset: Offset(0, 16 * (1 - titleT)),
                                      child: Text(
                                        isAr ? 'أهلاً بك في معاك' : 'Welcome to MA3AK',
                                        textAlign: TextAlign.center,
                                        style: TextStyle(
                                          fontSize: isWide ? 48 : 30,
                                          fontWeight: FontWeight.bold,
                                          color: titleColor,
                                          height: 1.1,
                                          letterSpacing: -0.5,
                                        ),
                                      ),
                                    ),
                                  ),
                                  const SizedBox(height: 16),
                                  Opacity(
                                    opacity: subtitleT,
                                    child: Transform.translate(
                                      offset: Offset(0, 16 * (1 - subtitleT)),
                                      child: Text(
                                        isAr ? 'مساعدك الذكي لبناء عادات أفضل' : 'Your smart assistant to build better habits',
                                        textAlign: TextAlign.center,
                                        style: TextStyle(
                                          fontSize: isWide ? 18 : 16,
                                          color: subtitleColor,
                                        ),
                                      ),
                                    ),
                                  ),
                                  const SizedBox(height: 40),
                                  Opacity(
                                    opacity: ctaT,
                                    child: Transform.translate(
                                      offset: Offset(0, 16 * (1 - ctaT)),
                                      child: ConstrainedBox(
                                        constraints: const BoxConstraints(minHeight: 48),
                                        child: ElevatedButton(
                                          style: ElevatedButton.styleFrom(
                                            backgroundColor: const Color(0xFF14B8A6),
                                            foregroundColor: Colors.white,
                                            padding: const EdgeInsets.symmetric(horizontal: 32, vertical: 14),
                                            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                                            elevation: 0,
                                            shadowColor: const Color(0xFF14B8A6).withValues(alpha: 0.28),
                                          ).copyWith(
                                            elevation: WidgetStateProperty.all(8),
                                          ),
                                          onPressed: () => context.go(AppRouter.auth),
                                          child: Row(
                                            mainAxisSize: MainAxisSize.min,
                                            children: [
                                              Text(
                                                isAr ? 'ابدأ الآن' : 'Get Started',
                                                style: const TextStyle(color: Colors.white, fontSize: 16, fontWeight: FontWeight.w600),
                                              ),
                                              const SizedBox(width: 10),
                                              Icon(isAr ? Icons.arrow_back : Icons.arrow_forward, size: 16, color: Colors.white),
                                            ],
                                          ),
                                        ),
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ),
                      ),
                      // Footer
                      Opacity(
                        opacity: footerT,
                        child: ConstrainedBox(
                          constraints: const BoxConstraints(maxWidth: 1152),
                          child: Padding(
                            padding: const EdgeInsets.symmetric(vertical: 8),
                            child: Text(
                              isAr ? 'MA3AK · عادات صحية · تركيز أعمق · دعم ذكي' : 'MA3AK · Healthy Habits · Deep Focus · Smart Support',
                              textAlign: TextAlign.center,
                              style: TextStyle(fontSize: 12, color: footerColor),
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            );
          },
        ),
      ),
    );
  }

  double _orbitRadius(double t) {
    final progress = (t * 8700 / 3640).clamp(0.0, 1.0);
    final steps = [126.0, 108.0, 89.0, 70.0, 52.0, 34.0, 18.0, 0.0];
    final idx = (progress * (steps.length - 1)).floor().clamp(0, steps.length - 2);
    final frac = (progress * (steps.length - 1)) - idx;
    return steps[idx] + (steps[idx + 1] - steps[idx]) * frac;
  }

  Widget _squareBtn({required IconData icon, required VoidCallback onTap, required Color card, required Color border, required Color iconColor}) =>
      GestureDetector(
        onTap: onTap,
        child: Container(
          constraints: const BoxConstraints(minHeight: 40, minWidth: 40),
          decoration: BoxDecoration(
            color: card,
            borderRadius: BorderRadius.circular(12),
            border: Border.all(color: border),
          ),
          child: Icon(icon, size: 16, color: iconColor),
        ),
      );
}

class _OrbitIcon extends StatelessWidget {
  const _OrbitIcon({
    required this.color,
    required this.darkColor,
    required this.angle,
    required this.radius,
    required this.isDark,
    required this.isTeal,
  });
  final Color color;
  final Color darkColor;
  final double angle;
  final double radius;
  final bool isDark;
  final bool isTeal;

  @override
  Widget build(BuildContext context) {
    final c = isDark ? darkColor : color;
    final bg = isDark ? const Color(0xFF1A2438) : Colors.white;
    final borderColor = isDark ? const Color(0xFF94A3B8).withValues(alpha: 0.26) : const Color(0xFF94A3B8).withValues(alpha: 0.3);
    return Transform.translate(
      offset: Offset(radius * math.cos(angle), radius * math.sin(angle)),
      child: Transform.rotate(
        angle: -angle,
        child: Container(
          width: 56,
          height: 56,
          padding: const EdgeInsets.all(9),
          decoration: BoxDecoration(
            color: bg,
            shape: BoxShape.circle,
            border: Border.all(color: borderColor),
            boxShadow: [
              BoxShadow(
                color: c.withValues(alpha: isDark ? 0.4 : 0.3),
                blurRadius: 24,
                offset: const Offset(0, 10),
              ),
              BoxShadow(
                color: c.withValues(alpha: isDark ? 0.1 : 0.12),
                blurRadius: 0,
                spreadRadius: 7,
              ),
            ],
          ),
          child: Center(child: Icon(Icons.person, color: c, size: 28)),
        ),
      ),
    );
  }
}