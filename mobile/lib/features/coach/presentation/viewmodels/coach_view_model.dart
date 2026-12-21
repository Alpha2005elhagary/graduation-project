import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../../../core/audio/coach_speech.dart';
import '../../../../core/network/api_client.dart';
import '../../../app_state/domain/entities/app_state.dart';
import '../../../app_state/presentation/viewmodels/app_state_view_model.dart';
import '../../data/datasources/coach_remote_data_source.dart';
import '../../domain/coach_voices.dart';
import '../../domain/usecases/refresh_insight_usecase.dart';
import '../../domain/usecases/send_coach_message_usecase.dart';
import '../../domain/usecases/speak_coach_reply_usecase.dart';

/// View model for the AI coach chat, voice selection, transcription and the home insight card.
class CoachViewModel extends ChangeNotifier {
  CoachViewModel({
    required SendCoachMessageUseCase sendMessage,
    required RefreshInsightUseCase refreshInsight,
    required SpeakCoachReplyUseCase speakReply,
    required AppStateViewModel state,
    SharedPreferences? prefs,
    CoachRemoteDataSource? remote,
    String Function()? accountKey,
  })  : _sendMessage = sendMessage,
        _refreshInsight = refreshInsight,
        _speakReply = speakReply,
        _state = state,
        _prefs = prefs,
        _remote = remote,
        _accountKey = accountKey {
    final String? saved = prefs?.getString(_voiceKeyScoped);
    if (saved != null && kCoachVoices.any((CoachVoice v) => v.id == saved)) {
      _voiceId = saved;
    }
    final String? savedModel = prefs?.getString(_aiModelKeyScoped);
    if (savedModel != null && kAiModelOptions.any((AiModelOption m) => m.id == savedModel)) {
      _aiModel = savedModel;
    }
  }

  static const String _voiceKey = 'ma3ak_coach_voice_id';
  static const String _aiModelKey = 'ma3ak_ai_model';
  final String Function()? _accountKey;

  String get _accountSuffix {
    final String raw = (_accountKey?.call() ?? '').trim().toLowerCase();
    return raw.isEmpty ? 'default' : raw.replaceAll(RegExp(r'[^a-z0-9@._+-]'), '_');
  }

  String get _voiceKeyScoped => '${_voiceKey}_$_accountSuffix';
  String get _aiModelKeyScoped => '${_aiModelKey}_$_accountSuffix';

  final SendCoachMessageUseCase _sendMessage;
  final RefreshInsightUseCase _refreshInsight;
  final SpeakCoachReplyUseCase _speakReply;
  final AppStateViewModel _state;
  final SharedPreferences? _prefs;
  final CoachRemoteDataSource? _remote;

  bool _sending = false;
  bool _refreshingInsight = false;
  bool _autoSpeak = true;
  bool _speaking = false;
  bool _transcribing = false;
  int _speakSession = 0;
  String _voiceId = kCoachVoices.first.id;
  String _aiModel = kAiModelOptions.first.id;
  String? _error;
  String? _streamingReply;

  bool get sending => _sending;
  String? get streamingReply => _streamingReply;
  bool get refreshingInsight => _refreshingInsight;
  bool get autoSpeak => _autoSpeak;
  bool get speaking => _speaking;
  bool get transcribing => _transcribing;
  String get voiceId => _voiceId;
  String get aiModel => _aiModel;
  String? get error => _error;

  CoachVoice get voice =>
      kCoachVoices.firstWhere((CoachVoice v) => v.id == _voiceId, orElse: () => kCoachVoices.first);

  Future<void> setVoiceId(String id) async {
    if (!kCoachVoices.any((CoachVoice v) => v.id == id)) return;
    _voiceId = id;
    notifyListeners();
    await _prefs?.setString(_voiceKeyScoped, id);
  }

  Future<void> setAiModel(String id) async {
    if (!kAiModelOptions.any((AiModelOption m) => m.id == id)) return;
    _aiModel = id;
    notifyListeners();
    await _prefs?.setString(_aiModelKeyScoped, id);
  }

  void toggleAutoSpeak() {
    _autoSpeak = !_autoSpeak;
    if (!_autoSpeak) {
      _speakSession++;
      _speaking = false;
      CoachSpeech.stop();
    }
    notifyListeners();
  }

  /// Synthesizes the reply on the server with the selected voice and plays it aloud.
  ///
  /// The reply streams from `/api/coach/tts-stream` as raw PCM audio. Audio is
  /// played in small batches as soon as it arrives, so the first sound starts
  /// quickly. If streaming fails, it falls back to short sentence fragments.
  Future<void> speak(String text, {required String lang, String? voiceId}) async {
    final String content = text.trim();
    if (content.isEmpty) return;
    final int session = ++_speakSession;
    _speaking = true;
    notifyListeners();
    unawaited(CoachSpeech.stop());
    final String id = voiceId ?? _voiceId;
    bool startedAudio = false;
    try {
      if (_remote != null) {
        final BytesBuilder pcm = BytesBuilder(copy: false);
        int sampleRate = 24000;
        bool sawPcm = false;
        try {
          await for (final Map<String, dynamic> evt
              in _remote.ttsStream(text: content, lang: lang, voiceId: id)) {
            if (session != _speakSession) return;
            final dynamic sr = evt['sampleRate'];
            if (sr is num && sr > 0) sampleRate = sr.toInt();
            final String chunk = (evt['chunk'] ?? '').toString();
            if (chunk.isNotEmpty) {
              try {
                pcm.add(base64Decode(chunk));
              } catch (_) {
                // Ignore a malformed audio chunk.
              }
              sawPcm = true;
              // First batch is short (0.5s) for a fast start; later ones are longer.
              final int threshold = startedAudio ? 144000 : 24000;
              if (pcm.length >= threshold) {
                final Uint8List wav = _pcmToWav(pcm.takeBytes(), sampleRate);
                startedAudio = true;
                if (session != _speakSession) return;
                await CoachSpeech.playBytes(wav, mimeType: 'audio/wav');
              }
            }
            final String inline = (evt['audioBase64'] ?? '').toString();
            if (inline.isNotEmpty && !startedAudio && !sawPcm) {
              final String mime = (evt['mimeType'] ?? 'audio/wav').toString();
              if (session != _speakSession) return;
              startedAudio = true;
              await CoachSpeech.playAndWait(inline, mimeType: mime);
            }
          }
        } catch (_) {
          // Stream failed; fall back below when nothing has played yet.
        }
        if (session != _speakSession) return;
        if (pcm.length > 0) {
          final Uint8List wav = _pcmToWav(pcm.takeBytes(), sampleRate);
          startedAudio = true;
          await CoachSpeech.playBytes(wav, mimeType: 'audio/wav');
        }
        if (startedAudio) return;
      }

      // Fallback: split into short fragments and synthesize each one.
      final List<String> parts = _splitForSpeech(content);
      Future<Map<String, dynamic>> synth(String part) => _speakReply(
            text: part,
            lang: lang,
            voiceId: id,
          );
      Future<Map<String, dynamic>>? next;
      for (int i = 0; i < parts.length; i++) {
        if (session != _speakSession) return;
        final Map<String, dynamic> data = await (next ?? synth(parts[i]));
        next = null;
        if (session != _speakSession) return;
        if (i + 1 < parts.length) {
          next = synth(parts[i + 1]);
        }
        final String audio = (data['audioBase64'] ?? '').toString();
        final String mime = (data['mimeType'] ?? 'audio/mpeg').toString();
        if (audio.isNotEmpty) {
          if (session != _speakSession) return;
          await CoachSpeech.playAndWait(audio, mimeType: mime);
        } else {
          _error = (data['error'] ?? '').toString().isEmpty
              ? null
              : (data['error'] ?? '').toString();
        }
      }
    } catch (_) {
      // Speech is optional; never surface an error for it.
    } finally {
      if (session == _speakSession) {
        _speaking = false;
        notifyListeners();
      }
    }
  }

  /// Wraps raw 16-bit mono PCM samples in a WAV header for the audio player.
  static Uint8List _pcmToWav(Uint8List pcm, int sampleRate) {
    final int dataLen = pcm.length;
    final ByteData header = ByteData(44);
    void ascii(int offset, String text) {
      for (int i = 0; i < text.length; i++) {
        header.setUint8(offset + i, text.codeUnitAt(i));
      }
    }

    ascii(0, 'RIFF');
    header.setUint32(4, 36 + dataLen, Endian.little);
    ascii(8, 'WAVE');
    ascii(12, 'fmt ');
    header.setUint32(16, 16, Endian.little);
    header.setUint16(20, 1, Endian.little);
    header.setUint16(22, 1, Endian.little);
    header.setUint32(24, sampleRate, Endian.little);
    header.setUint32(28, sampleRate * 2, Endian.little);
    header.setUint16(32, 2, Endian.little);
    header.setUint16(34, 16, Endian.little);
    ascii(36, 'data');
    header.setUint32(40, dataLen, Endian.little);
    final BytesBuilder builder = BytesBuilder(copy: false);
    builder.add(header.buffer.asUint8List());
    builder.add(pcm);
    return builder.toBytes();
  }

  /// Splits a reply into short sentence fragments for fast speech playback.
  static List<String> _splitForSpeech(String text) {
    final List<String> sentences = <String>[];
    for (final String line in text.split(RegExp(r'\n+'))) {
      final String trimmed = line.trim();
      if (trimmed.isEmpty) continue;
      for (final RegExpMatch m in RegExp(r'[^.!?؟…:؛]+[.!?؟…:؛]*').allMatches(trimmed)) {
        final String sentence = m.group(0)?.trim() ?? '';
        if (sentence.isNotEmpty) sentences.add(sentence);
      }
    }
    if (sentences.isEmpty) return <String>[text];
    final List<String> chunks = <String>[];
    StringBuffer current = StringBuffer();
    for (final String sentence in sentences) {
      if (current.isNotEmpty && current.length + 1 + sentence.length > 180) {
        chunks.add(current.toString().trim());
        current = StringBuffer();
      }
      if (current.isNotEmpty) current.write(' ');
      current.write(sentence);
      if (current.length >= 60) {
        chunks.add(current.toString().trim());
        current = StringBuffer();
      }
    }
    if (current.isNotEmpty) chunks.add(current.toString().trim());
    return chunks.isEmpty ? <String>[text] : chunks;
  }

  /// Sends recorded audio to `/api/coach/transcribe` and returns the transcript.
  Future<String> transcribe({
    required String audioBase64,
    required String mimeType,
    required String lang,
  }) async {
    if (_remote == null || audioBase64.isEmpty) return '';
    _transcribing = true;
    _error = null;
    notifyListeners();
    try {
      return await _remote.transcribe(
        audioBase64: audioBase64,
        mimeType: mimeType,
        lang: lang,
      );
    } on ApiException catch (e) {
      _error = e.message;
      return '';
    } catch (_) {
      _error = 'Could not transcribe the recording.';
      return '';
    } finally {
      _transcribing = false;
      notifyListeners();
    }
  }

  @override
  void dispose() {
    CoachSpeech.stop();
    super.dispose();
  }

  /// Reads one coach reply, updating [_streamingReply] as partial text arrives.
  Future<Map<String, dynamic>> _collectStream({
    required List<ChatMessage> messages,
    required List<Habit> habits,
    required List<TaskItem> tasks,
    required String userName,
    required String lang,
    String? profileText,
    bool allowTools = true,
    List<Map<String, dynamic>>? toolExchange,
    String? preferredModel,
    Map<String, dynamic>? coachProfile,
    List<String>? learnedFacts,
  }) async {
    Map<String, dynamic> last = <String, dynamic>{};
    await for (final Map<String, dynamic> evt in _sendMessage.callStream(
      messages: messages,
      habits: habits,
      tasks: tasks,
      userName: userName,
      lang: lang,
      profileText: profileText,
      allowTools: allowTools,
      toolExchange: toolExchange,
      preferredModel: preferredModel,
      coachProfile: coachProfile,
      learnedFacts: learnedFacts,
    )) {
      final String partial = (evt['partial'] ?? '').toString();
      if (partial.isNotEmpty) {
        _streamingReply = partial;
        notifyListeners();
      }
      last = evt;
    }
    if (last.isEmpty && _streamingReply != null && _streamingReply!.isNotEmpty) {
      last = <String, dynamic>{'reply': _streamingReply};
    }
    return last;
  }

  /// Sends the user's text to the coach, executes any returned tool calls locally,
  /// asks for a final confirmation, then stores both messages.
  Future<void> send(String text, {required String lang}) async {
    final String content = text.trim();
    if (content.isEmpty || _sending) return;
    _sending = true;
    _error = null;
    _streamingReply = null;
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
      // Plain chat streams token by token so the reply appears before it is
      // finished. Action requests fall back to a single JSON response.
      final Map<String, dynamic> first = await _collectStream(
        messages: _state.state.messages.length > 20
            ? _state.state.messages.sublist(_state.state.messages.length - 20)
            : <ChatMessage>[..._state.state.messages],
        habits: _state.state.activeHabits,
        tasks: _state.state.tasks,
        userName: _state.state.displayName,
        lang: lang,
        profileText: _state.state.userProfileText,
        preferredModel: _aiModel,
        coachProfile: _parseCoachProfile(_state.state.coachProfileJson),
        learnedFacts: _state.state.learnedFacts,
      );
      String reply = (first['reply'] ?? _streamingReply ?? '').toString().trim();
      final List<Map<String, dynamic>> exchange = <Map<String, dynamic>>[];
      final List<String> executedLabels = <String>[];
      final dynamic rawCalls = first['toolCalls'];
      // Only ask the model for a confirmation round when it is needed: an empty
      // reply or a tool that failed. A normal tool reply is already complete,
      // so skipping that round saves one full AI request.
      bool needsFollowUp = reply.isEmpty;
      if (rawCalls is List) {
        for (final dynamic raw in rawCalls) {
          if (raw is! Map) continue;
          final String name = (raw['name'] ?? '').toString();
          if (name.isEmpty) continue;
          final Map<String, dynamic> args = raw['args'] is Map
              ? Map<String, dynamic>.from(raw['args'] as Map)
              : <String, dynamic>{};
          final Map<String, dynamic> output = _executeTool(name, args, lang, executedLabels);
          if (output['ok'] == false ||
              output['alreadyExists'] == true ||
              output['ambiguous'] == true) {
            needsFollowUp = true;
          }
          exchange.add(<String, dynamic>{'name': name, 'args': args, 'response': output});
        }
      }
      if (exchange.isNotEmpty && needsFollowUp) {
        _streamingReply = null;
        notifyListeners();
        try {
          final Map<String, dynamic> followUp = await _collectStream(
            messages: _state.state.messages.length > 20
                ? _state.state.messages.sublist(_state.state.messages.length - 20)
                : <ChatMessage>[..._state.state.messages],
            habits: _state.state.activeHabits,
            tasks: _state.state.tasks,
            userName: _state.state.displayName,
            lang: lang,
            profileText: _state.state.userProfileText,
            allowTools: false,
            toolExchange: exchange,
            preferredModel: _aiModel,
            coachProfile: _parseCoachProfile(_state.state.coachProfileJson),
            learnedFacts: _state.state.learnedFacts,
          );
          final String followUpReply = (followUp['reply'] ?? _streamingReply ?? '').toString().trim();
          if (followUpReply.isNotEmpty) reply = followUpReply;
        } catch (_) {
          // Keep the first reply or the deterministic confirmation below.
        }
      }
      if (reply.isEmpty && executedLabels.isNotEmpty) {
        reply = lang == 'en'
            ? 'Done: ${executedLabels.join(', ')}.'
            : 'تم التنفيذ: ${executedLabels.join('، ')}.';
      }
      final String replyText = reply.trim().isEmpty ? '...' : reply.trim();
      _streamingReply = null;
      _state.addMessage(ChatMessage(
        id: 'msg_a_${DateTime.now().microsecondsSinceEpoch}',
        role: 'assistant',
        content: replyText,
        timestamp: DateTime.now().toIso8601String(),
      ));
      _sending = false;
      notifyListeners();
      // Start speech right away; persist the conversation in parallel.
      if (_autoSpeak) {
        unawaited(speak(replyText, lang: lang));
      }
      await _state.flush();
    } on ApiException catch (e) {
      _streamingReply = null;
      _error = e.message;
    } catch (_) {
      _streamingReply = null;
      _error = 'Could not reach the coach.';
    } finally {
      _streamingReply = null;
      _sending = false;
      notifyListeners();
    }
  }

  static Map<String, dynamic>? _parseCoachProfile(String? json) {
    if (json == null || json.trim().isEmpty) return null;
    try {
      final dynamic parsed = jsonDecode(json);
      if (parsed is Map<String, dynamic>) return parsed;
      if (parsed is Map) return Map<String, dynamic>.from(parsed);
    } catch (_) {
      // Ignore malformed profile JSON.
    }
    return null;
  }

  Map<String, dynamic> _executeTool(
    String name,
    Map<String, dynamic> args,
    String lang,
    List<String> labels,
  ) {
    final bool ar = lang != 'en';
    String pick(String arKey, String enKey, List<String> fallbacks) {
      for (final String key in <String>[arKey, enKey, ...fallbacks]) {
        final String value = (args[key] ?? '').toString().trim();
        if (value.isNotEmpty) return value;
      }
      return '';
    }

    try {
      switch (name) {
        case 'create_task':
          final String titleAr = pick('title_ar', 'title_en', <String>['title']);
          final String titleEn = pick('title_en', 'title_ar', <String>['title']);
          if (titleAr.isEmpty) return <String, dynamic>{'ok': false, 'error': 'missing_title'};
          _state.addTask(
            title: ar ? titleAr : (titleEn.isEmpty ? titleAr : titleEn),
            priority: (args['priority'] ?? 'medium').toString(),
            scheduledTime: (args['scheduled_time'] ?? args['dueTime'])?.toString(),
            durationMinutes: (args['duration_minutes'] is num)
                ? (args['duration_minutes'] as num).toInt()
                : 25,
          );
          labels.add(ar ? 'إضافة مهمة: $titleAr' : 'Task added: $titleEn');
          return <String, dynamic>{'ok': true, 'title': titleAr};
        case 'create_habit':
          final String titleAr = pick('title_ar', 'title_en', <String>['title', 'name']);
          final String titleEn = pick('title_en', 'title_ar', <String>['title', 'name']);
          if (titleAr.isEmpty) return <String, dynamic>{'ok': false, 'error': 'missing_title'};
          final bool added = _state.addHabit(
            nameAr: titleAr,
            nameEn: titleEn,
            category: (args['category'] ?? 'health').toString(),
            type: (args['type'] ?? 'build').toString(),
          );
          if (!added) return <String, dynamic>{'ok': false, 'alreadyExists': true};
          labels.add(ar ? 'إضافة عادة: $titleAr' : 'Habit added: $titleEn');
          return <String, dynamic>{'ok': true, 'title': titleAr};
        case 'complete_habit':
          final String target = pick('habitName', 'habit_name', <String>['name']).toLowerCase();
          final Habit? habit = _findHabit(target);
          if (habit == null) return <String, dynamic>{'ok': false, 'error': 'habit_not_found'};
          _state.checkIn(habit.id, 'succeeded');
          labels.add(ar ? 'تسجيل إنجاز: ${habit.nameAr}' : 'Habit completed: ${habit.nameEn}');
          return <String, dynamic>{'ok': true, 'habit': habit.nameAr};
        case 'delete_habit':
          final String target = pick('habitName', 'habit_name', <String>['name']).toLowerCase();
          final Habit? habit = _findHabit(target);
          if (habit == null) return <String, dynamic>{'ok': false, 'error': 'habit_not_found'};
          _state.deleteHabit(habit.id);
          labels.add(ar ? 'حذف عادة: ${habit.nameAr}' : 'Habit deleted: ${habit.nameEn}');
          return <String, dynamic>{'ok': true, 'habit': habit.nameAr};
        case 'rename_habit':
          final String target = pick('habitName', 'habit_name', <String>['name']).toLowerCase();
          final Habit? habit = _findHabit(target);
          final String newAr = pick('new_title_ar', 'new_title_en', <String>[]);
          final String newEn = pick('new_title_en', 'new_title_ar', <String>[]);
          if (habit == null || newAr.isEmpty) {
            return <String, dynamic>{'ok': false, 'error': 'habit_not_found'};
          }
          _state.renameHabit(habit.id, nameAr: newAr, nameEn: newEn);
          labels.add(ar ? 'تعديل اسم العادة: $newAr' : 'Habit renamed: $newEn');
          return <String, dynamic>{'ok': true, 'renamed': true, 'title': newAr};
        case 'delete_task':
          final String target = pick('taskTitle', 'task_title', <String>['title', 'taskName']).toLowerCase();
          final TaskItem? task = _findTask(target);
          if (task == null) return <String, dynamic>{'ok': false, 'error': 'task_not_found'};
          _state.deleteTask(task.id);
          labels.add(ar ? 'حذف مهمة: ${task.titleAr}' : 'Task deleted: ${task.titleEn}');
          return <String, dynamic>{'ok': true, 'task': task.titleAr};
        case 'update_task_time':
          final String target = pick('taskName', 'task_title', <String>['title', 'taskTitle']).toLowerCase();
          final TaskItem? task = _findTask(target);
          if (task == null) return <String, dynamic>{'ok': false, 'error': 'task_not_found'};
          final String? time = args.containsKey('scheduled_time')
              ? (args['scheduled_time'] ?? '').toString().trim()
              : null;
          final int? duration = args['duration_minutes'] is num
              ? (args['duration_minutes'] as num).toInt()
              : null;
          _state.updateTask(
            task.id,
            scheduledTime: time,
            clearScheduledTime: time != null && time.isEmpty,
            durationMinutes: duration,
          );
          labels.add(ar ? 'تعديل وقت المهمة: ${task.titleAr}' : 'Task time updated: ${task.titleEn}');
          return <String, dynamic>{'ok': true, 'updatedTime': true};
        case 'propose_habit':
          return <String, dynamic>{'ok': true, 'proposed': false, 'note': 'proposal_not_supported_in_mobile'};
        case 'save_user_preference':
          return <String, dynamic>{'ok': true};
        default:
          return <String, dynamic>{'ok': false, 'error': 'unknown_tool'};
      }
    } catch (e) {
      return <String, dynamic>{'ok': false, 'error': e.toString()};
    }
  }

  Habit? _findHabit(String query) {
    if (query.isEmpty) return null;
    for (final Habit h in _state.state.habits) {
      final String ar = h.nameAr.toLowerCase();
      final String en = h.nameEn.toLowerCase();
      if (ar.contains(query) || en.contains(query) || query.contains(ar) || query.contains(en)) {
        return h;
      }
    }
    return null;
  }

  TaskItem? _findTask(String query) {
    if (query.isEmpty) return null;
    for (final TaskItem t in _state.state.tasks) {
      final String ar = t.titleAr.toLowerCase();
      final String en = t.titleEn.toLowerCase();
      if (ar.contains(query) || en.contains(query) || query.contains(ar) || query.contains(en)) {
        return t;
      }
    }
    return null;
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
