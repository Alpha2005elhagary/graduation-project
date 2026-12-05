import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:ma3ak_flutter/core/routing/app_router.dart';
import 'package:ma3ak_flutter/data/repositories/ai_coach_repository_impl.dart';
import 'package:ma3ak_flutter/data/repositories/app_state_repository_impl.dart';
import 'package:ma3ak_flutter/domain/repositories/app_state_repository.dart';
import 'package:ma3ak_flutter/main.dart';
import 'package:ma3ak_flutter/presentation/viewmodels/app_state_view_model.dart';

/// Guards the phone layouts: every main screen must lay out without a
/// RenderFlex overflow at small widths.
void main() {
  setUpAll(() => initializeDateFormatting());

  const routes = <String>[
    '/dashboard',
    '/habits',
    '/tasks',
    '/coach',
    '/settings',
    '/profile',
    '/reflections',
    '/auth',
    '/welcome',
    '/profiling',
  ];

  for (final width in <double>[360, 420]) {
    for (final route in routes) {
      testWidgets('$route fits ${width.toInt()}px wide', (tester) async {
        SharedPreferences.setMockInitialValues(<String, Object>{});
        final prefs = await SharedPreferences.getInstance();
        final repository = AppStateRepositoryImpl(prefs);
        final vm = AppStateViewModel(repository, aiCoachRepository: AiCoachRepositoryImpl());
        await vm.init();

        await tester.binding.setSurfaceSize(Size(width, 800));
        addTearDown(() => tester.binding.setSurfaceSize(null));

        AppRouter.router.go(route);
        await tester.pumpWidget(
          MultiProvider(
            providers: [
              Provider<IAppStateRepository>.value(value: repository),
              ChangeNotifierProvider<AppStateViewModel>.value(value: vm),
            ],
            child: const Ma3akApp(),
          ),
        );
        await tester.pump();
        await tester.pump(const Duration(milliseconds: 400));

        expect(tester.takeException(), isNull);
      });
    }
  }
}
