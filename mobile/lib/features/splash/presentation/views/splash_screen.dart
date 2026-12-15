import 'dart:async';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../../../core/audio/welcome_sound.dart';
import '../../../../core/localization/app_strings.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/widgets/app_widgets.dart';
import '../../../auth/presentation/viewmodels/auth_view_model.dart';

/// One slide of the opening sequence.
class _Slide {
  const _Slide({required this.icon, required this.titleKey, required this.bodyKey, this.brand = false});

  final IconData icon;
  final String titleKey;
  final String bodyKey;

  /// The first slide shows the app mark and the app name.
  final bool brand;
}

/// Opening sequence: four short slides, each with its own animation, then the
/// app moves to the right screen (home or welcome).
class SplashScreen extends StatefulWidget {
  const SplashScreen({super.key});

  @override
  State<SplashScreen> createState() => _SplashScreenState();
}

class _SplashScreenState extends State<SplashScreen> with TickerProviderStateMixin {
  static const List<_Slide> _slides = <_Slide>[
    _Slide(
      icon: Icons.person_outline_rounded,
      titleKey: 'app_name',
      bodyKey: 'welcome_subtitle',
      brand: true,
    ),
    _Slide(
      icon: Icons.track_changes_rounded,
      titleKey: 'splash_habits_title',
      bodyKey: 'splash_habits_body',
    ),
    _Slide(
      icon: Icons.self_improvement_rounded,
      titleKey: 'splash_focus_title',
      bodyKey: 'splash_focus_body',
    ),
    _Slide(
      icon: Icons.psychology_alt_rounded,
      titleKey: 'splash_coach_title',
      bodyKey: 'splash_coach_body',
    ),
  ];

  static const Duration _slideDuration = Duration(milliseconds: 1500);

  late final PageController _pages;
  late final AnimationController _entrance;
  Timer? _timer;
  int _index = 0;
  bool _leaving = false;

  @override
  void initState() {
    super.initState();
    _pages = PageController();
    _entrance = AnimationController(vsync: this, duration: const Duration(milliseconds: 900))..forward();
    WelcomeSound.play();
    _timer = Timer.periodic(_slideDuration, (_) => _next());
  }

  void _next() {
    if (!mounted || _leaving) return;
    if (_index >= _slides.length - 1) {
      _finish();
      return;
    }
    _pages.nextPage(duration: const Duration(milliseconds: 420), curve: Curves.easeOutCubic);
  }

  void _finish() {
    if (_leaving || !mounted) return;
    _leaving = true;
    _timer?.cancel();
    final bool signedIn = context.read<AuthViewModel>().isAuthenticated;
    context.go(signedIn ? '/home' : '/welcome');
  }

  @override
  void dispose() {
    _timer?.cancel();
    _pages.dispose();
    _entrance.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final AppStrings s = AppStrings.of(context);
    final Ma3akPalette c = context.colors;

    return Scaffold(
      backgroundColor: Theme.of(context).scaffoldBackgroundColor,
      body: SafeArea(
        child: Column(
          children: <Widget>[
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
              child: Row(
                children: <Widget>[
                  const Spacer(),
                  TextButton(
                    onPressed: _finish,
                    child: Text(s.t('skip')),
                  ),
                ],
              ),
            ),
            Expanded(
              child: PageView.builder(
                controller: _pages,
                physics: const NeverScrollableScrollPhysics(),
                itemCount: _slides.length,
                onPageChanged: (int index) => setState(() => _index = index),
                itemBuilder: (BuildContext context, int index) => _SlideView(
                  slide: _slides[index],
                  entrance: _entrance,
                  palette: c,
                ),
              ),
            ),
            Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: <Widget>[
                for (int i = 0; i < _slides.length; i++)
                  AnimatedContainer(
                    duration: const Duration(milliseconds: 250),
                    margin: const EdgeInsets.symmetric(horizontal: 4),
                    width: i == _index ? 22 : 7,
                    height: 7,
                    decoration: BoxDecoration(
                      color: i == _index ? c.primary : c.outlineVariant,
                      borderRadius: BorderRadius.circular(99),
                    ),
                  ),
              ],
            ),
            const SizedBox(height: 30),
          ],
        ),
      ),
    );
  }
}

class _SlideView extends StatelessWidget {
  const _SlideView({required this.slide, required this.entrance, required this.palette});

  final _Slide slide;
  final Animation<double> entrance;
  final Ma3akPalette palette;

  @override
  Widget build(BuildContext context) {
    final AppStrings s = AppStrings.of(context);
    final TextTheme text = Theme.of(context).textTheme;

    final Animation<double> scale = Tween<double>(begin: 0.7, end: 1).animate(
      CurvedAnimation(parent: entrance, curve: Curves.easeOutBack),
    );
    final Animation<double> fade = CurvedAnimation(parent: entrance, curve: Curves.easeOut);
    final Animation<Offset> rise = Tween<Offset>(begin: const Offset(0, 0.25), end: Offset.zero).animate(
      CurvedAnimation(parent: entrance, curve: Curves.easeOutCubic),
    );

    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 32),
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: <Widget>[
          FadeTransition(
            opacity: fade,
            child: ScaleTransition(
              scale: scale,
              child: slide.brand
                  ? const AppLogo(size: 128)
                  : Container(
                      width: 104,
                      height: 104,
                      decoration: BoxDecoration(
                        color: palette.primary,
                        borderRadius: BorderRadius.circular(30),
                        boxShadow: <BoxShadow>[
                          BoxShadow(
                            color: palette.primary.withValues(alpha: 0.28),
                            blurRadius: 30,
                            offset: const Offset(0, 14),
                          ),
                        ],
                      ),
                      child: Icon(slide.icon, color: Colors.white, size: 48),
                    ),
            ),
          ),
          const SizedBox(height: 34),
          FadeTransition(
            opacity: fade,
            child: SlideTransition(
              position: rise,
              child: Text(
                s.t(slide.titleKey),
                textAlign: TextAlign.center,
                style: (slide.brand ? text.displaySmall : text.headlineMedium)?.copyWith(
                  fontWeight: FontWeight.w800,
                ),
              ),
            ),
          ),
          const SizedBox(height: 12),
          FadeTransition(
            opacity: fade,
            child: Text(
              s.t(slide.bodyKey),
              textAlign: TextAlign.center,
              style: text.bodyMedium,
            ),
          ),
        ],
      ),
    );
  }
}
