import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../../../core/audio/welcome_sound.dart';
import '../../../../core/localization/app_strings.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../auth/presentation/viewmodels/auth_view_model.dart';

/// First screen: the brand mark grows in, the name fades in, the chime plays,
/// then the app moves to the right screen (home or welcome).
class SplashScreen extends StatefulWidget {
  const SplashScreen({super.key});

  @override
  State<SplashScreen> createState() => _SplashScreenState();
}

class _SplashScreenState extends State<SplashScreen> with SingleTickerProviderStateMixin {
  late final AnimationController _controller;
  late final Animation<double> _logoScale;
  late final Animation<double> _logoFade;
  late final Animation<double> _ring;
  late final Animation<double> _titleFade;
  late final Animation<Offset> _titleSlide;
  late final Animation<double> _taglineFade;
  late final Animation<double> _bar;

  @override
  void initState() {
    super.initState();
    _controller = AnimationController(vsync: this, duration: const Duration(milliseconds: 2400));

    _logoScale = Tween<double>(begin: 0.55, end: 1).animate(
      CurvedAnimation(parent: _controller, curve: const Interval(0, 0.45, curve: Curves.easeOutBack)),
    );
    _logoFade = CurvedAnimation(parent: _controller, curve: const Interval(0, 0.25, curve: Curves.easeOut));
    _ring = CurvedAnimation(parent: _controller, curve: const Interval(0.1, 0.75, curve: Curves.easeOutCubic));
    _titleFade = CurvedAnimation(parent: _controller, curve: const Interval(0.28, 0.62, curve: Curves.easeOut));
    _titleSlide = Tween<Offset>(begin: const Offset(0, 0.35), end: Offset.zero).animate(
      CurvedAnimation(parent: _controller, curve: const Interval(0.28, 0.68, curve: Curves.easeOutCubic)),
    );
    _taglineFade = CurvedAnimation(parent: _controller, curve: const Interval(0.45, 0.85, curve: Curves.easeOut));
    _bar = CurvedAnimation(parent: _controller, curve: const Interval(0.2, 1, curve: Curves.easeInOut));

    WelcomeSound.play();
    _controller.forward();
    _controller.addStatusListener(_onDone);
  }

  void _onDone(AnimationStatus status) {
    if (status != AnimationStatus.completed || !mounted) return;
    final bool signedIn = context.read<AuthViewModel>().isAuthenticated;
    context.go(signedIn ? '/home' : '/welcome');
  }

  @override
  void dispose() {
    _controller.removeStatusListener(_onDone);
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final AppStrings s = AppStrings.of(context);
    final Ma3akPalette c = context.colors;
    final TextTheme text = Theme.of(context).textTheme;

    return Scaffold(
      backgroundColor: Theme.of(context).scaffoldBackgroundColor,
      body: SafeArea(
        child: Column(
          children: <Widget>[
            const Spacer(flex: 3),
            SizedBox(
              height: 220,
              child: AnimatedBuilder(
                animation: _controller,
                builder: (BuildContext context, Widget? child) => Stack(
                  alignment: Alignment.center,
                  children: <Widget>[
                    for (int i = 0; i < 2; i++)
                      Opacity(
                        opacity: (1 - _ring.value) * 0.28,
                        child: Transform.scale(
                          scale: 0.7 + _ring.value * (1.15 + i * 0.35),
                          child: Container(
                            width: 150,
                            height: 150,
                            decoration: BoxDecoration(
                              shape: BoxShape.circle,
                              color: c.primary,
                            ),
                          ),
                        ),
                      ),
                    FadeTransition(
                      opacity: _logoFade,
                      child: ScaleTransition(
                        scale: _logoScale,
                        child: Container(
                          width: 112,
                          height: 112,
                          decoration: BoxDecoration(
                            color: c.primary,
                            borderRadius: BorderRadius.circular(34),
                            boxShadow: <BoxShadow>[
                              BoxShadow(
                                color: c.primary.withValues(alpha: 0.35),
                                blurRadius: 34,
                                offset: const Offset(0, 14),
                              ),
                            ],
                          ),
                          child: const Icon(Icons.person_outline_rounded, color: Colors.white, size: 54),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
            FadeTransition(
              opacity: _titleFade,
              child: SlideTransition(
                position: _titleSlide,
                child: Column(
                  children: <Widget>[
                    Text(
                      s.t('app_name'),
                      style: text.displaySmall?.copyWith(fontWeight: FontWeight.w800),
                    ),
                    const SizedBox(height: 10),
                    FadeTransition(
                      opacity: _taglineFade,
                      child: Text(
                        s.t('welcome_subtitle'),
                        textAlign: TextAlign.center,
                        style: text.bodyMedium,
                      ),
                    ),
                  ],
                ),
              ),
            ),
            const Spacer(flex: 4),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 64),
              child: ClipRRect(
                borderRadius: BorderRadius.circular(99),
                child: AnimatedBuilder(
                  animation: _bar,
                  builder: (BuildContext context, _) => LinearProgressIndicator(
                    value: _bar.value,
                    minHeight: 4,
                    backgroundColor: c.surfaceLow,
                    color: c.primary,
                  ),
                ),
              ),
            ),
            const SizedBox(height: 26),
            Text(s.t('app_tagline'), style: text.bodySmall, textAlign: TextAlign.center),
            const SizedBox(height: 24),
          ],
        ),
      ),
    );
  }
}
