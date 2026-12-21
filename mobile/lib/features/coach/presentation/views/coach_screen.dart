import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:record/record.dart';
import 'package:provider/provider.dart';

import '../../../../app/main_shell.dart';
import '../../../../core/localization/app_strings.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/theme_view_model.dart';
import '../../../../core/widgets/app_widgets.dart';
import '../../domain/coach_voices.dart';
import '../../../app_state/domain/entities/app_state.dart';
import '../../../app_state/presentation/viewmodels/app_state_view_model.dart';
import '../viewmodels/coach_view_model.dart';

/// The AI coach chat: quick prompts, message bubbles and a composer.
class CoachScreen extends StatefulWidget {
  const CoachScreen({super.key});

  @override
  State<CoachScreen> createState() => _CoachScreenState();
}

class _CoachScreenState extends State<CoachScreen> {
  final TextEditingController _input = TextEditingController();
  final ScrollController _scroll = ScrollController();
  bool _voiceMode = false;
  bool _recording = false;
  bool _processingVoice = false;
  AudioRecorder? _recorder;

  @override
  void dispose() {
    _recorder?.dispose();
    _input.dispose();
    _scroll.dispose();
    super.dispose();
  }

  Future<void> _toggleRecording() async {
    if (_processingVoice) return;
    final bool arabic = context.read<ThemeViewModel>().isArabic;
    final String lang = arabic ? 'ar' : 'en';
    final CoachViewModel coach = context.read<CoachViewModel>();
    final AudioRecorder recorder = _recorder ??= AudioRecorder();

    if (_recording) {
      setState(() => _recording = false);
      try {
        final String? path = await recorder.stop();
        if (path == null) return;
        setState(() => _processingVoice = true);
        final List<int> bytes = await File(path).readAsBytes();
        final String transcript = await coach.transcribe(
          audioBase64: base64Encode(bytes),
          mimeType: 'audio/mp4',
          lang: lang,
        );
        if (!mounted) return;
        if (transcript.trim().isEmpty) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(
              content: Text(
                arabic
                    ? 'لم أتمكن من سماع الكلام. جرّب مرة أخرى بصوت أوضح.'
                    : 'Could not hear speech. Try again a bit clearer.',
              ),
            ),
          );
          return;
        }
        await _send(transcript);
      } catch (_) {
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(
              content: Text(
                arabic
                    ? 'تعذر تحويل الصوت إلى نص الآن.'
                    : 'Could not transcribe the audio now.',
              ),
            ),
          );
        }
      } finally {
        if (mounted) setState(() => _processingVoice = false);
      }
      return;
    }

    try {
      if (!await recorder.hasPermission()) {
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(
              content: Text(
                arabic
                    ? 'اسمح للتطبيق باستخدام الميكروفون من إعدادات الهاتف.'
                    : 'Allow microphone access from the phone settings.',
              ),
            ),
          );
        }
        return;
      }
      final String path = '${Directory.systemTemp.path}/ma3ak_coach_${DateTime.now().millisecondsSinceEpoch}.m4a';
      await recorder.start(
        const RecordConfig(encoder: AudioEncoder.aacLc, bitRate: 64000, sampleRate: 44100),
        path: path,
      );
      if (mounted) setState(() => _recording = true);
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              arabic
                  ? 'تعذر تشغيل الميكروفون. جرّب مرة أخرى.'
                  : 'Could not start the microphone. Try again.',
            ),
          ),
        );
      }
    }
  }

  Future<void> _send(String text) async {
    final bool arabic = context.read<ThemeViewModel>().isArabic;
    _input.clear();
    await context.read<CoachViewModel>().send(text, lang: arabic ? 'ar' : 'en');
    if (!mounted) return;
    await Future<void>.delayed(const Duration(milliseconds: 60));
    if (_scroll.hasClients) {
      _scroll.animateTo(
        _scroll.position.maxScrollExtent,
        duration: const Duration(milliseconds: 250),
        curve: Curves.easeOut,
      );
    }
  }

  Future<void> _showVoicePicker(BuildContext context, bool arabic) async {
    final CoachViewModel coach = context.read<CoachViewModel>();
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: context.colors.surfaceLowest,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (BuildContext sheetCtx) {
        return StatefulBuilder(
          builder: (BuildContext ctx, StateSetter setSheetState) {
            final Ma3akPalette sc = ctx.colors;
            return SafeArea(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(20, 16, 20, 20),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Text(
                      arabic ? 'أصوات المدرب' : 'Coach voices',
                      textDirection: arabic ? TextDirection.rtl : TextDirection.ltr,
                      style: Theme.of(ctx).textTheme.titleLarge,
                    ),
                    const SizedBox(height: 4),
                    Text(
                      arabic
                          ? 'كل الأصوات تستخدم أصوات Gemini المصرية الجديدة. اضغط استمع للمعاينة.'
                          : 'All voices use the new Egyptian Gemini voices. Tap Preview to listen.',
                      textDirection: arabic ? TextDirection.rtl : TextDirection.ltr,
                      softWrap: true,
                      style: Theme.of(ctx).textTheme.bodySmall?.copyWith(color: sc.onSurfaceVariant),
                    ),
                    const SizedBox(height: 12),
                    Flexible(
                      child: SingleChildScrollView(
                        child: Column(
                          children: <Widget>[
                            for (final CoachVoice voice in kCoachVoices)
                              Container(
                                margin: const EdgeInsets.only(bottom: 8),
                                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                                decoration: BoxDecoration(
                                  color: voice.id == coach.voiceId
                                      ? sc.secondaryContainer
                                      : sc.surfaceLow,
                                  borderRadius: BorderRadius.circular(16),
                                  border: Border.all(
                                    color: voice.id == coach.voiceId ? sc.primary : sc.outlineVariant,
                                  ),
                                ),
                                child: Row(
                                  children: <Widget>[
                                    Icon(
                                      voice.id == coach.voiceId
                                          ? Icons.check_circle_rounded
                                          : Icons.radio_button_unchecked_rounded,
                                      color: voice.id == coach.voiceId ? sc.primary : sc.outline,
                                      size: 20,
                                    ),
                                    const SizedBox(width: 10),
                                    Expanded(
                                      child: InkWell(
                                        onTap: () async {
                                          await coach.setVoiceId(voice.id);
                                          setSheetState(() {});
                                        },
                                        child: Column(
                                          crossAxisAlignment: CrossAxisAlignment.start,
                                          children: <Widget>[
                                            Text(
                                              arabic ? voice.nameAr : voice.nameEn,
                                              textDirection: arabic ? TextDirection.rtl : TextDirection.ltr,
                                              style: Theme.of(ctx).textTheme.titleSmall,
                                            ),
                                            Text(
                                              voice.gender == 'female'
                                                  ? (arabic ? 'صوت أنثوي' : 'Female voice')
                                                  : (arabic ? 'صوت ذكوري' : 'Male voice'),
                                              textDirection: arabic ? TextDirection.rtl : TextDirection.ltr,
                                              style: Theme.of(ctx).textTheme.bodySmall,
                                            ),
                                          ],
                                        ),
                                      ),
                                    ),
                                    TextButton.icon(
                                      onPressed: () => coach.speak(
                                        arabic
                                            ? 'أهلاً بيك، أنا مدربك في معاك ومستعد أساعدك.'
                                            : 'Hi, I am your MA3AK coach and I am here to help.',
                                        lang: arabic ? 'ar' : 'en',
                                        voiceId: voice.id,
                                      ),
                                      icon: const Icon(Icons.play_arrow_rounded, size: 18),
                                      label: Text(arabic ? 'معاينة' : 'Preview'),
                                    ),
                                  ],
                                ),
                              ),

                          ],
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            );
          },
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    final AppStrings s = AppStrings.of(context);
    final Ma3akPalette c = context.colors;
    final bool arabic = context.watch<ThemeViewModel>().isArabic;
    final List<ChatMessage> messages = context.watch<AppStateViewModel>().state.messages;
    final CoachViewModel coach = context.watch<CoachViewModel>();

    return TabPage(
      header: Padding(
        padding: const EdgeInsets.fromLTRB(20, 12, 20, 10),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: <Widget>[
            Row(
              children: <Widget>[
                Ma3akIconBadge(Icons.smart_toy_outlined, background: c.primary, color: c.onPrimary),
                const SizedBox(width: 10),
                Expanded(
                  child: Text(
                    s.t('coach_title'),
                    textDirection: arabic ? TextDirection.rtl : TextDirection.ltr,
                    textAlign: arabic ? TextAlign.right : TextAlign.left,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    softWrap: false,
                    style: Theme.of(context).textTheme.titleLarge,
                  ),
                ),
                const SizedBox(width: 6),
                IconButton(
                  tooltip: arabic ? 'أصوات المدرب' : 'Coach voices',
                  visualDensity: VisualDensity.compact,
                  onPressed: () => _showVoicePicker(context, arabic),
                  style: IconButton.styleFrom(
                    backgroundColor: c.surfaceLowest,
                    side: BorderSide(color: c.outlineVariant),
                    shape: const CircleBorder(),
                    padding: const EdgeInsets.all(8),
                  ),
                  icon: Icon(Icons.record_voice_over_rounded, color: c.primary, size: 20),
                ),
                const SizedBox(width: 4),
                IconButton(
                  visualDensity: VisualDensity.compact,
                  onPressed: () => context.read<CoachViewModel>().toggleAutoSpeak(),
                  style: IconButton.styleFrom(
                    backgroundColor: c.surfaceLowest,
                    side: BorderSide(color: c.outlineVariant),
                    shape: const CircleBorder(),
                    padding: const EdgeInsets.all(8),
                  ),
                  icon: Icon(
                    coach.autoSpeak
                        ? Icons.volume_up_rounded
                        : Icons.volume_off_rounded,
                    color: coach.autoSpeak ? c.primary : c.onSurfaceVariant,
                    size: 20,
                  ),
                ),
                const SizedBox(width: 4),
                IconButton(
                  visualDensity: VisualDensity.compact,
                  onPressed: () => context.push('/notifications'),
                  style: IconButton.styleFrom(
                    backgroundColor: c.surfaceLowest,
                    side: BorderSide(color: c.outlineVariant),
                    shape: const CircleBorder(),
                    padding: const EdgeInsets.all(8),
                  ),
                  icon: const Icon(Icons.notifications_none_rounded, size: 20),
                ),
              ],
            ),
            const SizedBox(height: 8),
            Row(
              children: <Widget>[
                _ModeChip(label: s.t('coach_text'), selected: !_voiceMode, onTap: () => setState(() => _voiceMode = false), arabic: arabic),
                const SizedBox(width: 6),
                _ModeChip(label: s.t('coach_voice'), selected: _voiceMode, onTap: () => setState(() => _voiceMode = true), arabic: arabic),
              ],
            ),
          ],
        ),
      ),
      child: Column(
        children: <Widget>[
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 10, 20, 4),
            child: Row(
              children: <Widget>[
                Expanded(
                  child: Text(
                    s.t('coach_linked'),
                    textDirection: arabic ? TextDirection.rtl : TextDirection.ltr,
                    textAlign: arabic ? TextAlign.right : TextAlign.left,
                    softWrap: true,
                    style: Theme.of(context).textTheme.bodySmall?.copyWith(color: c.primary),
                  ),
                ),
                TextButton(
                  onPressed: messages.isEmpty ? null : context.read<AppStateViewModel>().clearMessages,
                  style: TextButton.styleFrom(
                    backgroundColor: c.errorContainer,
                    foregroundColor: c.onErrorContainer,
                    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
                    minimumSize: const Size(0, 32),
                    shape: const StadiumBorder(),
                  ),
                  child: Text(
                    s.t('clear_chat'),
                    textDirection: arabic ? TextDirection.rtl : TextDirection.ltr,
                    style: Theme.of(context).textTheme.labelSmall,
                  ),
                ),
              ],
            ),
          ),
          Expanded(
            child: ListView(
              controller: _scroll,
              padding: const EdgeInsets.fromLTRB(20, 10, 20, 12),
              children: <Widget>[
                _Bubble(
                  message: ChatMessage(
                    id: 'welcome',
                    role: 'assistant',
                    content: s.t('coach_hi'),
                    timestamp: '',
                  ),
                  arabic: arabic,
                  onSpeak: () => coach.speak(s.t('coach_hi'), lang: arabic ? 'ar' : 'en'),
                ),
                for (final ChatMessage m in messages) ...<Widget>[
                  const SizedBox(height: 10),
                  _Bubble(
                    message: m,
                    arabic: arabic,
                    onSpeak: m.isUser
                        ? null
                        : () => coach.speak(m.content, lang: arabic ? 'ar' : 'en'),
                  ),
                ],
                if (coach.streamingReply != null) ...<Widget>[
                  const SizedBox(height: 10),
                  _Bubble(
                    message: ChatMessage(
                      id: 'streaming',
                      role: 'assistant',
                      content: coach.streamingReply!,
                      timestamp: '',
                    ),
                    arabic: arabic,
                    onSpeak: null,
                  ),
                ] else if (coach.sending) ...<Widget>[
                  const SizedBox(height: 10),
                  const Align(
                    alignment: AlignmentDirectional.centerStart,
                    child: SizedBox(height: 22, width: 22, child: CircularProgressIndicator(strokeWidth: 2)),
                  ),
                ],
                if (coach.error != null) ...<Widget>[
                  const SizedBox(height: 10),
                  Ma3akErrorText(coach.error!),
                ],
                const SizedBox(height: 16),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                  decoration: BoxDecoration(
                    color: c.secondaryContainer,
                    borderRadius: BorderRadius.circular(999),
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: <Widget>[
                      Icon(Icons.auto_awesome_rounded, size: 18, color: c.primary),
                      const SizedBox(width: 8),
                      Flexible(
                        child: Text(
                          s.t('coach_cta'),
                          textDirection: arabic ? TextDirection.rtl : TextDirection.ltr,
                          textAlign: arabic ? TextAlign.right : TextAlign.left,
                          softWrap: true,
                          overflow: TextOverflow.visible,
                          style: Theme.of(context).textTheme.labelMedium?.copyWith(color: c.onSecondaryContainer, height: 1.5),
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 10),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: <Widget>[
                    _Suggestion(label: s.t('suggest_plan'), onTap: () => _send(s.t('suggest_plan')), arabic: arabic),
                    _Suggestion(label: s.t('suggest_why'), onTap: () => _send(s.t('suggest_why')), arabic: arabic),
                    _Suggestion(label: s.t('suggest_night'), onTap: () => _send(s.t('suggest_night')), arabic: arabic),
                  ],
                ),
              ],
            ),
          ),
          Container(
            padding: const EdgeInsets.fromLTRB(14, 10, 14, 10),
            decoration: BoxDecoration(
              color: c.surfaceLowest,
              border: Border(top: BorderSide(color: c.outlineVariant)),
            ),
            child: SafeArea(
              top: false,
              child: Row(
                children: <Widget>[
                  Expanded(
                    child: TextField(
                      controller: _input,
                      minLines: 1,
                      maxLines: 3,
                      textInputAction: TextInputAction.send,
                      onSubmitted: _send,
                      decoration: InputDecoration(
                        hintText: _recording
                            ? s.t('listening')
                            : _processingVoice
                                ? (arabic ? 'جاري تحويل الصوت...' : 'Transcribing...')
                                : _voiceMode
                                    ? s.t('listening')
                                    : s.t('coach_hint'),
                        contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  IconButton(
                    onPressed: _processingVoice ? null : _toggleRecording,
                    style: IconButton.styleFrom(
                      backgroundColor: _recording ? c.errorContainer : c.secondaryContainer,
                      shape: const CircleBorder(),
                    ),
                    icon: _processingVoice
                        ? SizedBox(
                            width: 18,
                            height: 18,
                            child: CircularProgressIndicator(strokeWidth: 2, color: c.primary),
                          )
                        : Icon(
                            _recording ? Icons.stop_rounded : Icons.mic_none_rounded,
                            color: _recording ? c.onErrorContainer : c.primary,
                          ),
                  ),
                  const SizedBox(width: 6),
                  FilledButton(
                    onPressed: coach.sending ? null : () => _send(_input.text),
                    style: FilledButton.styleFrom(
                      minimumSize: const Size(0, 46),
                      padding: const EdgeInsets.symmetric(horizontal: 16),
                    ),
                    child: Text(
                      s.t('send'),
                      textDirection: arabic ? TextDirection.rtl : TextDirection.ltr,
                      style: Theme.of(context).textTheme.labelMedium?.copyWith(color: c.onPrimary),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _Bubble extends StatelessWidget {
  const _Bubble({required this.message, required this.arabic, this.onSpeak});

  final ChatMessage message;
  final bool arabic;
  final VoidCallback? onSpeak;

  @override
  Widget build(BuildContext context) {
    final Ma3akPalette c = context.colors;
    final bool user = message.isUser;
    return Align(
      alignment: user ? AlignmentDirectional.centerEnd : AlignmentDirectional.centerStart,
      child: Container(
        constraints: const BoxConstraints(maxWidth: 300),
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
        decoration: BoxDecoration(
          color: user ? c.primary : c.surfaceLowest,
          borderRadius: BorderRadius.circular(20),
          border: user ? null : Border.all(color: c.outlineVariant),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisSize: MainAxisSize.min,
          children: <Widget>[
            Text(
              message.content,
              textDirection: arabic ? TextDirection.rtl : TextDirection.ltr,
              textAlign: arabic ? TextAlign.right : TextAlign.left,
              softWrap: true,
              overflow: TextOverflow.visible,
              style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                    color: user ? c.onPrimary : c.onSurface,
                    height: 1.7,
                  ),
            ),
            if (!user && onSpeak != null) ...<Widget>[
              const SizedBox(height: 4),
              InkWell(
                onTap: onSpeak,
                borderRadius: BorderRadius.circular(999),
                child: Padding(
                  padding: const EdgeInsets.all(4),
                  child: Icon(Icons.volume_up_rounded, size: 18, color: c.primary),
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class _ModeChip extends StatelessWidget {
  const _ModeChip({required this.label, required this.selected, required this.onTap, this.arabic = false});

  final String label;
  final bool selected;
  final VoidCallback onTap;
  final bool arabic;

  @override
  Widget build(BuildContext context) {
    final Ma3akPalette c = context.colors;
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(12),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
        decoration: BoxDecoration(
          color: selected ? c.secondaryContainer : c.surfaceLowest,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: selected ? c.primary : c.outlineVariant),
        ),
        child: Text(
          label,
          textDirection: arabic ? TextDirection.rtl : TextDirection.ltr,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          softWrap: false,
          style: Theme.of(context).textTheme.labelSmall,
        ),
      ),
    );
  }
}

class _Suggestion extends StatelessWidget {
  const _Suggestion({required this.label, required this.onTap, this.arabic = false});

  final String label;
  final VoidCallback onTap;
  final bool arabic;

  @override
  Widget build(BuildContext context) {
    final Ma3akPalette c = context.colors;
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(999),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 9),
        decoration: BoxDecoration(
          color: c.surfaceLowest,
          borderRadius: BorderRadius.circular(999),
          border: Border.all(color: c.outlineVariant),
        ),
        child: Text(
          label,
          textDirection: arabic ? TextDirection.rtl : TextDirection.ltr,
          softWrap: true,
          style: Theme.of(context).textTheme.labelMedium,
        ),
      ),
    );
  }
}
