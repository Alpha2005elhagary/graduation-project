import 'package:shared_preferences/shared_preferences.dart';

import '../core/config/app_config.dart';
import '../core/network/api_client.dart';
import '../core/storage/token_storage.dart';
import '../features/app_state/data/datasources/state_remote_data_source.dart';
import '../features/app_state/data/repositories/state_repository_impl.dart';
import '../features/app_state/domain/usecases/load_state_usecase.dart';
import '../features/app_state/domain/usecases/save_state_usecase.dart';
import '../features/app_state/presentation/viewmodels/app_state_view_model.dart';
import '../features/auth/data/datasources/auth_local_data_source.dart';
import '../features/auth/data/datasources/auth_remote_data_source.dart';
import '../features/auth/data/datasources/google_sign_in_service.dart';
import '../features/auth/data/repositories/auth_repository_impl.dart';
import '../features/auth/domain/repositories/auth_repository.dart';
import '../features/auth/domain/usecases/login_usecase.dart';
import '../features/auth/domain/usecases/logout_usecase.dart';
import '../features/auth/domain/usecases/register_usecase.dart';
import '../features/auth/domain/usecases/request_password_reset_usecase.dart';
import '../features/auth/domain/usecases/reset_password_usecase.dart';
import '../features/auth/domain/usecases/restore_session_usecase.dart';
import '../features/auth/domain/usecases/sign_in_with_google_usecase.dart';
import '../features/auth/presentation/viewmodels/auth_view_model.dart';
import '../features/coach/data/datasources/coach_remote_data_source.dart';
import '../features/coach/data/repositories/coach_repository_impl.dart';
import '../features/coach/domain/usecases/refresh_insight_usecase.dart';
import '../features/coach/domain/usecases/send_coach_message_usecase.dart';
import '../features/coach/domain/usecases/speak_coach_reply_usecase.dart';
import '../features/coach/presentation/viewmodels/coach_view_model.dart';
import '../features/focus/presentation/viewmodels/focus_view_model.dart';
import '../features/progress/presentation/viewmodels/analytics_view_model.dart';

/// Composition root. Everything is created once here, so the rest of the app
/// only depends on abstractions and view models.
class AppDependencies {
  AppDependencies._({
    required this.prefs,
    required this.api,
    required this.authRepository,
    required this.localCache,
    required this.stateRemote,
    required this.coachRemote,
    required this.accountKey,
  });

  factory AppDependencies.create(SharedPreferences prefs) {
    final ApiClient api = ApiClient(
      baseUrl: AppConfig.apiBaseUrl,
      backupBaseUrl: AppConfig.apiBackupBaseUrl,
    );
    final TokenStorage tokens = SharedPreferencesTokenStorage(prefs);
    final AuthLocalDataSource authLocal = AuthLocalDataSource(tokens, prefs);
    String accountKey() {
      final user = authLocal.readUser();
      if (user != null && user.id.trim().isNotEmpty) return user.id.trim();
      if (user != null && user.email.trim().isNotEmpty) return user.email.trim();
      return 'guest';
    }
    final LocalJsonCache cache = LocalJsonCache(prefs, accountKey: accountKey);
    final AuthRemoteDataSource authRemote = AuthRemoteDataSource(api);
    final AuthRepository authRepository = AuthRepositoryImpl(
      remote: authRemote,
      local: authLocal,
      google: const GoogleSignInService(),
    );

    api.tokenProvider = tokens.readAccessToken;
    api.onUnauthorized = authRepository.refreshSession;

    return AppDependencies._(
      prefs: prefs,
      api: api,
      authRepository: authRepository,
      localCache: cache,
      stateRemote: StateRemoteDataSource(api),
      coachRemote: CoachRemoteDataSource(api),
      accountKey: accountKey,
    );
  }

  final SharedPreferences prefs;
  final ApiClient api;
  final AuthRepository authRepository;
  final LocalJsonCache localCache;
  final StateRemoteDataSource stateRemote;
  final CoachRemoteDataSource coachRemote;
  final String Function() accountKey;

  AuthViewModel createAuthViewModel() => AuthViewModel(
        login: LoginUseCase(authRepository),
        register: RegisterUseCase(authRepository),
        logout: LogoutUseCase(authRepository),
        requestPasswordReset: RequestPasswordResetUseCase(authRepository),
        resetPassword: ResetPasswordUseCase(authRepository),
        restoreSession: RestoreSessionUseCase(authRepository),
        signInWithGoogle: SignInWithGoogleUseCase(authRepository),
      );

  AppStateViewModel createAppStateViewModel() {
    final StateRepositoryImpl repository = StateRepositoryImpl(remote: stateRemote, cache: localCache);
    return AppStateViewModel(
      loadState: LoadStateUseCase(repository),
      saveState: SaveStateUseCase(repository),
      isArabic: () => (prefs.getString('ma3ak_locale') ?? 'ar') == 'ar',
      readCached: repository.readCachedState,
    );
  }

  CoachViewModel createCoachViewModel(AppStateViewModel state) {
    final CoachRepositoryImpl repository = CoachRepositoryImpl(coachRemote);
    return CoachViewModel(
      sendMessage: SendCoachMessageUseCase(repository),
      refreshInsight: RefreshInsightUseCase(repository),
      speakReply: SpeakCoachReplyUseCase(repository),
      state: state,
      prefs: prefs,
      remote: coachRemote,
      accountKey: accountKey,
    );
  }

  FocusViewModel createFocusViewModel(AppStateViewModel state) => FocusViewModel(state);

  AnalyticsViewModel createAnalyticsViewModel(AppStateViewModel state) => AnalyticsViewModel(state);
}
