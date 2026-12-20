import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../../../core/localization/app_strings.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/theme_view_model.dart';

/// A first-time walkthrough dialog that mirrors the web's FirstTimeGuideModal.
/// Shows 4 steps with navigation (next/back/skip/done).
class FirstTimeGuideDialog extends StatefulWidget {
  const FirstTimeGuideDialog({super.key});

  static Future<void> show(BuildContext context) async {
    await showDialog<void>(
      context: context,
      barrierDismissible: false,
      builder: (BuildContext ctx) => const FirstTimeGuideDialog(),
    );
  }

  @override
  State<FirstTimeGuideDialog> createState() => _FirstTimeGuideDialogState();
}

class _FirstTimeGuideDialogState extends State<FirstTimeGuideDialog> {
  int _step = 0;

  static const List<_GuideStep> _steps = <_GuideStep>[
    _GuideStep(
      icon: Icons.local_fire_department_rounded,
      titleAr: 'الرئيسية والعادات اليومية',
      titleEn: 'Home & daily habits',
      descAr: 'تابع عاداتك بضغطة واحدة من الرئيسية، وسجّل مزاجك أو شدة الرغبة بسهولة للحفاظ على سلسلتك.',
      descEn: 'Track habits with one tap from Home and log your mood or craving to keep your streak.',
    ),
    _GuideStep(
      icon: Icons.checklist_rounded,
      titleAr: 'المهام ومؤقت التركيز',
      titleEn: 'Tasks & focus timer',
      descAr: 'قسّم مهامك لخطوات صغيرة واستخدم مؤقت بومودورو الهادئ لإنجاز عملك دون تشتيت.',
      descEn: 'Break tasks into small steps and use the calm Pomodoro timer to get work done without distraction.',
    ),
    _GuideStep(
      icon: Icons.smart_toy_rounded,
      titleAr: 'المدرب الذكي',
      titleEn: 'AI Coach',
      descAr: 'تحدث مع مدربك الذكي في أي وقت للحصول على خطة فورية أو دعم مخصص بناءً على قصتك.',
      descEn: 'Talk to your AI coach anytime for an instant plan or personalized support based on your story.',
    ),
    _GuideStep(
      icon: Icons.person_rounded,
      titleAr: 'الملف الشخصي والإعدادات',
      titleEn: 'Profile & settings',
      descAr: 'شاهد مستواك وجوائزك وتحليل تقدمك، وخصص وضع النوم والتذكيرات الذكية والمظهر بالطريقة التي تريحك.',
      descEn: 'View your level, trophies and progress analysis, and customize sleep mode, smart reminders and theme.',
    ),
  ];

  bool get _isLast => _step >= _steps.length - 1;

  /// Closes the dialog after the current tap has fully finished, so the same
  /// tap can never reach the screen underneath (for example the settings tile
  /// that sits behind the dialog buttons).
  void _close() {
    Future<void>.delayed(const Duration(milliseconds: 180), () {
      if (mounted) Navigator.of(context).pop();
    });
  }

  @override
  Widget build(BuildContext context) {
    final AppStrings s = AppStrings.of(context);
    final Ma3akPalette c = context.colors;
    final bool arabic = context.watch<ThemeViewModel>().isArabic;
    final _GuideStep current = _steps[_step];

    return Dialog(
      backgroundColor: c.surfaceLowest,
      insetPadding: const EdgeInsets.symmetric(horizontal: 24, vertical: 32),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 400),
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(20, 16, 20, 16),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: <Widget>[
              Row(
                children: <Widget>[
                  Icon(Icons.auto_awesome_rounded, color: c.primary, size: 20),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      s.t('quick_guide'),
                      style: Theme.of(context).textTheme.titleMedium,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                    ),
                  ),
                  const SizedBox(width: 8),
                  Text(
                    '${_step + 1} / ${_steps.length}',
                    style: Theme.of(context).textTheme.labelMedium?.copyWith(
                          color: c.onSurfaceVariant,
                        ),
                  ),
                ],
              ),
              const SizedBox(height: 20),
              Container(
                width: 64,
                height: 64,
                decoration: BoxDecoration(
                  color: c.primary.withValues(alpha: 0.12),
                  borderRadius: BorderRadius.circular(16),
                ),
                child: Icon(current.icon, size: 32, color: c.primary),
              ),
              const SizedBox(height: 16),
              Text(
                arabic ? current.titleAr : current.titleEn,
                style: Theme.of(context).textTheme.titleLarge,
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: 8),
              Text(
                arabic ? current.descAr : current.descEn,
                style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                      color: c.onSurfaceVariant,
                    ),
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: 18),
              Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: <Widget>[
                  for (int i = 0; i < _steps.length; i++)
                    Container(
                      margin: const EdgeInsets.symmetric(horizontal: 3),
                      width: i == _step ? 24 : 8,
                      height: 8,
                      decoration: BoxDecoration(
                        color: i == _step ? c.primary : c.outlineVariant,
                        borderRadius: BorderRadius.circular(4),
                      ),
                    ),
                ],
              ),
              const SizedBox(height: 20),
              Row(
                children: <Widget>[
                  TextButton(
                    onPressed: _close,
                    child: Text(s.t('skip')),
                  ),
                  const Spacer(),
                  if (_step > 0) ...<Widget>[
                    OutlinedButton(
                      onPressed: () => setState(() => _step--),
                      style: OutlinedButton.styleFrom(minimumSize: const Size(0, 42)),
                      child: Text(s.t('back')),
                    ),
                    const SizedBox(width: 8),
                  ],
                  FilledButton(
                    onPressed: () {
                      if (_isLast) {
                        _close();
                      } else {
                        setState(() => _step++);
                      }
                    },
                    style: FilledButton.styleFrom(
                      minimumSize: const Size(0, 42),
                      padding: const EdgeInsets.symmetric(horizontal: 18),
                    ),
                    child: Text(_isLast ? s.t('done') : s.t('next')),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _GuideStep {
  const _GuideStep({
    required this.icon,
    required this.titleAr,
    required this.titleEn,
    required this.descAr,
    required this.descEn,
  });

  final IconData icon;
  final String titleAr;
  final String titleEn;
  final String descAr;
  final String descEn;
}
