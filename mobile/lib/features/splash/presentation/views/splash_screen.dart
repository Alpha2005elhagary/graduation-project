import 'dart:async';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../../../app/dependencies.dart';
import '../../../../core/audio/welcome_sound.dart';
import '../../../../core/localization/app_strings.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/widgets/app_widgets.dart';
import '../../../auth/presentation/viewmodels/auth_view_model.dart';
import '../../../onboarding/presentation/views/onboarding_intro_screen.dart';

/// Short opening screen: the app mark, the app name and a loading line.
/// It then opens the intro tour on the first run, or goes to welcome / home.
class SplashScreen extends StatefulWidget {
  const SplashScreen({super.key});

  @override
  State<SplashScreen> createState() => _SplashScreenState();
}

class _SplashScreenState extends State<SplashScreen> with SingleTickerProviderStateMixin {
  static const Duration _hold = Duration(milliseconds: 1600);

  late final AnimationController _entrance;
  Timer? _timer;
  bool _leaving = false;

  @override
  void initState() {
    super.initState();
    _entrance = AnimationController(vsync: this, duration: const Duration(milliseconds: 900))..forward();
    WelcomeSound.play();
    _timer = Timer(_hold, _goNext);
  }

  void _goNext() {
    if (_leaving || !mounted) return;
    _leaving = true;
    _timer?.cancel();
    final bool signedIn = context.read<AuthViewModel>().isAuthenticated;
    final bool seenIntro = context.read<AppDependencies>().prefs.getBool(OnboardingIntroScreen.seenKey) ?? false;
    if (signedIn) {
      context.go('/home');
    } else if (!seenIntro) {
      context.go('/onboarding-intro');
    } else {
      context.go('/welcome');
    }
  }

  @override
  void dispose() {
    _timer?.cancel();
    _entrance.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final AppStrings s = AppStrings.of(context);
    final Ma3akPalette c = context.colors;
    final TextTheme text = Theme.of(context).textTheme;

    final Animation<double> scale = Tween<double>(begin: 0.75, end: 1).animate(
      CurvedAnimation(parent: _entrance, curve: Curves.easeOutBack),
    );
    final Animation<double> fade = CurvedAnimation(parent: _entrance, curve: Curves.easeOut);
    final Animation<Offset> rise = Tween<Offset>(begin: const Offset(0, 0.3), end: Offset.zero).animate(
      CurvedAnimation(parent: _entrance, curve: Curves.easeOutCubic),
    );

    return Scaffold(
      backgroundColor: Theme.of(context).scaffoldBackgroundColor,
      body: SafeArea(
        child: Stack(
          children: <Widget>[
            PositionedDirectional(
              top: -90,
              end: -90,
              child: Container(
                width: 260,
                height: 260,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  color: c.secondaryContainer.withValues(alpha: 0.55),
                ),
              ),
            ),
            Center(
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: <Widget>[
                  FadeTransition(
                    opacity: fade,
                    child: ScaleTransition(scale: scale, child: const AppLogo(size: 132)),
                  ),
                  const SizedBox(height: 26),
                  FadeTransition(
                    opacity: fade,
                    child: SlideTransition(
                      position: rise,
                      child: Text(
                        s.t('app_name'),
                        style: text.displaySmall?.copyWith(fontWeight: FontWeight.w800),
                      ),
                    ),
                  ),
                  const SizedBox(height: 8),
                  FadeTransition(
                    opacity: fade,
                    child: Text(
                      s.t('welcome_subtitle'),
                      textAlign: TextAlign.center,
                      style: text.bodyMedium?.copyWith(color: c.onSurfaceVariant),
                    ),
                  ),
                  const SizedBox(height: 34),
                  FadeTransition(
                    opacity: fade,
                    child: SizedBox(
                      width: 26,
                      height: 26,
                      child: CircularProgressIndicator(strokeWidth: 2.4, color: c.primary),
                    ),
                  ),
                  const SizedBox(height: 14),
                  FadeTransition(
                    opacity: fade,
                    child: Text(
                      s.t('splash_loading'),
                      style: text.bodySmall?.copyWith(color: c.onSurfaceVariant),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
