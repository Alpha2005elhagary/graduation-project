import 'dart:async';

import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'app/app.dart';
import 'app/dependencies.dart';
import 'features/app_state/presentation/viewmodels/app_state_view_model.dart';
import 'features/auth/domain/entities/auth_session.dart';
import 'features/auth/presentation/viewmodels/auth_view_model.dart';
import 'superwall_setup.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  configureSuperwall();
  final SharedPreferences prefs = await SharedPreferences.getInstance();
  final AppDependencies dependencies = AppDependencies.create(prefs);

  final AuthViewModel auth = dependencies.createAuthViewModel();
  await auth.restore();

  final AppStateViewModel state = dependencies.createAppStateViewModel();
  if (auth.isAuthenticated) {
    unawaited(state.load().then((_) {
      final AuthUser? user = auth.user;
      if (user != null && state.state.userFirstName.trim().isEmpty) {
        state.greet(AuthIdentity(
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
        ));
      }
    }));
  }

  runApp(Ma3akApp(
    dependencies: dependencies,
    authViewModel: auth,
    stateViewModel: state,
  ));
}
