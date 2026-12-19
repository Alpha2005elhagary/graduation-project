import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:provider/provider.dart';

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

class _Ma3akAppState extends State<Ma3akApp> {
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
  }

  @override
  void dispose() {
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
        ChangeNotifierProvider<AppStateViewModel>.value(value: widget.stateViewModel),
        ChangeNotifierProvider<CoachViewModel>(
          create: (BuildContext context) => widget.dependencies.createCoachViewModel(widget.stateViewModel),
        ),
        ChangeNotifierProvider<FocusViewModel>(
          create: (_) => widget.dependencies.createFocusViewModel(widget.stateViewModel),
        ),
        ChangeNotifierProvider<AnalyticsViewModel>(
          create: (_) => widget.dependencies.createAnalyticsViewModel(widget.stateViewModel),
        ),
      ],
      child: Consumer<ThemeViewModel>(
        builder: (BuildContext context, ThemeViewModel theme, _) {
          final state = context.watch<AppStateViewModel>().state;
          final bool bedtimeActive = BedtimeMode.isActive(state.bedtimeSettings, _now);
          final bool warmActive = bedtimeActive && state.bedtimeSettings.warmTintEnabled;
          final AppThemeMode baseMode = theme.themeMode == AppThemeMode.sleep
              ? AppThemeMode.light
              : theme.themeMode;
          final AppThemeMode effectiveMode = warmActive ? AppThemeMode.sleep : baseMode;
          return MaterialApp.router(
            title: 'MA3AK | معاك',
            debugShowCheckedModeBanner: false,
            routerConfig: _router.router,
            locale: theme.locale,
            supportedLocales: const <Locale>[Locale('ar'), Locale('en')],
            localizationsDelegates: const <LocalizationsDelegate<dynamic>>[
              GlobalMaterialLocalizations.delegate,
              GlobalWidgetsLocalizations.delegate,
              GlobalCupertinoLocalizations.delegate,
            ],
            theme: AppTheme.of(effectiveMode),
            darkTheme: AppTheme.of(baseMode == AppThemeMode.dark && !warmActive ? AppThemeMode.dark : effectiveMode),
            themeMode: warmActive ? ThemeMode.light : theme.materialThemeMode,
          );
        },
      ),
    );
  }
}
