import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../presentation/views/welcome/welcome_screen.dart';
import '../../presentation/views/auth/auth_screen.dart';
import '../../presentation/views/profiling/profiling_screen.dart';
import '../../presentation/views/dashboard/dashboard_screen.dart';
import '../../presentation/views/habits/habits_screen.dart';
import '../../presentation/views/tasks/tasks_screen.dart';
import '../../presentation/views/coach/coach_screen.dart';
import '../../presentation/views/profile/profile_screen.dart';
import '../../presentation/views/settings/settings_screen.dart';
import '../../presentation/views/reflections/reflections_screen.dart';
import '../theme/app_tokens.dart';

/// Centralized routing (SOLID: routing isolated, single responsibility).
class AppRouter {
  AppRouter._();

  static const String welcome = '/';
  static const String auth = '/auth';
  static const String profiling = '/profiling';
  static const String dashboard = '/dashboard';
  static const String habits = '/habits';
  static const String tasks = '/tasks';
  static const String coach = '/coach';
  static const String profile = '/profile';
  static const String settings = '/settings';
  static const String reflections = '/reflections';

  /// Same transition as the web `ma3ak-screen-enter` keyframes:
  /// 380ms fade + 6px rise with the `cubic-bezier(0.16, 1, 0.3, 1)` easing.
  static Page<void> _screen(GoRouterState state, Widget child) {
    return CustomTransitionPage<void>(
      key: state.pageKey,
      child: child,
      transitionDuration: const Duration(milliseconds: 380),
      reverseTransitionDuration: const Duration(milliseconds: 260),
      transitionsBuilder: (context, animation, secondaryAnimation, child) {
        final curved = CurvedAnimation(
          parent: animation,
          curve: const Cubic(0.16, 1, 0.3, 1),
          reverseCurve: Curves.easeInCubic,
        );
        return FadeTransition(
          opacity: curved,
          child: SlideTransition(
            position: Tween<Offset>(
              begin: const Offset(0, 0.02),
              end: Offset.zero,
            ).animate(curved),
            child: child,
          ),
        );
      },
    );
  }

  static final GoRouter router = GoRouter(
    initialLocation: welcome,
    routes: [
      GoRoute(path: welcome, pageBuilder: (_, s) => _screen(s, const WelcomeScreen())),
      GoRoute(path: auth, pageBuilder: (_, s) => _screen(s, const AuthScreen())),
      GoRoute(path: profiling, pageBuilder: (_, s) => _screen(s, const ProfilingScreen())),
      GoRoute(path: dashboard, pageBuilder: (_, s) => _screen(s, const DashboardScreen())),
      GoRoute(path: habits, pageBuilder: (_, s) => _screen(s, const HabitsScreen())),
      GoRoute(path: tasks, pageBuilder: (_, s) => _screen(s, const TasksScreen())),
      GoRoute(path: coach, pageBuilder: (_, s) => _screen(s, const CoachScreen())),
      GoRoute(path: profile, pageBuilder: (_, s) => _screen(s, const ProfileScreen())),
      GoRoute(
        name: 'settings',
        path: settings,
        pageBuilder: (_, s) => _screen(s, const SettingsScreen()),
      ),
      GoRoute(path: reflections, pageBuilder: (_, s) => _screen(s, const ReflectionsScreen())),
    ],
  );
}

/// Fades the previous canvas colour out over the new theme, like the web
/// `ma3ak-theme-crossfade` overlay, so light/dark switching feels smooth.
class ThemeCrossFade extends StatefulWidget {
  const ThemeCrossFade({super.key, required this.dark, required this.child});

  final bool dark;
  final Widget child;

  @override
  State<ThemeCrossFade> createState() => _ThemeCrossFadeState();
}

class _ThemeCrossFadeState extends State<ThemeCrossFade>
    with SingleTickerProviderStateMixin {
  late final AnimationController _controller = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 460),
    value: 1,
  );
  bool _previousDark = false;

  @override
  void didUpdateWidget(covariant ThemeCrossFade oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.dark != widget.dark) {
      _previousDark = oldWidget.dark;
      _controller.forward(from: 0);
    }
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Stack(
      fit: StackFit.expand,
      children: [
        widget.child,
        AnimatedBuilder(
          animation: _controller,
          builder: (context, _) {
            if (_controller.value >= 1) return const SizedBox.shrink();
            return IgnorePointer(
              child: Opacity(
                opacity: 1 - _controller.value,
                child: Container(
                  color: _previousDark ? AppTokens.darkCanvas : AppTokens.lightCanvas,
                ),
              ),
            );
          },
        ),
      ],
    );
  }
}
