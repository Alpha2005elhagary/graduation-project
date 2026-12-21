import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:provider/provider.dart';

import '../core/notifications/local_notifications.dart';
import '../core/theme/app_theme.dart';
import '../core/theme/app_colors.dart';
import '../core/theme/bedtime_mode.dart';
import '../core/theme/theme_view_model.dart';
import '../features/app_state/presentation/viewmodels/app_state_view_model.dart';
import '../features/auth/presentation/viewmodels/auth_view_model.dart';
import '../features/coach/presentation/viewmodels/coach_view_model.dart';
import '../features/focus/presentation/viewmodels/focus_view_model.dart';
import '../features/progress/presentation/viewmodels/analytics_view_model.dart';
import 'app_router.dart';
import 'dependencies.dart';

/// Root widget: wires the composition root, view models, themes and router.
class Ma3akApp extends StatefulWidget {
  const Ma3akApp({
    super.key,
    required this.dependencies,
    required this.authViewModel,
    required this.stateViewModel,
  });

  final AppDependencies dependencies;
  final AuthViewModel authViewModel;
  final AppStateViewModel stateViewModel;

  @override
  State<Ma3akApp> createState() => _Ma3akAppState();
}

class _Ma3akAppState extends State<Ma3akApp> with WidgetsBindingObserver {
  late final ThemeViewModel _theme;
  late final AppRouter _router;
  Timer? _bedtimeTicker;
  DateTime _now = DateTime.now();

  @override
  void initState() {
    super.initState();
    _theme = ThemeViewModel(widget.dependencies.prefs);
    _router = AppRouter(widget.authViewModel);
    _bedtimeTicker = Timer.periodic(const Duration(seconds: 15), (_) {
      if (mounted) setState(() => _now = DateTime.now());
    });
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    super.didChangeAppLifecycleState(state);
    if (state == AppLifecycleState.paused ||
        state == AppLifecycleState.detached) {
      // Push any pending change before the app goes to the background.
      unawaited(widget.stateViewModel.flush());
      // Sync notifications when the app is closed/backgrounded so they fire later.
      final AppStateViewModel stateVm = widget.stateViewModel;
      final bool arabic =
          (widget.dependencies.prefs.getString('ma3ak_locale') ?? 'ar') == 'ar';
      unawaited(LocalNotifications.syncReminders(
        settings: stateVm.state.notificationSettings,
        habits: stateVm.state.habits,
        arabic: arabic,
      ));
      unawaited(LocalNotifications.showSmartNotifications(
        stateVm.state.notifications,
        arabic: arabic,
      ));
    }
    if (state == AppLifecycleState.resumed) {
      // Refresh data when the app is reopened.
      unawaited(widget.stateViewModel.load());
      // Re-sync notifications on open so smart alerts fire too.
      final AppStateViewModel stateVm = widget.stateViewModel;
      final bool arabic =
          (widget.dependencies.prefs.getString('ma3ak_locale') ?? 'ar') == 'ar';
      unawaited(LocalNotifications.syncReminders(
        settings: stateVm.state.notificationSettings,
        habits: stateVm.state.habits,
        arabic: arabic,
      ));
      unawaited(LocalNotifications.showSmartNotifications(
        stateVm.state.notifications,
        arabic: arabic,
      ));
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _bedtimeTicker?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return MultiProvider(
      providers: [
        Provider<AppDependencies>.value(value: widget.dependencies),
        ChangeNotifierProvider<ThemeViewModel>.value(value: _theme),
        ChangeNotifierProvider<AuthViewModel>.value(value: widget.authViewModel),
        ChangeNotifierProvider<AppStateViewModel>.value(
            value: widget.stateViewModel),
        ChangeNotifierProvider<CoachViewModel>(
          create: (BuildContext context) =>
              widget.dependencies.createCoachViewModel(widget.stateViewModel),
        ),
        ChangeNotifierProvider<FocusViewModel>(
          create: (_) =>
              widget.dependencies.createFocusViewModel(widget.stateViewModel),
        ),
        ChangeNotifierProvider<AnalyticsViewModel>(
          create: (_) =>
              widget.dependencies.createAnalyticsViewModel(widget.stateViewModel),
        ),
      ],
      child: _Ma3akMaterialApp(
        theme: _theme,
        router: _router,
        stateViewModel: widget.stateViewModel,
        bedtimeTicker: () => _now,
      ),
    );
  }
}

class _Ma3akMaterialApp extends StatelessWidget {
  const _Ma3akMaterialApp({
    required this.theme,
    required this.router,
    required this.stateViewModel,
    required this.bedtimeTicker,
  });

  final ThemeViewModel theme;
  final AppRouter router;
  final AppStateViewModel stateViewModel;
  final DateTime Function() bedtimeTicker;

  @override
  Widget build(BuildContext context) {
    return Consumer2<ThemeViewModel, AppStateViewModel>(
      builder: (BuildContext context, ThemeViewModel themeVm,
          AppStateViewModel stateVm, _) {
        final DateTime now = bedtimeTicker();
        final state = stateVm.state;
        final bool bedtimeActive = BedtimeMode.isActive(state.bedtimeSettings, now);
        final bool warmActive =
            bedtimeActive && state.bedtimeSettings.warmTintEnabled;
        final AppThemeMode baseMode = themeVm.themeMode == AppThemeMode.sleep
            ? AppThemeMode.light
            : themeVm.themeMode;
        final AppThemeMode effectiveMode =
            warmActive ? AppThemeMode.sleep : baseMode;
        return MaterialApp.router(
          key: ValueKey<String>('theme_${themeVm.themeMode.name}_$warmActive'),
          title: 'MA3AK | معاك',
          debugShowCheckedModeBanner: false,
          routerConfig: router.router,
          locale: themeVm.locale,
          supportedLocales: const <Locale>[Locale('ar'), Locale('en')],
          localizationsDelegates: const <LocalizationsDelegate<dynamic>>[
            GlobalMaterialLocalizations.delegate,
            GlobalWidgetsLocalizations.delegate,
            GlobalCupertinoLocalizations.delegate,
          ],
          theme: AppTheme.of(effectiveMode),
          darkTheme: AppTheme.of(
              baseMode == AppThemeMode.dark && !warmActive
                  ? AppThemeMode.dark
                  : effectiveMode),
          themeMode: warmActive ? ThemeMode.light : themeVm.materialThemeMode,
        );
      },
    );
  }
}
