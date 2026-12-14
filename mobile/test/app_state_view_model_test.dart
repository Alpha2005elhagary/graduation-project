import 'package:flutter_test/flutter_test.dart';
import 'package:ma3ak_mobile/features/app_state/domain/entities/app_state.dart';
import 'package:ma3ak_mobile/features/app_state/domain/repositories/state_repository.dart';
import 'package:ma3ak_mobile/features/app_state/domain/usecases/load_state_usecase.dart';
import 'package:ma3ak_mobile/features/app_state/domain/usecases/save_state_usecase.dart';
import 'package:ma3ak_mobile/features/app_state/presentation/viewmodels/app_state_view_model.dart';

class _FakeStateRepository implements StateRepository {
  _FakeStateRepository(this.initial);

  final AppState? initial;
  final List<AppState> saved = <AppState>[];

  @override
  Future<AppState?> loadState() async => initial;

  @override
  Future<void> saveState(AppState state) async => saved.add(state);
}

void main() {
  late _FakeStateRepository repository;
  late AppStateViewModel viewModel;

  setUp(() {
    repository = _FakeStateRepository(null);
    viewModel = AppStateViewModel(
      loadState: LoadStateUseCase(repository),
      saveState: SaveStateUseCase(repository),
    );
  });

  test('addHabit rejects a repeated habit name', () {
    expect(viewModel.addHabit(nameAr: 'الرياضة', category: 'health'), isTrue);
    expect(viewModel.addHabit(nameAr: 'الرياضة', category: 'health'), isFalse);
    expect(viewModel.state.activeHabits.length, 1);
  });

  test('checkIn adds a streak day and a second call undoes it', () {
    viewModel.addHabit(nameAr: 'شرب الماء', category: 'health');
    final String id = viewModel.state.activeHabits.first.id;

    expect(viewModel.checkIn(id, 'succeeded'), 'succeeded');
    expect(viewModel.state.activeHabits.first.streakDays, 1);

    expect(viewModel.checkIn(id, 'succeeded'), 'succeeded');
    expect(viewModel.state.activeHabits.first.streakDays, 0);
    expect(viewModel.state.activeHabits.first.checkIns, isEmpty);
  });

  test('relapse resets the streak to zero', () {
    viewModel.addHabit(nameAr: 'القراءة', category: 'productivity');
    final String id = viewModel.state.activeHabits.first.id;
    viewModel.checkIn(id, 'succeeded');
    viewModel.checkIn(id, 'relapsed');
    expect(viewModel.state.activeHabits.first.streakDays, 0);
  });

  test('a new task is pending and toggleTask completes it', () {
    viewModel.addTask(title: 'مراجعة العرض');
    expect(viewModel.state.pendingTasks.length, 1);
    final String id = viewModel.state.tasks.first.id;
    viewModel.toggleTask(id);
    expect(viewModel.state.pendingTasks, isEmpty);
  });

  test('load uses the repository state and mutations are saved', () async {
    repository = _FakeStateRepository(const AppState(userFirstName: 'عمر'));
    viewModel = AppStateViewModel(
      loadState: LoadStateUseCase(repository),
      saveState: SaveStateUseCase(repository),
    );
    await viewModel.load();
    expect(viewModel.state.userFirstName, 'عمر');

    viewModel.addHabit(nameAr: 'المشي', category: 'social');
    await viewModel.flush();
    expect(repository.saved, isNotEmpty);
    expect(repository.saved.last.habits.length, 1);
  });

  test('rapid changes save one after another and never at the same time', () async {
    final _SlowStateRepository slow = _SlowStateRepository();
    viewModel = AppStateViewModel(
      loadState: LoadStateUseCase(slow),
      saveState: SaveStateUseCase(slow),
    );

    viewModel.addHabit(nameAr: 'الرياضة', category: 'health');
    viewModel.addHabit(nameAr: 'القراءة', category: 'productivity');
    viewModel.addTask(title: 'مراجعة');
    await viewModel.flush();

    expect(slow.maxInFlight, 1);
    expect(slow.saved.last.habits.length, 2);
    expect(slow.saved.last.tasks.length, 1);
  });
}

class _SlowStateRepository implements StateRepository {
  final List<AppState> saved = <AppState>[];
  int _inFlight = 0;
  int maxInFlight = 0;

  @override
  Future<AppState?> loadState() async => null;

  @override
  Future<void> saveState(AppState state) async {
    _inFlight += 1;
    if (_inFlight > maxInFlight) maxInFlight = _inFlight;
    await Future<void>.delayed(const Duration(milliseconds: 20));
    saved.add(state);
    _inFlight -= 1;
  }
}
