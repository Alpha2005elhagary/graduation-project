import 'package:flutter/foundation.dart';

import '../../../../core/network/api_client.dart';
import '../../../app_state/domain/entities/app_state.dart';
import '../../../app_state/presentation/viewmodels/app_state_view_model.dart';
import '../../domain/usecases/refresh_insight_usecase.dart';
import '../../domain/usecases/send_coach_message_usecase.dart';

/// View model for the AI coach chat and the home insight card.
class CoachViewModel extends ChangeNotifier {
  CoachViewModel({
    required SendCoachMessageUseCase sendMessage,
    required RefreshInsightUseCase refreshInsight,
    required AppStateViewModel state,
  })  : _sendMessage = sendMessage,
        _refreshInsight = refreshInsight,
        _state = state;

  final SendCoachMessageUseCase _sendMessage;
  final RefreshInsightUseCase _refreshInsight;
  final AppStateViewModel _state;

  bool _sending = false;
  bool _refreshingInsight = false;
  String? _error;

  bool get sending => _sending;
  bool get refreshingInsight => _refreshingInsight;
  String? get error => _error;

  /// Sends the user's text to the coach, then stores both messages.
  Future<void> send(String text, {required String lang}) async {
    final String content = text.trim();
    if (content.isEmpty || _sending) return;
    _sending = true;
    _error = null;
    final DateTime now = DateTime.now();
    final ChatMessage userMessage = ChatMessage(
      id: 'msg_u_${now.microsecondsSinceEpoch}',
      role: 'user',
      content: content,
      timestamp: now.toIso8601String(),
    );
    _state.addMessage(userMessage);
    notifyListeners();

    try {
      final String reply = await _sendMessage(
        messages: <ChatMessage>[..._state.state.messages],
        habits: _state.state.activeHabits,
        userName: _state.state.displayName,
        lang: lang,
        profileText: _state.state.userProfileText,
      );
      _state.addMessage(ChatMessage(
        id: 'msg_a_${DateTime.now().microsecondsSinceEpoch}',
        role: 'assistant',
        content: reply.trim().isEmpty ? '...' : reply.trim(),
        timestamp: DateTime.now().toIso8601String(),
      ));
    } on ApiException catch (e) {
      _error = e.message;
    } catch (_) {
      _error = 'Could not reach the coach.';
    } finally {
      _sending = false;
      notifyListeners();
    }
  }

  /// Asks the server for a fresh relapse-risk insight for the home card.
  Future<void> refreshInsight({required String lang}) async {
    if (_refreshingInsight) return;
    _refreshingInsight = true;
    _error = null;
    notifyListeners();
    try {
      final AIInsight insight = await _refreshInsight(
        habits: _state.state.activeHabits,
        lang: lang,
        profileText: _state.state.userProfileText,
      );
      _state.setInsight(insight);
    } on ApiException catch (e) {
      _error = e.message;
    } catch (_) {
      _error = 'Could not refresh the analysis.';
    } finally {
      _refreshingInsight = false;
      notifyListeners();
    }
  }
}
