import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../../../app/dependencies.dart';
import '../../../../core/localization/app_strings.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/widgets/app_widgets.dart';
import '../../../auth/presentation/viewmodels/auth_view_model.dart';

/// One page of the intro tour.
class _IntroSlide {
  const _IntroSlide({required this.icon, required this.titleKey, required this.bodyKey, this.brand = false});

  final IconData icon;
  final String titleKey;
  final String bodyKey;

  /// The first page shows the app mark and the app name.
  final bool brand;
}

/// The intro tour shown once after the splash: four pages the user moves
/// through with the button or a swipe, then the app goes to welcome or home.
class OnboardingIntroScreen extends StatefulWidget {
  const OnboardingIntroScreen({super.key});

  /// Set once the user finishes or skips the tour.
  static const String seenKey = 'ma3ak_onboarding_seen';

  @override
  State<OnboardingIntroScreen> createState() => _OnboardingIntroScreenState();
}

class _OnboardingIntroScreenState extends State<OnboardingIntroScreen> with TickerProviderStateMixin {
  static const List<_IntroSlide> _slides = <_IntroSlide>[
    _IntroSlide(
      icon: Icons.person_outline_rounded,
      titleKey: 'app_name',
      bodyKey: 'welcome_subtitle',
      brand: true,
    ),
    _IntroSlide(
      icon: Icons.track_changes_rounded,
      titleKey: 'splash_habits_title',
      bodyKey: 'splash_habits_body',
    ),
    _IntroSlide(
      icon: Icons.self_improvement_rounded,
      titleKey: 'splash_focus_title',
      bodyKey: 'splash_focus_body',
    ),
    _IntroSlide(
      icon: Icons.psychology_alt_rounded,
      titleKey: 'splash_coach_title',
      bodyKey: 'splash_coach_body',
    ),
  ];

  late final PageController _pages;
  late final AnimationController _entrance;
  int _index = 0;
  bool _leaving = false;

  @override
  void initState() {
    super.initState();
    _pages = PageController();
    _entrance = AnimationController(vsync: this, duration: const Duration(milliseconds: 700))..forward();
  }

  @override
  void dispose() {
    _pages.dispose();
    _entrance.dispose();
    super.dispose();
  }

  void _goTo(int index) {
    if (index < 0 || index >= _slides.length) return;
    _entrance.forward(from: 0);
    _pages.animateToPage(index, duration: const Duration(milliseconds: 380), curve: Curves.easeOutCubic);
  }

  void _next() {
    if (_index >= _slides.length - 1) {
      _finish();
      return;
    }
    _goTo(_index + 1);
  }

  Future<void> _finish() async {
    if (_leaving) return;
    _leaving = true;
    await context.read<AppDependencies>().prefs.setBool(OnboardingIntroScreen.seenKey, true);
    if (!mounted) return;
    final bool signedIn = context.read<AuthViewModel>().isAuthenticated;
    context.go(signedIn ? '/home' : '/welcome');
  }

  @override
  Widget build(BuildContext context) {
    final AppStrings s = AppStrings.of(context);
    final Ma3akPalette c = context.colors;
    final bool last = _index == _slides.length - 1;

    return Scaffold(
      backgroundColor: Theme.of(context).scaffoldBackgroundColor,
      body: SafeArea(
        child: Column(
          children: <Widget>[
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 12, 20, 4),
              child: Row(
                children: <Widget>[
                  Text(
                    s.pick(ar: '${_index + 1} من ${_slides.length}', en: '${_index + 1} of ${_slides.length}'),
                    style: Theme.of(context).textTheme.labelMedium?.copyWith(color: c.onSurfaceVariant),
                  ),
                  const Spacer(),
                  TextButton(onPressed: _finish, child: Text(s.t('skip'))),
                ],
              ),
            ),
            Expanded(
              child: PageView.builder(
                controller: _pages,
                itemCount: _slides.length,
                onPageChanged: (int index) {
                  setState(() => _index = index);
                  _entrance.forward(from: 0);
                },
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
            const SizedBox(height: 22),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 32),
              child: SizedBox(
                width: double.infinity,
                child: FilledButton(
                  onPressed: _next,
                  child: Text(last ? s.t('start_now') : s.t('next')),
                ),
              ),
            ),
            const SizedBox(height: 26),
          ],
        ),
      ),
    );
  }
}

class _SlideView extends StatelessWidget {
  const _SlideView({required this.slide, required this.entrance, required this.palette});

  final _IntroSlide slide;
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
