import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../../core/theme/app_tokens.dart';
import '../../../core/utils/date_helpers.dart';
import '../../../core/utils/time_format.dart';
import '../../../domain/entities/entities.dart';
import '../../../presentation/viewmodels/app_state_view_model.dart';
import '../../../presentation/widgets/sidebar_layout.dart';

class HabitsScreen extends StatefulWidget {
  const HabitsScreen({super.key});

  @override
  State<HabitsScreen> createState() => _HabitsScreenState();
}

class _HabitsScreenState extends State<HabitsScreen> {
  String _filter = 'all';
  String _category = 'all';
  String _selectedCalendarHabitId = '';
  bool _archivedOpen = true;

  @override
  Widget build(BuildContext context) {
    final vm = context.watch<AppStateViewModel>();
    final isAr = vm.lang == Language.ar;
    if (_selectedCalendarHabitId.isEmpty && vm.activeHabits.isNotEmpty) {
      _selectedCalendarHabitId = vm.activeHabits.first.id;
    }
    final activeHabits = vm.habits.where((h) => !h.archived).toList();
    final archivedHabits = vm.habits.where((h) => h.archived).toList();
    final todayKey = todayDateKey();

    final filteredHabits = activeHabits.where((h) {
      final matchesType = _filter == 'all' || _filter == 'proof' ? true : h.type.name == _filter;
      final matchesCategory = _category == 'all' ? true : h.category.name == _category;
      return matchesType && matchesCategory;
    }).toList()
      ..sort((a, b) {
        final aDone = isHabitLoggedToday(a, todayKey) ? 1 : 0;
        final bDone = isHabitLoggedToday(b, todayKey) ? 1 : 0;
        return bDone - aDone;
      });

    final wide = MediaQuery.sizeOf(context).width >= 640;
    final addButton = ElevatedButton.icon(
      style: ElevatedButton.styleFrom(
        backgroundColor: const Color(0xFF14B8A6),
        minimumSize: const Size(0, 44),
        padding: const EdgeInsets.symmetric(horizontal: 20),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
        elevation: 0,
      ),
      onPressed: () => _showAdd(context, vm, isAr),
      icon: const Icon(Icons.add, size: 16, color: Colors.white),
      label: Text(isAr ? 'إضافة عادة' : 'Add habit', style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w600)),
    );
    return SidebarLayout(
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          if (wide)
            Row(
              children: [
                Expanded(child: Text(isAr ? 'العادات' : 'Habits', style: const TextStyle(fontSize: 30, fontWeight: FontWeight.bold))),
                addButton,
              ],
            )
          else
            Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(isAr ? 'العادات' : 'Habits', style: const TextStyle(fontSize: 24, fontWeight: FontWeight.bold)),
                const SizedBox(height: 12),
                Align(alignment: AlignmentDirectional.centerStart, child: addButton),
              ],
            ),
          const SizedBox(height: 24),
          // Type filter pills
          _PillGroup(
            isAr: isAr,
            items: [
              ('all', isAr ? 'الكل' : 'All'),
              ('quit', isAr ? 'عادات للإقلاع' : 'Quit habits'),
              ('build', isAr ? 'عادات للبناء' : 'Build habits'),
              ('proof', isAr ? 'إثبات التحقق' : 'Proof verification'),
            ],
            selected: _filter,
            onSelect: (v) => setState(() => _filter = v),
          ),
          const SizedBox(height: 12),
          // Category filter pills
          if (_filter != 'proof')
            _PillGroup(
              isAr: isAr,
              items: [
                ('all', isAr ? 'كل التصنيفات' : 'All categories'),
                ('health', isAr ? 'الصحة' : 'Health'),
                ('productivity', isAr ? 'الإنتاجية' : 'Productivity'),
                ('mind', isAr ? 'الصفاء الذهني' : 'Mind'),
                ('social', isAr ? 'اجتماعي' : 'Social'),
              ],
              selected: _category,
              onSelect: (v) => setState(() => _category = v),
            ),
          if (_filter != 'proof') const SizedBox(height: 24),
          if (_filter == 'proof')
            _ProofPanel(isAr: isAr, vm: vm)
          else if (filteredHabits.isEmpty)
            Container(
              padding: const EdgeInsets.all(32),
              decoration: BoxDecoration(
                color: Theme.of(context).cardColor,
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: AppTokens.border(context)),
              ),
              child: Column(
                children: [
                  Text(
                    activeHabits.isEmpty
                        ? (isAr ? 'لا توجد عادات نشطة بعد — أضف أول عادة لتبدأ.' : 'No active habits yet — add your first one.')
                        : (isAr ? 'لا توجد عادات مطابقة لهذا التصنيف.' : 'No habits match this filter.'),
                    textAlign: TextAlign.center,
                    style: TextStyle(fontSize: 14, color: AppTokens.textSecondary(context)),
                  ),
                  const SizedBox(height: 12),
                  TextButton.icon(
                    onPressed: () {
                      if (_category != 'all') setState(() {});
                      _showAdd(context, vm, isAr);
                    },
                    icon: const Icon(Icons.add, size: 16),
                    label: Text(isAr ? 'إضافة عادة' : 'Add habit'),
                  ),
                ],
              ),
            )
          else
            LayoutBuilder(builder: (ctx, c) {
              final twoCol = c.maxWidth >= 860;
              return Wrap(
                spacing: 16,
                runSpacing: 16,
                children: filteredHabits
                    .map((h) => SizedBox(
                          width: twoCol ? (c.maxWidth - 16) / 2 : c.maxWidth,
                          child: _HabitCard(
                            habit: h,
                            isAr: isAr,
                            vm: vm,
                            isCalendarSelected: _selectedCalendarHabitId == h.id,
                            onCalendar: () => setState(() => _selectedCalendarHabitId = h.id),
                            onLog: () => _showLog(context, vm, h, isAr),
                            onDetails: () => _showDetails(context, vm, h, isAr),
                          ),
                        ))
                    .toList(),
              );
            }),
          const SizedBox(height: 12),
          // Archived section
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(color: Theme.of(context).cardColor, borderRadius: BorderRadius.circular(16), border: Border.all(color: AppTokens.border(context))),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Wrap(
                  spacing: 8,
                  runSpacing: 4,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    const Icon(Icons.archive_outlined, size: 16, color: Color(0xFFF59E0B)),
                    Text(isAr ? 'العادات المؤرشفة (${archivedHabits.length})' : 'Archived habits (${archivedHabits.length})', style: const TextStyle(fontWeight: FontWeight.bold)),
                    TextButton.icon(
                      onPressed: () => setState(() => _archivedOpen = !_archivedOpen),
                      icon: Icon(_archivedOpen ? Icons.expand_less : Icons.expand_more, size: 16),
                      label: Text(_archivedOpen ? (isAr ? 'إخفاء' : 'Hide') : (isAr ? 'إظهار' : 'Show'), style: const TextStyle(fontSize: 11)),
                    ),
                  ],
                ),
                if (_archivedOpen)
                  if (archivedHabits.isEmpty)
                    Padding(
                      padding: const EdgeInsets.only(top: 8),
                      child: Text(isAr ? 'لا توجد عادات مؤرشفة حالياً' : 'No archived habits', style: TextStyle(fontSize: 12, color: AppTokens.textSecondary(context))),
                    )
                  else
                    ...archivedHabits.map((h) => ListTile(
                          title: Text(h.name(isAr ? Language.ar : Language.en)),
                          trailing: TextButton(onPressed: () => vm.restoreHabit(h.id), child: Text(isAr ? 'استعادة' : 'Restore')),
                        )),
              ],
            ),
          ),
          const SizedBox(height: 12),
          // Monthly calendar
          _HabitCalendar(isAr: isAr, habits: vm.activeHabits, selectedHabitId: _selectedCalendarHabitId, onSelect: (id) => setState(() => _selectedCalendarHabitId = id)),
        ],
      ),
    );
  }

  Map<String, dynamic> _fallbackSuggestion(HabitCategory cat, HabitType type, bool isAr) {
    int recommendedDays = 21;
    String suggestedTitle;
    String rationale;
    if (cat == HabitCategory.health) {
      if (type == HabitType.quit) {
        recommendedDays = 30;
        suggestedTitle = isAr ? 'استبدال السكر أو التدخين بمشروب عشبي' : 'Swap evening cravings for herbal tea';
        rationale = isAr ? '30 يوماً تمنح جسمك وقتاً كافياً لتقليل التعلق.' : '30 days gives your body time to reset.';
      } else {
        recommendedDays = 21;
        suggestedTitle = isAr ? 'مشي سريع 20 دقيقة يومياً' : '20-minute brisk walk every day';
        rationale = isAr ? '21 يوماً هي المدة المثالية لترسيخ عادة صحية.' : '21 days is an achievable baseline.';
      }
    } else if (cat == HabitCategory.productivity) {
      if (type == HabitType.quit) {
        recommendedDays = 21;
        suggestedTitle = isAr ? 'تجنب تصفح الهاتف أول 45 دقيقة' : 'No phone scrolling for first 45m';
        rationale = isAr ? 'ثلاثة أسابيع تساعدك على استعادة تركيز الصباح.' : 'Three weeks rewires morning focus.';
      } else {
        recommendedDays = 14;
        suggestedTitle = isAr ? 'جلسة عمل عميق 25 دقيقة صباحاً' : '25-minute distraction-free morning block';
        rationale = isAr ? 'أسبوعان يمنحانك زخم إنجاز سريع.' : '14 days builds focus momentum.';
      }
    } else if (cat == HabitCategory.mind) {
      recommendedDays = 21;
      suggestedTitle = isAr ? '10 دقائق قراءة أو تدوين قبل النوم' : '10 minutes of quiet journaling before bed';
      rationale = isAr ? '21 يوماً تثبّت طقساً ذهنياً هادئاً.' : '21 days establishes a calming wind-down.';
    } else {
      recommendedDays = 14;
      suggestedTitle = isAr ? 'رسالة أو اتصال صادق مع صديق يومياً' : 'One meaningful check-in with a friend';
      rationale = isAr ? 'هدف 14 يوماً يجعل التواصل اجتماعياً خفيفاً.' : '14 days keeps social connection light.';
    }
    return {'recommendedDays': recommendedDays, 'suggestedTitle': suggestedTitle, 'rationale': rationale};
  }

  void _showAdd(BuildContext context, AppStateViewModel vm, bool isAr) {
    final name = TextEditingController();
    HabitType type = HabitType.build;
    HabitCategory cat = HabitCategory.health;
    int goal = 21;
    Map<String, dynamic> suggestion = _fallbackSuggestion(cat, type, isAr);
    showDialog(
      context: context,
      builder: (_) => StatefulBuilder(
        builder: (ctx, setSt) => AlertDialog(
          title: Text(isAr ? 'إضافة عادة' : 'Add habit'),
          content: SizedBox(
            width: double.maxFinite,
            child: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  TextField(controller: name, decoration: InputDecoration(labelText: isAr ? 'اسم العادة' : 'Habit name', border: const OutlineInputBorder())),
              const SizedBox(height: 12),
              DropdownButtonFormField<HabitType>(
                initialValue: type,
                items: [DropdownMenuItem(value: HabitType.build, child: Text(isAr ? 'بناء' : 'Build', overflow: TextOverflow.ellipsis)), DropdownMenuItem(value: HabitType.quit, child: Text(isAr ? 'إقلاع' : 'Quit', overflow: TextOverflow.ellipsis))],
                onChanged: (v) => setSt(() { type = v ?? type; suggestion = _fallbackSuggestion(cat, type, isAr); }),
                decoration: InputDecoration(labelText: isAr ? 'النوع' : 'Type', border: const OutlineInputBorder()),
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<HabitCategory>(
                initialValue: cat,
                items: [DropdownMenuItem(value: HabitCategory.health, child: Text(isAr ? 'صحة' : 'Health', overflow: TextOverflow.ellipsis)), DropdownMenuItem(value: HabitCategory.mind, child: Text(isAr ? 'ذهن' : 'Mind', overflow: TextOverflow.ellipsis)), DropdownMenuItem(value: HabitCategory.productivity, child: Text(isAr ? 'إنتاجية' : 'Productivity', overflow: TextOverflow.ellipsis)), DropdownMenuItem(value: HabitCategory.social, child: Text(isAr ? 'اجتماعي' : 'Social', overflow: TextOverflow.ellipsis))],
                onChanged: (v) => setSt(() { cat = v ?? cat; suggestion = _fallbackSuggestion(cat, type, isAr); }),
                decoration: InputDecoration(labelText: isAr ? 'فئة' : 'Category', border: const OutlineInputBorder()),
              ),
              const SizedBox(height: 12),
              // AI suggestion
              Container(
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(color: const Color(0xFFF0FDFA), borderRadius: BorderRadius.circular(10), border: Border.all(color: AppTokens.softTealBorder(context))),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        const Icon(Icons.auto_awesome, size: 14, color: Color(0xFF14B8A6)),
                        const SizedBox(width: 6),
                        Text(isAr ? 'اقتراح ذكي' : 'AI suggestion', style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 12, color: Color(0xFF0F766E))),
                      ],
                    ),
                    const SizedBox(height: 4),
                    Text(suggestion['suggestedTitle'] as String, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600)),
                    Text(suggestion['rationale'] as String, style: TextStyle(fontSize: 11, color: AppTokens.textSecondary(context))),
                    const SizedBox(height: 6),
                    Wrap(
                      spacing: 8,
                      runSpacing: 4,
                      crossAxisAlignment: WrapCrossAlignment.center,
                      children: [
                        TextButton(
                          onPressed: () => setSt(() { goal = suggestion['recommendedDays'] as int; if (name.text.trim().isEmpty) name.text = suggestion['suggestedTitle'] as String; }),
                          child: Text(isAr ? 'تطبيق' : 'Apply', style: const TextStyle(fontSize: 11)),
                        ),
                        Text('${isAr ? 'الهدف الموصى' : 'Recommended'}: ${suggestion['recommendedDays']}', style: TextStyle(fontSize: 11, color: AppTokens.textSecondary(context))),
                      ],
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 12),
              Row(
                children: [
                  Text(isAr ? 'الهدف:' : 'Goal:'),
                  const SizedBox(width: 8),
                  Expanded(child: Slider(value: goal.toDouble(), min: 7, max: 90, divisions: 12, label: '$goal', onChanged: (v) => setSt(() => goal = v.round()))),
                  Text('$goal'),
                ],
              ),
            ],
          ),
          ),
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(context), child: Text(isAr ? 'إلغاء' : 'Cancel')),
            ElevatedButton(
              style: ElevatedButton.styleFrom(backgroundColor: const Color(0xFF14B8A6)),
              onPressed: () {
                if (name.text.trim().isNotEmpty) vm.addHabit(name.text.trim(), type, goal, cat);
                Navigator.pop(context);
              },
              child: Text(isAr ? 'حفظ' : 'Save', style: const TextStyle(color: Colors.white)),
            ),
          ],
        ),
      ),
    );
  }

  void _showLog(BuildContext context, AppStateViewModel vm, Habit h, bool isAr) {
    int mood = h.checkIns.isNotEmpty ? h.checkIns.first.mood : 7;
    int craving = h.checkIns.isNotEmpty ? h.checkIns.first.craving : 4;
    final note = TextEditingController();
    CheckInOutcome outcome = CheckInOutcome.succeeded;
    showDialog(
      context: context,
      builder: (_) => StatefulBuilder(
        builder: (ctx, setSt) => AlertDialog(
          title: Text('${isAr ? 'تسجيل' : 'Log'} ${h.name(isAr ? Language.ar : Language.en)}'),
          content: SizedBox(
            width: double.maxFinite,
            child: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  SegmentedButton<CheckInOutcome>(
                    showSelectedIcon: false,
                    segments: [
                      ButtonSegment(value: CheckInOutcome.succeeded, label: Text(isAr ? 'نجح' : 'Done')),
                      ButtonSegment(value: CheckInOutcome.overcame, label: Text(isAr ? 'تجاوز' : 'Overcame')),
                      ButtonSegment(value: CheckInOutcome.relapsed, label: Text(isAr ? 'انتكاس' : 'Relapse')),
                    ],
                    selected: {outcome},
                    onSelectionChanged: (s) => setSt(() => outcome = s.first),
                  ),
                  const SizedBox(height: 12),
                  Text('${isAr ? 'المزاج' : 'Mood'}: $mood'),
                  Slider(value: mood.toDouble(), min: 1, max: 10, divisions: 9, onChanged: (v) => setSt(() => mood = v.round())),
                  Text('${isAr ? 'الرغبة' : 'Craving'}: $craving'),
                  Slider(value: craving.toDouble(), min: 1, max: 10, divisions: 9, onChanged: (v) => setSt(() => craving = v.round())),
                  TextField(controller: note, decoration: InputDecoration(labelText: isAr ? 'ملاحظة' : 'Note', border: const OutlineInputBorder())),
                ],
              ),
            ),
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(context), child: Text(isAr ? 'إلغاء' : 'Cancel')),
            ElevatedButton(
              style: ElevatedButton.styleFrom(backgroundColor: const Color(0xFF14B8A6)),
              onPressed: () {
                vm.logHabit(h.id, outcome, mood, craving, note.text);
                Navigator.pop(context);
              },
              child: Text(isAr ? 'حفظ' : 'Save', style: const TextStyle(color: Colors.white)),
            ),
          ],
        ),
      ),
    );
  }

  void _showDetails(BuildContext context, AppStateViewModel vm, Habit h, bool isAr) {
    final motivation = TextEditingController(text: h.motivationWhy ?? '');
    final milestones = _milestones(h, isAr);
    showDialog(
      context: context,
      builder: (_) => AlertDialog(
        title: Text(isAr ? 'التفاصيل والإنجازات' : 'Details & milestones'),
        content: SizedBox(
          width: 400,
          child: SingleChildScrollView(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(h.name(isAr ? Language.ar : Language.en), style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16)),
                const SizedBox(height: 8),
                Text('${isAr ? 'الهدف' : 'Goal'}: ${h.goalDays} ${isAr ? 'يوم' : 'days'} · ${isAr ? 'الإنجاز' : 'Progress'}: ${((h.streakDays / (h.goalDays < 1 ? 1 : h.goalDays)) * 100).round()}%', style: TextStyle(fontSize: 12, color: AppTokens.textSecondary(context))),
                const SizedBox(height: 8),
                LinearProgressIndicator(value: (h.streakDays / (h.goalDays < 1 ? 1 : h.goalDays)).clamp(0.0, 1.0), backgroundColor: AppTokens.nested(context), valueColor: const AlwaysStoppedAnimation(Color(0xFF14B8A6))),
                const SizedBox(height: 12),
                Text(isAr ? 'المراحل' : 'Milestones', style: const TextStyle(fontWeight: FontWeight.bold)),
                const SizedBox(height: 4),
                ...milestones.map((m) => Padding(
                      padding: const EdgeInsets.symmetric(vertical: 2),
                      child: Row(
                        children: [
                          Icon(m.reached ? Icons.check_circle : Icons.radio_button_unchecked, size: 16, color: m.reached ? Colors.teal : Colors.grey),
                          const SizedBox(width: 6),
                          Text('${m.percent}% — ${m.label}', style: TextStyle(fontSize: 12, color: m.reached ? const Color(0xFF0F766E) : const Color(0xFF94A3B8))),
                        ],
                      ),
                    )),
                const SizedBox(height: 12),
                TextField(controller: motivation, maxLines: 2, decoration: InputDecoration(labelText: isAr ? 'لماذا بدأت؟' : 'Why you started', border: const OutlineInputBorder())),
              ],
            ),
          ),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context), child: Text(isAr ? 'إغلاق' : 'Close')),
          ElevatedButton(
            style: ElevatedButton.styleFrom(backgroundColor: const Color(0xFF14B8A6)),
            onPressed: () {
              vm.updateHabitMotivation(h.id, motivation.text);
              Navigator.pop(context);
            },
            child: Text(isAr ? 'حفظ' : 'Save', style: const TextStyle(color: Colors.white)),
          ),
        ],
      ),
    );
  }

  List<_Milestone> _milestones(Habit h, bool isAr) {
    final pcts = [25, 50, 75, 100];
    final reachedPct = ((h.streakDays / (h.goalDays < 1 ? 1 : h.goalDays)) * 100).round();
    return pcts.map((p) => _Milestone(percent: p, label: isAr ? 'مرحلة $p%' : 'Stage $p%', reached: reachedPct >= p)).toList();
  }
}

class _PillGroup extends StatelessWidget {
  const _PillGroup({required this.isAr, required this.items, required this.selected, required this.onSelect});
  final bool isAr;
  final List<(String, String)> items;
  final String selected;
  final ValueChanged<String> onSelect;

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    return Container(
      padding: const EdgeInsets.all(4),
      decoration: BoxDecoration(
        color: isDark ? const Color(0xFF1E293B) : const Color(0xFFF1F5F9),
        borderRadius: BorderRadius.circular(16),
      ),
      child: Wrap(
        spacing: 4,
        runSpacing: 4,
        children: items.map((it) => _Pill(label: it.$2, selected: it.$1 == selected, onTap: () => onSelect(it.$1))).toList(),
      ),
    );
  }
}

class _Pill extends StatelessWidget {
  const _Pill({required this.label, required this.selected, required this.onTap});
  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    return GestureDetector(
      onTap: onTap,
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 150),
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
        decoration: BoxDecoration(
          color: selected ? (isDark ? const Color(0xFF0F2E2B) : Colors.white) : Colors.transparent,
          borderRadius: BorderRadius.circular(12),
          boxShadow: selected ? [BoxShadow(color: Colors.black.withValues(alpha: 0.06), blurRadius: 4)] : null,
        ),
        child: Text(
          label,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          softWrap: false,
          style: TextStyle(
            fontSize: 12,
            fontWeight: selected ? FontWeight.w600 : FontWeight.w500,
            color: selected ? const Color(0xFF0F766E) : (isDark ? const Color(0xFF94A3B8) : const Color(0xFF475569)),
          ),
        ),
      ),
    );
  }
}

class _Milestone {
  final int percent;
  final String label;
  final bool reached;
  _Milestone({required this.percent, required this.label, required this.reached});
}

class _HabitCard extends StatelessWidget {
  const _HabitCard({required this.habit, required this.isAr, required this.vm, required this.onLog, required this.onDetails, required this.onCalendar, required this.isCalendarSelected});
  final Habit habit;
  final bool isAr;
  final AppStateViewModel vm;
  final VoidCallback onLog;
  final VoidCallback onDetails;
  final VoidCallback onCalendar;
  final bool isCalendarSelected;

  @override
  Widget build(BuildContext context) {
    final isQuit = habit.type == HabitType.quit;
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final border = isDark ? const Color(0xFF2E3D54) : const Color(0xFFE2E8F0);
    final typeLabel = isQuit ? (isAr ? 'عادة للإقلاع' : 'Quit habit') : (isAr ? 'عادة يومية' : 'Daily habit');
    final progressPct = ((habit.streakDays / (habit.goalDays < 1 ? 1 : habit.goalDays)) * 100).clamp(0, 100).round();
    final loggedToday = isHabitLoggedToday(habit, todayDateKey());
    final latest = habit.checkIns.isNotEmpty ? habit.checkIns.first : null;
    const teal = Color(0xFF14B8A6);
    final muted = isDark ? const Color(0xFF94A3B8) : const Color(0xFF64748B);
    final wide = MediaQuery.sizeOf(context).width >= 640;
    String? reminderTime;
    for (final r in vm.notificationSettings.reminders) {
      if (r.habitId == habit.id) {
        reminderTime = r.time;
        break;
      }
    }

    final infoBlock = Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Wrap(
          spacing: 10,
          runSpacing: 4,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            Wrap(
              spacing: 6,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                Icon(Icons.local_fire_department, size: 16, color: isQuit ? const Color(0xFFF59E0B) : teal),
                Text(typeLabel, style: TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: isDark ? const Color(0xFFCBD5E1) : const Color(0xFF475569))),
              ],
            ),
            Text('·', style: TextStyle(fontSize: 12, color: muted)),
            Text('${isAr ? 'الهدف' : 'Goal'}: ${formatStreakDays(habit.goalDays, isAr)}', style: TextStyle(fontSize: 12, color: muted)),
            if (reminderTime != null) ...[
              Text('·', style: TextStyle(fontSize: 12, color: muted)),
              Wrap(
                spacing: 4,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  Icon(Icons.schedule, size: 13, color: muted),
                  Text(formatClockTime(reminderTime, isAr: isAr), style: TextStyle(fontSize: 12, color: muted)),
                ],
              ),
            ],
          ],
        ),
        const SizedBox(height: 6),
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            if (loggedToday) const Padding(padding: EdgeInsets.only(top: 2, right: 6), child: Icon(Icons.check_circle, size: 18, color: teal)),
            Expanded(child: Text(habit.name(isAr ? Language.ar : Language.en), style: TextStyle(fontWeight: FontWeight.bold, fontSize: wide ? 20 : 18, height: 1.3))),
          ],
        ),
        const SizedBox(height: 6),
        Text(formatStreakDays(habit.streakDays, isAr), style: TextStyle(fontSize: wide ? 24 : 22, fontWeight: FontWeight.w800, color: const Color(0xFF14B8A6))),
      ],
    );

    final calendarBtn = SizedBox(
      width: 40,
      height: 40,
      child: OutlinedButton(
        onPressed: onCalendar,
        style: OutlinedButton.styleFrom(
          padding: EdgeInsets.zero,
          minimumSize: const Size(44, 44),
          side: BorderSide(color: isCalendarSelected ? teal : border),
          foregroundColor: isCalendarSelected ? const Color(0xFF0F766E) : muted,
          backgroundColor: isCalendarSelected ? (isDark ? const Color(0xFF0F2E2B) : const Color(0xFFF0FDFA)) : Colors.transparent,
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
        ),
        child: const Icon(Icons.calendar_month, size: 18),
      ),
    );

    final logBtn = ElevatedButton.icon(
      style: ElevatedButton.styleFrom(
        backgroundColor: loggedToday ? (isDark ? const Color(0xFF0F2E2B) : const Color(0xFFF0FDFA)) : (isDark ? const Color(0xFF0D9488) : const Color(0xFF1E293B)),
        foregroundColor: loggedToday ? const Color(0xFF0F766E) : Colors.white,
        side: loggedToday ? const BorderSide(color: Color(0xFF99F6E4)) : BorderSide.none,
        minimumSize: const Size(0, 44),
        padding: const EdgeInsets.symmetric(horizontal: 18),
        elevation: 0,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
      ),
      onPressed: onLog,
      icon: Icon(loggedToday ? Icons.check : Icons.add, size: 16),
      label: Text(loggedToday ? (isAr ? 'مكتمل اليوم' : 'Logged Today') : (isAr ? 'تسجيل اليوم' : 'Log Today'), style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600)),
    );

    return Container(
      padding: EdgeInsets.all(wide ? 24 : 16),
      decoration: BoxDecoration(
        color: loggedToday ? (isDark ? const Color(0xFF1B2A3B) : const Color(0xFFF0FDFA)) : Theme.of(context).cardColor,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: loggedToday ? AppTokens.softTealBorder(context) : border),
        boxShadow: AppTokens.cardShadow(context),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // header block
          if (wide)
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(child: infoBlock),
                const SizedBox(width: 16),
                Row(mainAxisSize: MainAxisSize.min, children: [calendarBtn, const SizedBox(width: 8), logBtn]),
              ],
            )
          else ...[
            infoBlock,
            const SizedBox(height: 12),
            Row(children: [calendarBtn, const SizedBox(width: 8), Expanded(child: logBtn)]),
          ],
          SizedBox(height: wide ? 20 : 16),
          ClipRRect(borderRadius: BorderRadius.circular(4), child: LinearProgressIndicator(value: progressPct / 100, backgroundColor: isDark ? const Color(0xFF1E293B) : const Color(0xFFF1F5F9), valueColor: const AlwaysStoppedAnimation(teal), minHeight: 8)),
          const SizedBox(height: 12),
          // milestones strip: dots on a thin track, like the web habit card
          SizedBox(
            width: double.infinity,
            height: 9,
            child: LayoutBuilder(builder: (context, c) {
              final track = isDark ? const Color(0xFF1E293B) : const Color(0xFFE2E8F0);
              return Stack(
                clipBehavior: Clip.none,
                children: [
                  Positioned(left: 0, right: 0, top: 3.5, child: Container(height: 2, color: track)),
                  for (final p in [25, 50, 75, 100])
                    Positioned(
                      top: 0,
                      left: (c.maxWidth * (isAr ? 1 - p / 100 : p / 100)).clamp(0.0, c.maxWidth - 8),
                      child: Container(
                        width: 8,
                        height: 8,
                        decoration: BoxDecoration(
                          shape: BoxShape.circle,
                          color: progressPct >= p ? teal : track,
                        ),
                      ),
                    ),
                ],
              );
            }),
          ),
          const SizedBox(height: 4),
          Row(
            children: [
              for (final p in [25, 50, 75, 100])
                Expanded(
                  child: Text(
                    '$p%',
                    textAlign: p == 25
                        ? (isAr ? TextAlign.left : TextAlign.right)
                        : (p == 100 ? (isAr ? TextAlign.right : TextAlign.left) : TextAlign.center),
                    style: TextStyle(fontSize: 9, color: progressPct >= p ? const Color(0xFF0F766E) : muted, fontWeight: progressPct >= p ? FontWeight.bold : FontWeight.normal),
                  ),
                ),
            ],
          ),
          const SizedBox(height: 12),
          Divider(height: 1, color: isDark ? const Color(0xFF2A374C) : const Color(0xFFF1F5F9)),
          const SizedBox(height: 8),
          Wrap(
            alignment: WrapAlignment.spaceBetween,
            crossAxisAlignment: WrapCrossAlignment.center,
            spacing: 8,
            runSpacing: 6,
            children: [
              if (latest != null)
                Wrap(
                  spacing: 10,
                  runSpacing: 2,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    Text.rich(TextSpan(children: [
                      TextSpan(text: '${isAr ? 'آخر مزاج' : 'Last mood'}: ', style: TextStyle(fontSize: 12, color: muted)),
                      TextSpan(text: '${latest.mood}/10', style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600)),
                    ])),
                    Text('·', style: TextStyle(fontSize: 12, color: muted)),
                    Text.rich(TextSpan(children: [
                      TextSpan(text: '${isAr ? 'شدة الرغبة' : 'Craving'}: ', style: TextStyle(fontSize: 12, color: muted)),
                      TextSpan(text: '${latest.craving}/10', style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600)),
                    ])),
                  ],
                )
              else
                const SizedBox.shrink(),
              Wrap(
                spacing: 4,
                runSpacing: 4,
                children: [
                  TextButton.icon(
                    style: TextButton.styleFrom(foregroundColor: const Color(0xFF3B82F6), padding: const EdgeInsets.symmetric(horizontal: 10), minimumSize: const Size(0, 40)),
                    onPressed: onDetails,
                    icon: const Icon(Icons.emoji_events, size: 14),
                    label: Text(isAr ? 'التفاصيل والإنجازات' : 'Details & achievements', style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600)),
                  ),
                  TextButton.icon(
                    style: TextButton.styleFrom(foregroundColor: muted, padding: const EdgeInsets.symmetric(horizontal: 10), minimumSize: const Size(0, 40)),
                    onPressed: () => vm.archiveHabit(habit.id),
                    icon: const Icon(Icons.archive_outlined, size: 14),
                    label: Text(isAr ? 'أرشفة' : 'Archive', style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600)),
                  ),
                  IconButton(
                    tooltip: isAr ? 'حذف العادة' : 'Delete habit',
                    visualDensity: VisualDensity.compact,
                    icon: Icon(Icons.delete_outline, size: 18, color: AppTokens.muted(context)),
                    onPressed: () => _confirmDelete(context, vm, habit, isAr),
                  ),
                ],
              ),
            ],
          ),
        ],
      ),
    );
  }

  void _confirmDelete(BuildContext context, AppStateViewModel vm, Habit h, bool isAr) {
    showDialog(
      context: context,
      builder: (_) => AlertDialog(
        title: Text(isAr ? 'حذف العادة؟' : 'Delete habit?'),
        content: Text(isAr ? 'هل أنت متأكد؟' : 'Are you sure?'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context), child: Text(isAr ? 'إلغاء' : 'Cancel')),
          ElevatedButton(style: ElevatedButton.styleFrom(backgroundColor: Colors.red), onPressed: () { vm.deleteHabit(h.id); Navigator.pop(context); }, child: Text(isAr ? 'حذف' : 'Delete', style: const TextStyle(color: Colors.white))),
        ],
      ),
    );
  }
}

class _ProofPanel extends StatelessWidget {
  const _ProofPanel({required this.isAr, required this.vm});
  final bool isAr;
  final AppStateViewModel vm;

  @override
  Widget build(BuildContext context) {
    final proofs = vm.habitProofs;
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(color: Theme.of(context).cardColor, borderRadius: BorderRadius.circular(16), border: Border.all(color: AppTokens.border(context))),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Wrap(
            spacing: 8,
            runSpacing: 4,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              Text(isAr ? 'التحقق من الإثبات' : 'Proof verification', style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16)),
              TextButton(onPressed: vm.selectAllHabitProofs, child: Text(isAr ? 'تحديد الكل' : 'Select all')),
              TextButton(onPressed: vm.clearHabitProofSelection, child: Text(isAr ? 'مسح' : 'Clear')),
            ],
          ),
          const SizedBox(height: 8),
          ...vm.activeHabits.map((h) {
            HabitProofRecord? p;
            for (final x in proofs) { if (x.habitId == h.id) { p = x; break; } }
            p ??= HabitProofRecord(habitId: h.id);
            return Container(
              margin: const EdgeInsets.only(bottom: 8),
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(color: AppTokens.nested(context), borderRadius: BorderRadius.circular(12), border: Border.all(color: AppTokens.border(context))),
              child: Wrap(
                spacing: 8,
                runSpacing: 4,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  Checkbox(value: p.selected, onChanged: (_) => vm.toggleHabitProofSelected(h.id)),
                  Text(h.name(isAr ? Language.ar : Language.en), style: const TextStyle(fontWeight: FontWeight.w600)),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                    decoration: BoxDecoration(color: p.status == ProofStatus.verified ? AppTokens.softEmerald(context) : (p.status == ProofStatus.rejected ? AppTokens.softRed(context) : AppTokens.nested(context)), borderRadius: BorderRadius.circular(8)),
                    child: Text(p.status == ProofStatus.verified ? (isAr ? 'تم التحقق' : 'Verified') : (p.status == ProofStatus.rejected ? (isAr ? 'مرفوض' : 'Rejected') : (isAr ? 'قيد الانتظار' : 'Pending')), style: const TextStyle(fontSize: 11)),
                  ),
                  ElevatedButton(
                    style: ElevatedButton.styleFrom(backgroundColor: const Color(0xFF3B82F6)),
                    onPressed: () => vm.updateHabitProof(h.id, status: ProofStatus.verified, aiConfidence: 0.9, aiFeedback: isAr ? 'تم التحقق' : 'Verified'),
                    child: Text(isAr ? 'تحقق' : 'Verify', style: const TextStyle(color: Colors.white, fontSize: 11)),
                  ),
                ],
              ),
            );
          }),
        ],
      ),
    );
  }
}

class _HabitCalendar extends StatelessWidget {
  const _HabitCalendar({required this.isAr, required this.habits, required this.selectedHabitId, required this.onSelect});
  final bool isAr;
  final List<Habit> habits;
  final String selectedHabitId;
  final ValueChanged<String> onSelect;

  @override
  Widget build(BuildContext context) {
    if (habits.isEmpty) {
      return Container(
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(color: Theme.of(context).cardColor, borderRadius: BorderRadius.circular(16), border: Border.all(color: AppTokens.border(context))),
        child: Row(
          children: [
            const Icon(Icons.calendar_month, color: Color(0xFF14B8A6)),
            const SizedBox(width: 8),
            Expanded(child: Text(isAr ? 'التقويم الشهري — أضف عادة لعرض سجلاتها' : 'Monthly calendar — add a habit to see its logs', style: TextStyle(fontSize: 12, color: AppTokens.textSecondary(context)))),
          ],
        ),
      );
    }
    final now = DateTime.now();
    final daysInMonth = DateTime(now.year, now.month + 1, 0).day;
    Habit? selected;
    for (final h in habits) {
      if (h.id == selectedHabitId) { selected = h; break; }
    }
    selected ??= habits.isNotEmpty ? habits.first : null;
    if (selected == null) {
      return Container(
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(color: Theme.of(context).cardColor, borderRadius: BorderRadius.circular(16), border: Border.all(color: AppTokens.border(context))),
        child: Text(isAr ? 'لا توجد عادات' : 'No habits', style: TextStyle(fontSize: 12, color: AppTokens.textSecondary(context))),
      );
    }
    final loggedDays = <int>{};
    for (final ci in selected.checkIns) {
      if (ci.dateKey != null) {
        try {
          final d = DateTime.parse(ci.dateKey!);
          if (d.month == now.month && d.year == now.year) loggedDays.add(d.day);
        } catch (_) {}
      }
    }
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(color: Theme.of(context).cardColor, borderRadius: BorderRadius.circular(16), border: Border.all(color: AppTokens.border(context))),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Wrap(
            spacing: 8,
            runSpacing: 4,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              const Icon(Icons.calendar_month, color: Color(0xFF14B8A6)),
              Text(isAr ? 'التقويم الشهري' : 'Monthly calendar', style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16)),
              if (habits.isNotEmpty)
                DropdownButton<String>(
                  value: selectedHabitId.isEmpty ? habits.first.id : selectedHabitId,
                  items: habits.map((h) => DropdownMenuItem(value: h.id, child: Text(h.name(isAr ? Language.ar : Language.en), style: const TextStyle(fontSize: 12)))).toList(),
                  onChanged: (v) { if (v != null) onSelect(v); },
                ),
            ],
          ),
          const SizedBox(height: 8),
          Text(formatMonthYear(now, isAr: isAr), style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppTokens.textSecondary(context))),
          const SizedBox(height: 8),
          // Keep the day cells compact like the web calendar instead of letting
          // seven columns stretch into huge squares on wide screens.
          Center(
            child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 420),
            child: Column(
              children: [
                Row(
                  children: weekdayLabels(isAr: isAr)
                      .map((d) => Expanded(
                            child: Center(
                              child: Text(d, style: TextStyle(fontSize: 10, fontWeight: FontWeight.w600, color: AppTokens.muted(context))),
                            ),
                          ))
                      .toList(),
                ),
                const SizedBox(height: 4),
                GridView.builder(
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(crossAxisCount: 7, mainAxisSpacing: 4, crossAxisSpacing: 4, childAspectRatio: 1.5),
            itemCount: daysInMonth,
            itemBuilder: (_, i) {
              final day = i + 1;
              final logged = loggedDays.contains(day);
              final isToday = day == now.day;
              return Container(
                alignment: Alignment.center,
                decoration: BoxDecoration(color: logged ? const Color(0xFF14B8A6) : (isToday ? AppTokens.softTeal(context) : AppTokens.nested(context)), borderRadius: BorderRadius.circular(8)),
                child: Text('$day', style: TextStyle(fontSize: 11, fontWeight: isToday ? FontWeight.bold : FontWeight.normal, color: logged ? Colors.white : AppTokens.textSecondary(context))),
              );
            },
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