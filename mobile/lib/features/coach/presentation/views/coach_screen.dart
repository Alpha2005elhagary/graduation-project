import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../../../app/main_shell.dart';
import '../../../../core/localization/app_strings.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/theme_view_model.dart';
import '../../../../core/widgets/app_widgets.dart';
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

  @override
  void dispose() {
    _input.dispose();
    _scroll.dispose();
    super.dispose();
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
        child: Row(
          children: <Widget>[
            Ma3akIconBadge(Icons.smart_toy_outlined, background: c.primary, color: c.onPrimary),
            const SizedBox(width: 10),
            Expanded(
              child: Text(s.t('coach_title'), style: Theme.of(context).textTheme.titleLarge),
            ),
            _ModeChip(label: s.t('coach_text'), selected: !_voiceMode, onTap: () => setState(() => _voiceMode = false)),
            const SizedBox(width: 6),
            _ModeChip(label: s.t('coach_voice'), selected: _voiceMode, onTap: () => setState(() => _voiceMode = true)),
            const SizedBox(width: 6),
            IconButton(
              onPressed: () => context.push('/notifications'),
              style: IconButton.styleFrom(
                backgroundColor: c.surfaceLowest,
                side: BorderSide(color: c.outlineVariant),
                shape: const CircleBorder(),
              ),
              icon: const Icon(Icons.notifications_none_rounded),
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
                  child: Text(s.t('clear_chat'), style: Theme.of(context).textTheme.labelSmall),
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
                ),
                for (final ChatMessage m in messages) ...<Widget>[
                  const SizedBox(height: 10),
                  _Bubble(message: m, arabic: arabic),
                ],
                if (coach.sending) ...<Widget>[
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
                          style: Theme.of(context).textTheme.labelMedium?.copyWith(color: c.onSecondaryContainer),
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
                    _Suggestion(label: s.t('suggest_plan'), onTap: () => _send(s.t('suggest_plan'))),
                    _Suggestion(label: s.t('suggest_why'), onTap: () => _send(s.t('suggest_why'))),
                    _Suggestion(label: s.t('suggest_night'), onTap: () => _send(s.t('suggest_night'))),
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
                        hintText: _voiceMode ? s.t('listening') : s.t('coach_hint'),
                        contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  IconButton(
                    onPressed: () => ScaffoldMessenger.of(context).showSnackBar(
                      SnackBar(content: Text(s.t('voice_unavailable'))),
                    ),
                    style: IconButton.styleFrom(
                      backgroundColor: c.secondaryContainer,
                      shape: const CircleBorder(),
                    ),
                    icon: Icon(Icons.mic_none_rounded, color: c.primary),
                  ),
                  const SizedBox(width: 6),
                  FilledButton(
                    onPressed: coach.sending ? null : () => _send(_input.text),
                    style: FilledButton.styleFrom(
                      minimumSize: const Size(0, 46),
                      padding: const EdgeInsets.symmetric(horizontal: 16),
                    ),
                    child: Text(s.t('send'), style: Theme.of(context).textTheme.labelMedium?.copyWith(color: c.onPrimary)),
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
  const _Bubble({required this.message, required this.arabic});

  final ChatMessage message;
  final bool arabic;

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
        child: Text(
          message.content,
          style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                color: user ? c.onPrimary : c.onSurface,
              ),
        ),
      ),
    );
  }
}

class _ModeChip extends StatelessWidget {
  const _ModeChip({required this.label, required this.selected, required this.onTap});

  final String label;
  final bool selected;
  final VoidCallback onTap;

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
        child: Text(label, style: Theme.of(context).textTheme.labelSmall),
      ),
    );
  }
}

class _Suggestion extends StatelessWidget {
  const _Suggestion({required this.label, required this.onTap});

  final String label;
  final VoidCallback onTap;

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
        child: Text(label, style: Theme.of(context).textTheme.labelMedium),
      ),
    );
  }
}
