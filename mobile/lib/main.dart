import 'package:flutter/material.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'core/routing/app_router.dart';
import 'core/theme/app_theme.dart';
import 'data/repositories/app_state_repository_impl.dart';
import 'data/repositories/ai_coach_repository_impl.dart';
import 'domain/repositories/app_state_repository.dart';
import 'presentation/viewmodels/app_state_view_model.dart';
import 'domain/entities/entities.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await initializeDateFormatting();
  final prefs = await SharedPreferences.getInstance();
  final repository = AppStateRepositoryImpl(prefs);
  final aiCoachRepository = AiCoachRepositoryImpl();
  final viewModel = AppStateViewModel(repository, aiCoachRepository: aiCoachRepository);
  await viewModel.init();
  viewModel.startNotificationScheduler();

  runApp(
    MultiProvider(
      providers: [
        Provider<IAppStateRepository>.value(value: repository),
        ChangeNotifierProvider<AppStateViewModel>.value(value: viewModel),
      ],
      child: const Ma3akApp(),
    ),
  );
}

class Ma3akApp extends StatelessWidget {
  const Ma3akApp({super.key});

  @override
  Widget build(BuildContext context) {
    final vm = context.watch<AppStateViewModel>();
    final isDark = vm.theme == AppThemeMode.dark;
    return MaterialApp.router(
      title: 'معاك',
      debugShowCheckedModeBanner: false,
      theme: AppTheme.light(),
      darkTheme: AppTheme.dark(),
      themeMode: isDark ? ThemeMode.dark : ThemeMode.light,
      routerConfig: AppRouter.router,
      builder: (context, child) => ThemeCrossFade(
        dark: isDark,
        child: child ?? const SizedBox.shrink(),
      ),
    );
  }
}
