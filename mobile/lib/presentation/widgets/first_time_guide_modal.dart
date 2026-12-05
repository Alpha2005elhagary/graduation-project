import 'package:flutter/material.dart';

class FirstTimeGuideModal extends StatefulWidget {
  const FirstTimeGuideModal({super.key, required this.isAr, required this.isOpen, required this.onComplete});

  final bool isAr;
  final bool isOpen;
  final VoidCallback onComplete;

  @override
  State<FirstTimeGuideModal> createState() => _FirstTimeGuideModalState();
}

class _FirstTimeGuideModalState extends State<FirstTimeGuideModal> {
  int _stepIndex = 0;

  @override
  void didUpdateWidget(covariant FirstTimeGuideModal oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.isOpen && !oldWidget.isOpen) {
      setState(() => _stepIndex = 0);
    }
  }

  List<_GuideStep> get _steps => widget.isAr
      ? const [
          _GuideStep('habits', 'الرئيسية والعادات اليومية', 'تابع عاداتك بضغطة واحدة من الرئيسية، وسجّل مزاجك أو شدة الرغبة بسهولة للحفاظ على سلسلتك.'),
          _GuideStep('tasks', 'المهام ومؤقت التركيز العميق', 'قسّم مهامك لخطوات صغيرة واستخدم مؤقت بومودورو الهادئ لإنجاز عملك دون تشتيت.'),
          _GuideStep('coach', 'المدرب الذكي (نصي وصوتي)', 'تحدث مع مدربك الذكي في أي وقت للحصول على خطة فورية أو دعم مخصص بناءً على قصتك.'),
          _GuideStep('profile', 'الملف الشخصي والإعدادات', 'شاهد مستواك وجوائزك وتحليل تقدمك، وخصص وضع النوم والتذكيرات الذكية والمظهر بالطريقة التي تريحك.'),
        ]
      : const [
          _GuideStep('habits', 'Dashboard & Daily Habits', 'Check off habits in one tap from Home and log your mood or cravings to keep your streaks growing.'),
          _GuideStep('tasks', 'Tasks & Deep Focus Timer', 'Break goals into small subtasks and use the calm Pomodoro focus ring to work without distractions.'),
          _GuideStep('coach', 'Smart AI Coach (Text & Voice)', 'Chat or talk anytime for gentle, tailored support grounded in your habits and personal story.'),
          _GuideStep('profile', 'Profile, Trophies & Settings', 'Track your level, trophies, and progress analytics, or adjust Sleep Mode, Smart Reminders, and theme.'),
        ];

  @override
  Widget build(BuildContext context) {
    if (!widget.isOpen) return const SizedBox.shrink();
    final isAr = widget.isAr;
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final steps = _steps;
    final stepIndex = _stepIndex.clamp(0, steps.length - 1);
    final current = steps[stepIndex];
    final isLast = stepIndex >= steps.length - 1;
    final accent = _accentFor(stepIndex);
    final icon = _iconFor(stepIndex);
    final iconBg = isDark ? accent.withValues(alpha: 0.2) : accent.withValues(alpha: 0.12);
    final iconColor = accent;

    return GestureDetector(
      onTap: widget.onComplete,
      child: Container(
        color: const Color(0xFF0F172A).withValues(alpha: 0.5),
        child: Center(
          child: GestureDetector(
            onTap: () {},
            child: Container(
              constraints: const BoxConstraints(maxWidth: 448),
              margin: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                color: isDark ? const Color(0xFF182235) : Colors.white,
                borderRadius: BorderRadius.circular(24),
                border: Border.all(color: isDark ? const Color(0xFF2A374C) : const Color(0xFFE2E8F0).withValues(alpha: 0.8)),
                boxShadow: [BoxShadow(color: Colors.black.withValues(alpha: 0.25), blurRadius: 40)],
              ),
              clipBehavior: Clip.antiAlias,
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  // Header
                  Container(
                    padding: const EdgeInsets.fromLTRB(24, 20, 24, 16),
                    decoration: BoxDecoration(
                      border: Border(bottom: BorderSide(color: isDark ? const Color(0xFF2A374C) : const Color(0xFFF1F5F9))),
                    ),
                    child: Row(
                      children: [
                        const Icon(Icons.auto_awesome, size: 16, color: Color(0xFF14B8A6)),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Text(
                            isAr ? 'جولة سريعة في معاك' : 'Quick Guide to MA3AK',
                            style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: Color(0xFF0F766E)),
                            overflow: TextOverflow.ellipsis,
                          ),
                        ),
                        const SizedBox(width: 8),
                        Text('${stepIndex + 1} / ${steps.length}', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: isDark ? const Color(0xFF94A3B8) : const Color(0xFF64748B))),
                        const SizedBox(width: 12),
                        GestureDetector(
                          onTap: widget.onComplete,
                          child: Container(
                            constraints: const BoxConstraints(minHeight: 36, minWidth: 36),
                            decoration: BoxDecoration(
                              borderRadius: BorderRadius.circular(12),
                              color: isDark ? const Color(0xFF1E293B) : const Color(0xFFF1F5F9),
                            ),
                            child: Icon(Icons.close, size: 16, color: isDark ? const Color(0xFF94A3B8) : const Color(0xFF64748B)),
                          ),
                        ),
                      ],
                    ),
                  ),
                  // Body
                  Padding(
                    padding: const EdgeInsets.fromLTRB(24, 28, 24, 28),
                    child: Column(
                      children: [
                        Container(
                          width: 64,
                          height: 64,
                          decoration: BoxDecoration(color: iconBg, borderRadius: BorderRadius.circular(16)),
                          child: Icon(icon, size: 32, color: iconColor),
                        ),
                        const SizedBox(height: 20),
                        ConstrainedBox(
                          constraints: const BoxConstraints(maxWidth: 384),
                          child: Column(
                            children: [
                              Text(current.title, textAlign: TextAlign.center, style: TextStyle(fontSize: 20, fontWeight: FontWeight.bold, color: isDark ? const Color(0xFFF1F5F9) : const Color(0xFF0F172A))),
                              const SizedBox(height: 10),
                              Text(current.description, textAlign: TextAlign.center, style: TextStyle(fontSize: 14, color: isDark ? const Color(0xFFCBD5E1) : const Color(0xFF475569), height: 1.6)),
                            ],
                          ),
                        ),
                        const SizedBox(height: 20),
                        Row(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: List.generate(steps.length, (i) {
                            final active = i == stepIndex;
                            return GestureDetector(
                              onTap: () => setState(() => _stepIndex = i),
                              child: AnimatedContainer(
                                duration: const Duration(milliseconds: 300),
                                margin: const EdgeInsets.symmetric(horizontal: 4),
                                width: active ? 28 : 8,
                                height: 8,
                                decoration: BoxDecoration(
                                  color: active ? accent : (isDark ? const Color(0xFF334155) : const Color(0xFFE2E8F0)),
                                  borderRadius: BorderRadius.circular(4),
                                ),
                              ),
                            );
                          }),
                        ),
                      ],
                    ),
                  ),
                  // Footer
                  Container(
                    padding: const EdgeInsets.fromLTRB(24, 16, 24, 16),
                    decoration: BoxDecoration(
                      color: isDark ? const Color(0xFF111A2B).withValues(alpha: 0.6) : const Color(0xFFF8FAFC),
                      border: Border(top: BorderSide(color: isDark ? const Color(0xFF2A374C) : const Color(0xFFF1F5F9))),
                    ),
                    child: Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      alignment: WrapAlignment.spaceBetween,
                      children: [
                        TextButton(
                          onPressed: widget.onComplete,
                          style: TextButton.styleFrom(minimumSize: const Size(0, 40), padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8)),
                          child: Text(isAr ? 'تخطي' : 'Skip', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: isDark ? const Color(0xFF94A3B8) : const Color(0xFF64748B))),
                        ),
                        if (stepIndex > 0)
                          OutlinedButton(
                            onPressed: () => setState(() => _stepIndex = (_stepIndex - 1).clamp(0, steps.length - 1)),
                            style: OutlinedButton.styleFrom(minimumSize: const Size(0, 40), padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), side: BorderSide(color: isDark ? const Color(0xFF2A374C) : const Color(0xFFE2E8F0)), backgroundColor: isDark ? const Color(0xFF182235) : Colors.white, shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12))),
                            child: Text(isAr ? 'السابق' : 'Back', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: isDark ? const Color(0xFFE2E8F0) : const Color(0xFF334155))),
                          ),
                        ElevatedButton(
                          onPressed: isLast ? widget.onComplete : () => setState(() => _stepIndex = (_stepIndex + 1).clamp(0, steps.length - 1)),
                          style: ElevatedButton.styleFrom(backgroundColor: const Color(0xFF14B8A6), minimumSize: const Size(0, 40), padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 8), shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12))),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              if (isLast) ...[
                                const Icon(Icons.check, size: 16, color: Colors.white),
                                const SizedBox(width: 6),
                              ],
                              Text(isLast ? (isAr ? 'تم، لنبدأ' : "Done, Let's Start") : (isAr ? 'التالي' : 'Next'), style: const TextStyle(color: Colors.white, fontSize: 13, fontWeight: FontWeight.w600)),
                              if (!isLast) ...[
                                const SizedBox(width: 6),
                                Icon(isAr ? Icons.arrow_back : Icons.arrow_forward, size: 16, color: Colors.white),
                              ],
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }

  Color _accentFor(int i) {
    switch (i) {
      case 0:
        return const Color(0xFF14B8A6);
      case 1:
        return const Color(0xFF3B82F6);
      case 2:
        return const Color(0xFF6366F1);
      default:
        return const Color(0xFFF59E0B);
    }
  }

  IconData _iconFor(int i) {
    switch (i) {
      case 0:
        return Icons.local_fire_department;
      case 1:
        return Icons.check_box;
      case 2:
        return Icons.smart_toy;
      default:
        return Icons.person;
    }
  }
}

class _GuideStep {
  const _GuideStep(this.id, this.title, this.description);
  final String id;
  final String title;
  final String description;
}