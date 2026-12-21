import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../features/auth/presentation/viewmodels/auth_view_model.dart';
import '../features/auth/presentation/views/forgot_password_screen.dart';
import '../features/auth/presentation/views/login_screen.dart';
import '../features/auth/presentation/views/signup_screen.dart';
import '../features/auth/presentation/views/welcome_screen.dart';
import '../features/coach/presentation/views/coach_screen.dart';
import '../features/focus/presentation/views/focus_complete_screen.dart';
import '../features/focus/presentation/views/focus_history_screen.dart';
import '../features/focus/presentation/views/focus_screen.dart';
import '../features/habits/presentation/views/add_habit_screen.dart';
import '../features/habits/presentation/views/habit_details_screen.dart';
import '../features/habits/presentation/views/habit_suggestions_screen.dart';
import '../features/help/presentation/views/privacy_help_screen.dart';
import '../features/home/presentation/views/home_screen.dart';
import '../features/notifications/presentation/views/notifications_screen.dart';
import '../features/onboarding/presentation/views/onboarding_goals_screen.dart';
import '../features/onboarding/presentation/views/onboarding_intro_screen.dart';
import '../features/onboarding/presentation/views/smart_plan_screen.dart';
import '../features/profile/presentation/views/edit_profile_screen.dart';
import '../features/profile/presentation/views/settings_screen.dart';
import '../features/proof/presentation/views/proof_screen.dart';
import '../features/progress/presentation/views/achievements_screen.dart';
import '../features/progress/presentation/views/analytics_screen.dart';
import '../features/reflections/presentation/views/daily_review_screen.dart';
import '../features/reflections/presentation/views/mood_checkin_screen.dart';
import '../features/splash/presentation/views/splash_screen.dart';
import '../features/tasks/presentation/views/add_task_screen.dart';
import '../features/tasks/presentation/views/task_details_screen.dart';
import '../features/tasks/presentation/views/tasks_screen.dart';
import 'main_shell.dart';

/// Builds the go_router configuration. The auth view model guards the routes:
/// signed-out users only see the auth screens, signed-in users skip them.
class AppRouter {
  AppRouter(this._auth);

  final AuthViewModel _auth;

  static const List<String> _publicRoutes = <String>[
    '/onboarding-intro',
    '/welcome',
    '/login',
    '/signup',
    '/forgot-password',
  ];

  final GlobalKey<NavigatorState> _rootKey = GlobalKey<NavigatorState>();


  late final GoRouter router = GoRouter(
    navigatorKey: _rootKey,
    initialLocation: '/splash',
    refreshListenable: _auth,
    redirect: (BuildContext context, GoRouterState state) {
      final bool loggedIn = _auth.isAuthenticated;
      final String location = state.matchedLocation;
      final bool isPublic = _publicRoutes.contains(location);

      // The splash screen decides where to go when its animation ends.
      if (location == '/splash') return null;
      if (!loggedIn && !isPublic) return '/welcome';
      if (loggedIn && isPublic) return '/onboarding';
      return null;
    },
    routes: <RouteBase>[
      GoRoute(path: '/splash', builder: (_, __) => const SplashScreen()),
      GoRoute(path: '/onboarding-intro', builder: (_, __) => const OnboardingIntroScreen()),
      GoRoute(path: '/welcome', builder: (_, __) => const WelcomeScreen()),
      GoRoute(path: '/login', builder: (_, __) => const LoginScreen()),
      GoRoute(path: '/signup', builder: (_, __) => const SignupScreen()),
      GoRoute(path: '/forgot-password', builder: (_, __) => const ForgotPasswordScreen()),
      GoRoute(path: '/onboarding', builder: (_, __) => const OnboardingGoalsScreen()),
      GoRoute(path: '/plan', builder: (_, __) => const SmartPlanScreen()),
      GoRoute(path: '/mood', builder: (_, __) => const MoodCheckinScreen()),
      GoRoute(path: '/review', builder: (_, __) => const DailyReviewScreen()),
      GoRoute(path: '/help', builder: (_, __) => const PrivacyHelpScreen()),
      GoRoute(path: '/notifications', builder: (_, __) => const NotificationsScreen()),
      GoRoute(path: '/proof', builder: (_, __) => const ProofScreen()),
      GoRoute(path: '/analytics', builder: (_, __) => const AnalyticsScreen()),
      GoRoute(path: '/achievements', builder: (_, __) => const AchievementsScreen()),
      GoRoute(path: '/profile/edit', builder: (_, __) => const EditProfileScreen()),
      GoRoute(path: '/habits/add', builder: (_, __) => const AddHabitScreen()),
      GoRoute(path: '/habits/suggestions', builder: (_, __) => const HabitSuggestionsScreen()),
      GoRoute(
        path: '/habits/:id',
        builder: (_, GoRouterState state) => HabitDetailsScreen(habitId: state.pathParameters['id']!),
      ),
      GoRoute(path: '/tasks/add', builder: (_, __) => const AddTaskScreen()),
      GoRoute(
        path: '/tasks/:id',
        builder: (_, GoRouterState state) => TaskDetailsScreen(taskId: state.pathParameters['id']!),
      ),
      GoRoute(path: '/focus/history', builder: (_, __) => const FocusHistoryScreen()),
      GoRoute(
        path: '/focus/complete/:minutes',
        builder: (_, GoRouterState state) => FocusCompleteScreen(
          minutes: int.tryParse(state.pathParameters['minutes'] ?? '25') ?? 25,
        ),
      ),
      StatefulShellRoute.indexedStack(
        builder: (_, __, StatefulNavigationShell shell) => MainShell(navigationShell: shell),
        branches: <StatefulShellBranch>[
          StatefulShellBranch(routes: <RouteBase>[
            GoRoute(path: '/home', builder: (_, __) => const HomeScreen()),
          ]),
          StatefulShellBranch(routes: <RouteBase>[
            GoRoute(path: '/tasks', builder: (_, __) => const TasksScreen()),
          ]),
          StatefulShellBranch(routes: <RouteBase>[
            GoRoute(path: '/focus', builder: (_, __) => const FocusScreen()),
          ]),
          StatefulShellBranch(routes: <RouteBase>[
            GoRoute(path: '/coach', builder: (_, __) => const CoachScreen()),
          ]),
          StatefulShellBranch(routes: <RouteBase>[
            GoRoute(path: '/settings', builder: (_, __) => const SettingsScreen()),
          ]),
        ],
      ),
    ],
  );
}
