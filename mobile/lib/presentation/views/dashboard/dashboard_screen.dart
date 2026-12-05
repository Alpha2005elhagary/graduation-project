import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';
import 'package:provider/provider.dart';

import '../../../core/theme/app_tokens.dart';
import '../../../core/routing/app_router.dart';
import '../../../core/utils/date_helpers.dart';
import '../../../core/utils/time_format.dart';

import '../../../domain/entities/entities.dart';
import '../../../presentation/viewmodels/app_state_view_model.dart';
import '../../../presentation/widgets/sidebar_layout.dart';

class DashboardScreen extends StatefulWidget {
  const DashboardScreen({super.key});

  @override
  State<DashboardScreen> createState() => _DashboardScreenState();
}

class _DashboardScreenState extends State<DashboardScreen> {
  bool _editingWhy = false;
  final _whyCtrl = TextEditingController();

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) context.read<AppStateViewModel>().maybeShowGuide();
    });
  }

  @override
  Widget build(BuildContext context) {
    final vm = context.watch<AppStateViewModel>();
    final isAr = vm.lang == Language.ar;
    final todayKey = todayDateKey();
    final completedToday = vm.activeHabits.where((h) => isHabitLoggedToday(h, todayKey)).length;
    final total = vm.activeHabits.length;
    final ratio = total > 0 ? completedToday / total : 0.0;
    final incompleteTasks = vm.tasks.where((t) => !t.completed).length;
    final isHighRisk = vm.insight.riskPercent >= 60;

    final contentWidth = MediaQuery.sizeOf(context).width;
    final hPad = ((contentWidth - 900) / 2).clamp(16.0, 1200.0);
    // Web uses space-y-6 on phones and space-y-8 from sm up.
    final gap = contentWidth >= 640 ? 32.0 : 24.0;

    return SidebarLayout(
      child: ListView(
        padding: EdgeInsets.fromLTRB(hPad, 16, hPad, 16),
        children: [
          // Header with completion ring
          _Header(isAr: isAr, userName: vm.userName, completed: completedToday, total: total, ratio: ratio),
          SizedBox(height: gap),

          // Why you started
          _WhyStartedCard(
            isAr: isAr,
            displayed: vm.userProfileText.trim().isEmpty
                ? (vm.activeHabits.isNotEmpty ? vm.activeHabits.first.motivationWhy?.trim() ?? '' : '')
                : vm.userProfileText.trim(),
            editing: _editingWhy,
            controller: _whyCtrl,
            onEdit: () {
              _whyCtrl.text = vm.userProfileText.trim().isEmpty
                  ? (vm.activeHabits.isNotEmpty ? vm.activeHabits.first.motivationWhy?.trim() ?? '' : '')
                  : vm.userProfileText.trim();
              setState(() => _editingWhy = true);
            },
            onCancel: () => setState(() => _editingWhy = false),
            onSave: () {
              vm.setUserProfileText(_whyCtrl.text.trim());
              setState(() => _editingWhy = false);
            },
          ),
          SizedBox(height: gap),

          // Smart alert
          _SmartAlertCard(
            isAr: isAr,
            isHighRisk: isHighRisk,
            riskPercent: vm.insight.riskPercent,
            headline: isAr ? vm.insight.headlineAr : vm.insight.headlineEn,
            recommendation: isAr ? vm.insight.recommendationAr : vm.insight.recommendationEn,
            onRefresh: vm.refreshInsight,
            onBreathe: () => _showBreathing(context, vm, isAr),
          ),
          SizedBox(height: gap),

          // Habits
          _SectionHeader(
            isAr: isAr,
            icon: Icons.local_fire_department,
            iconColor: const Color(0xFF14B8A6),
            title: isAr ? 'العادات اليومية' : 'Daily habits',
            count: '${vm.activeHabits.length}',
            actionLabel: isAr ? 'العادات' : 'Habits',
            onAction: () => context.go(AppRouter.habits),
          ),
          const SizedBox(height: 8),
          if (vm.activeHabits.isEmpty)
            _EmptyCard(isAr: isAr, text: isAr ? 'لا توجد عادات' : 'No habits', button: isAr ? 'العادات' : 'Habits', onPressed: () => context.go(AppRouter.habits))
          else
            ...vm.activeHabits.map((h) => _HabitRow(
                  habit: h,
                  isAr: isAr,
                  doneToday: isHabitLoggedToday(h, todayKey),
                  onDone: () => vm.logHabit(h.id, CheckInOutcome.succeeded, 8, 2, ''),
                  onUndo: () => vm.undoHabitToday(h.id),
                )),
          SizedBox(height: gap),

          // Tasks
          _SectionHeader(
            isAr: isAr,
            icon: Icons.check_circle,
            iconColor: const Color(0xFF3B82F6),
            title: isAr ? 'مهام اليوم' : "Today's Tasks",
            count: '$incompleteTasks / ${vm.tasks.length}',
            actionLabel: isAr ? 'عرض كل المهام' : 'View all tasks',
            onAction: () => context.go(AppRouter.tasks),
          ),
          const SizedBox(height: 8),
          if (vm.tasks.isEmpty)
            _EmptyCard(isAr: isAr, text: isAr ? 'لا توجد مهام' : 'No tasks', button: isAr ? 'المهام' : 'Tasks', onPressed: () => context.go(AppRouter.tasks))
          else
            ...vm.tasks.map((t) => _TaskCard(task: t, isAr: isAr, vm: vm)),
        ],
      ),
    );
  }

  void _showBreathing(BuildContext context, AppStateViewModel vm, bool isAr) {
    showDialog(
      context: context,
      barrierDismissible: false,
      builder: (_) => _BreathingDialog(isAr: isAr),
    );
  }
}

class _Header extends StatelessWidget {
  const _Header({required this.isAr, required this.userName, required this.completed, required this.total, required this.ratio});
  final bool isAr;
  final String userName;
  final int completed;
  final int total;
  final double ratio;

  @override
  Widget build(BuildContext context) {
    final now = DateTime.now();
    final rawDate = DateFormat('EEEE، d MMMM', isAr ? 'ar' : 'en').format(now);
    final dateStr = isAr ? toArabicDigits(rawDate) : rawDate;
    final hour = now.hour;
    final greeting = hour < 12
        ? (isAr ? 'صباح الخير،' : 'Good morning,')
        : hour < 17
            ? (isAr ? 'يوم سعيد،' : 'Good afternoon,')
            : (isAr ? 'مساء الخير،' : 'Good evening,');
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final wide = MediaQuery.sizeOf(context).width >= 640;
    final titleBlock = Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(dateStr, style: TextStyle(fontSize: 12, color: Theme.of(context).colorScheme.onSurface.withValues(alpha: 0.6))),
        const SizedBox(height: 6),
        Text('$greeting $userName 👋', style: TextStyle(fontSize: wide ? 30 : 24, fontWeight: FontWeight.bold, color: Theme.of(context).colorScheme.onSurface)),
        const SizedBox(height: 6),
        Text(isAr ? 'ملخص يومك ومسار التقدم' : 'Your daily overview and streak progress', style: TextStyle(fontSize: 14, color: Theme.of(context).colorScheme.onSurface.withValues(alpha: 0.6))),
      ],
    );
    final ringBlock = Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        SizedBox(
          width: 44, height: 44,
          child: Stack(
            alignment: Alignment.center,
            children: [
              CircularProgressIndicator(
                value: ratio,
                strokeWidth: 3.5,
                backgroundColor: isDark ? const Color(0xFF334155) : const Color(0xFFE2E8F0),
                valueColor: const AlwaysStoppedAnimation(Color(0xFF14B8A6)),
                strokeCap: StrokeCap.round,
              ),
              Text('$completed/$total', style: TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: Theme.of(context).colorScheme.onSurface)),
            ],
          ),
        ),
        const SizedBox(width: 12),
        SizedBox(width: 220, child: Text('$completed/$total ${isAr ? 'عادات مكتملة اليوم' : 'habits completed today'}', softWrap: true, style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: Theme.of(context).colorScheme.onSurface))),
      ],
    );
    return Container(
      padding: EdgeInsets.only(bottom: wide ? 24 : 20),
      decoration: BoxDecoration(border: Border(bottom: BorderSide(color: isDark ? const Color(0xFF2A374C) : const Color(0xFFE2E8F0)))),
      child: wide
          ? Row(
              crossAxisAlignment: CrossAxisAlignment.end,
              children: [Expanded(child: titleBlock), const SizedBox(width: 16), ringBlock],
            )
          : Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [titleBlock, const SizedBox(height: 16), ringBlock],
            ),
    );
  }
}

class _WhyStartedCard extends StatelessWidget {
  const _WhyStartedCard({required this.isAr, required this.displayed, required this.editing, required this.controller, required this.onEdit, required this.onCancel, required this.onSave});
  final bool isAr;
  final String displayed;
  final bool editing;
  final TextEditingController controller;
  final VoidCallback onEdit;
  final VoidCallback onCancel;
  final VoidCallback onSave;

  @override
  Widget build(BuildContext context) {
    final wide = MediaQuery.sizeOf(context).width >= 640;
    return Container(
      padding: EdgeInsets.all(wide ? 24 : 16),
      decoration: BoxDecoration(
        color: Theme.of(context).cardColor,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppTokens.softTealBorder(context)),
        boxShadow: AppTokens.cardShadow(context),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 40, height: 40,
                decoration: BoxDecoration(color: AppTokens.softTeal(context), borderRadius: BorderRadius.circular(12), border: Border.all(color: AppTokens.softTealBorder(context))),
                child: const Icon(Icons.explore, color: Color(0xFF14B8A6), size: 20),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Wrap(
                  crossAxisAlignment: WrapCrossAlignment.center,
                  spacing: 6,
                  children: [
                    Text(isAr ? 'لماذا بدأت؟' : 'Why you started', style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16)),
                    Text('·', style: TextStyle(color: Theme.of(context).brightness == Brightness.dark ? const Color(0xFF475569) : const Color(0xFFCBD5E1))),
                    Text(isAr ? 'دافعك الأساسي في كل خطوة' : 'Your core motivation', style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: Color(0xFF0F766E))),
                  ],
                ),
              ),
              if (!editing)
                OutlinedButton.icon(
                  onPressed: onEdit,
                  icon: const Icon(Icons.edit, size: 14, color: Color(0xFF14B8A6)),
                  label: Text(isAr ? 'تعديل' : 'Edit', style: const TextStyle(fontSize: 12)),
                ),
            ],
          ),
          const SizedBox(height: 12),
          if (!editing)
            Text(
              displayed.isEmpty
                  ? (isAr
                      ? 'أضف رسالتك الشخصية لتذكّر نفسك دائماً لماذا بدأت هذه الرحلة.'
                      : 'Add your personal note to remind yourself why you started this journey.')
                  : '“$displayed”',
              style: const TextStyle(fontSize: 14, color: Color(0xFF334155)),
            ),
          if (editing) ...[
            TextField(controller: controller, maxLines: 3, decoration: const InputDecoration(border: OutlineInputBorder())),
            const SizedBox(height: 8),
            Row(
              mainAxisAlignment: MainAxisAlignment.end,
              children: [
                TextButton(onPressed: onCancel, child: Text(isAr ? 'إلغاء' : 'Cancel')),
                const SizedBox(width: 8),
                ElevatedButton(onPressed: onSave, style: ElevatedButton.styleFrom(backgroundColor: const Color(0xFF14B8A6)), child: Text(isAr ? 'حفظ' : 'Save', style: const TextStyle(color: Colors.white))),
              ],
            ),
          ],
        ],
      ),
    );
  }
}

class _SmartAlertCard extends StatelessWidget {
  const _SmartAlertCard({required this.isAr, required this.isHighRisk, required this.riskPercent, required this.headline, required this.recommendation, required this.onRefresh, required this.onBreathe});
  final bool isAr;
  final bool isHighRisk;
  final int riskPercent;
  final String headline;
  final String recommendation;
  final VoidCallback onRefresh;
  final VoidCallback onBreathe;

  @override
  Widget build(BuildContext context) {
    final accent = isHighRisk ? const Color(0xFFF59E0B) : const Color(0xFF14B8A6);
    final wide = MediaQuery.sizeOf(context).width >= 640;
    final titleColor = isHighRisk ? const Color(0xFFB45309) : const Color(0xFF0F766E);
    final badge = Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 2),
      decoration: BoxDecoration(
        color: isHighRisk ? AppTokens.softAmber(context) : AppTokens.softTeal(context),
        borderRadius: BorderRadius.circular(8),
        border: Border.all(color: isHighRisk ? AppTokens.softAmberBorder(context) : AppTokens.softTealBorder(context)),
      ),
      child: Text('$riskPercent%', style: TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: titleColor)),
    );
    final infoGroup = Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Container(
          width: 40, height: 40,
          decoration: BoxDecoration(color: isHighRisk ? AppTokens.softAmber(context) : AppTokens.softTeal(context), borderRadius: BorderRadius.circular(12), border: Border.all(color: isHighRisk ? AppTokens.softAmberBorder(context) : AppTokens.softTealBorder(context))),
          child: Icon(Icons.shield, color: accent, size: 20),
        ),
        const SizedBox(width: 12),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Wrap(
                spacing: 8,
                runSpacing: 4,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  Text(isAr ? 'التنبيه الواعي' : 'Smart alert', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 12, color: titleColor)),
                  Text('·', style: TextStyle(fontSize: 12, color: Theme.of(context).colorScheme.onSurface.withValues(alpha: 0.3))),
                  badge,
                ],
              ),
              const SizedBox(height: 8),
              Text(headline, style: TextStyle(fontWeight: FontWeight.bold, fontSize: wide ? 18 : 16, height: 1.3)),
              const SizedBox(height: 4),
              Text(recommendation, style: TextStyle(fontSize: wide ? 14 : 12, height: 1.5, color: const Color(0xFF475569))),
            ],
          ),
        ),
      ],
    );
    final refreshBtn = OutlinedButton.icon(
      onPressed: onRefresh,
      icon: const Icon(Icons.refresh, size: 14),
      label: Text(isAr ? 'تحديث التحليل' : 'Refresh insight', style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600)),
      style: OutlinedButton.styleFrom(
        foregroundColor: const Color(0xFF475569),
        backgroundColor: Theme.of(context).scaffoldBackgroundColor,
        side: BorderSide(color: AppTokens.border(context)),
        minimumSize: Size(0, wide ? 38 : 44),
        padding: const EdgeInsets.symmetric(horizontal: 12),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
      ),
    );
    return Container(
      padding: EdgeInsets.all(wide ? 24 : 16),
      decoration: BoxDecoration(
        color: Theme.of(context).cardColor,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: isHighRisk ? AppTokens.softAmberBorder(context) : AppTokens.softTealBorder(context)),
        boxShadow: AppTokens.cardShadow(context),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (wide)
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [Expanded(child: infoGroup), const SizedBox(width: 16), refreshBtn],
            )
          else ...[
            infoGroup,
            const SizedBox(height: 12),
            Align(alignment: AlignmentDirectional.centerStart, child: refreshBtn),
          ],
          const SizedBox(height: 16),
          Divider(height: 1, color: Theme.of(context).brightness == Brightness.dark ? const Color(0xFF2E3D54) : const Color(0xFFF1F5F9)),
          const SizedBox(height: 16),
          SizedBox(
            width: double.infinity,
            child: ElevatedButton.icon(
              onPressed: onBreathe,
              icon: const Icon(Icons.air, size: 16),
              label: Text(isAr ? 'ابدأ التمرين' : 'Start exercise'),
              style: ElevatedButton.styleFrom(backgroundColor: const Color(0xFF14B8A6), foregroundColor: Colors.white, minimumSize: const Size(0, 44)),
            ),
          ),
        ],
      ),
    );
  }
}

class _SectionHeader extends StatelessWidget {
  const _SectionHeader({required this.isAr, required this.icon, required this.iconColor, required this.title, required this.count, required this.actionLabel, required this.onAction});
  final bool isAr;
  final IconData icon;
  final Color iconColor;
  final String title;
  final String count;
  final String actionLabel;
  final VoidCallback onAction;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Container(width: 32, height: 32, decoration: BoxDecoration(color: iconColor.withValues(alpha: 0.1), borderRadius: BorderRadius.circular(12), border: Border.all(color: iconColor.withValues(alpha: 0.3))), child: Icon(icon, color: iconColor, size: 16)),
        const SizedBox(width: 8),
        Text(title, style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16)),
        const SizedBox(width: 8),
        Text(count, style: TextStyle(fontSize: 12, color: AppTokens.textSecondary(context))),
        const Spacer(),
        TextButton(
          onPressed: onAction,
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(actionLabel, style: TextStyle(color: iconColor, fontWeight: FontWeight.w600)),
              const SizedBox(width: 4),
              Icon(isAr ? Icons.arrow_back : Icons.arrow_forward, size: 15, color: iconColor),
            ],
          ),
        ),
      ],
    );
  }
}

class _EmptyCard extends StatelessWidget {
  const _EmptyCard({required this.isAr, required this.text, required this.button, required this.onPressed});
  final bool isAr;
  final String text;
  final String button;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(color: Theme.of(context).cardColor, borderRadius: BorderRadius.circular(16), border: Border.all(color: AppTokens.border(context))),
      child: Row(
        children: [
          Expanded(child: Text(text, style: TextStyle(color: AppTokens.textSecondary(context)))),
          ElevatedButton(onPressed: onPressed, style: ElevatedButton.styleFrom(backgroundColor: const Color(0xFF14B8A6)), child: Text(button, style: const TextStyle(color: Colors.white))),
        ],
      ),
    );
  }
}

class _HabitRow extends StatelessWidget {
  const _HabitRow({required this.habit, required this.isAr, required this.doneToday, required this.onDone, required this.onUndo});
  final Habit habit;
  final bool isAr;
  final bool doneToday;
  final VoidCallback onDone;
  final VoidCallback onUndo;

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final bordered = doneToday ? AppTokens.softTealBorder(context) : (isDark ? const Color(0xFF2E3D54) : const Color(0xFFE2E8F0));
    final isQuit = habit.type == HabitType.quit;
    final isMind = habit.category == HabitCategory.mind;
    final icon = isQuit ? Icons.shield_outlined : (isMind ? Icons.auto_awesome : Icons.local_fire_department);
    // Labeled actions are crushed on phones; fall back to icon-only there.
    final compact = MediaQuery.sizeOf(context).width < 400;
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 16),
      decoration: BoxDecoration(
        color: doneToday ? (isDark ? const Color(0xFF182235) : const Color(0xFFF0FDFA)) : Theme.of(context).cardColor,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: bordered),
        boxShadow: AppTokens.cardShadow(context),
      ),
      child: Row(
        children: [
          Container(
            width: 42, height: 42,
            decoration: BoxDecoration(
              color: isQuit ? AppTokens.softAmber(context) : AppTokens.softTeal(context),
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: isQuit ? AppTokens.softAmberBorder(context) : AppTokens.softTealBorder(context)),
            ),
            child: Icon(icon, color: isQuit ? const Color(0xFFF59E0B) : const Color(0xFF14B8A6), size: 20),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(habit.name(isAr ? Language.ar : Language.en), style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 15)),
                const SizedBox(height: 2),
                Row(
                  children: [
                    const Icon(Icons.local_fire_department, size: 14, color: Color(0xFFF59E0B)),
                    const SizedBox(width: 4),
                    Text(formatStreakDays(habit.streakDays, isAr), style: const TextStyle(fontSize: 12, color: Color(0xFF0F766E), fontWeight: FontWeight.bold)),
                  ],
                ),
              ],
            ),
          ),
          const SizedBox(width: 8),
          if (compact) ...[
            IconButton(
              onPressed: doneToday ? null : onDone,
              tooltip: isAr ? 'تم اليوم' : 'Done today',
              style: IconButton.styleFrom(
                backgroundColor: doneToday ? AppTokens.softTeal(context) : const Color(0xFF14B8A6),
                foregroundColor: doneToday ? const Color(0xFF0F766E) : Colors.white,
                disabledBackgroundColor: AppTokens.softTeal(context),
                disabledForegroundColor: const Color(0xFF0F766E),
                minimumSize: const Size(40, 40),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
              ),
              icon: const Icon(Icons.check, size: 18),
            ),
            IconButton(
              onPressed: doneToday ? onUndo : null,
              tooltip: isAr ? 'تراجع' : 'Undo',
              style: IconButton.styleFrom(
                foregroundColor: doneToday ? const Color(0xFFB45309) : const Color(0xFF94A3B8),
                side: BorderSide(color: doneToday ? AppTokens.softAmberBorder(context) : bordered),
                backgroundColor: doneToday ? AppTokens.softAmber(context) : Colors.transparent,
                minimumSize: const Size(40, 40),
              ),
              icon: const Icon(Icons.undo, size: 16),
            ),
          ] else ...[
            ElevatedButton.icon(
              onPressed: doneToday ? null : onDone,
              icon: const Icon(Icons.check, size: 16),
              label: Text(doneToday ? (isAr ? 'تم اليوم' : 'Done today') : (isAr ? 'تم' : 'Done')),
              style: ElevatedButton.styleFrom(
                elevation: 0,
                backgroundColor: doneToday ? AppTokens.softTeal(context) : const Color(0xFF14B8A6),
                foregroundColor: doneToday ? const Color(0xFF0F766E) : Colors.white,
                disabledBackgroundColor: AppTokens.softTeal(context),
                disabledForegroundColor: const Color(0xFF0F766E),
                minimumSize: const Size(0, 40),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
              ),
            ),
            const SizedBox(width: 8),
            OutlinedButton.icon(
              onPressed: doneToday ? onUndo : null,
              icon: const Icon(Icons.undo, size: 14),
              label: Text(isAr ? 'تراجع' : 'Undo', style: const TextStyle(fontSize: 12)),
              style: OutlinedButton.styleFrom(
                minimumSize: const Size(0, 40),
                foregroundColor: doneToday ? const Color(0xFFB45309) : const Color(0xFF94A3B8),
                side: BorderSide(color: doneToday ? AppTokens.softAmberBorder(context) : bordered),
                backgroundColor: doneToday ? AppTokens.softAmber(context) : Colors.transparent,
              ),
            ),
          ],
        ],
      ),
    );
  }
}

class _TaskCard extends StatefulWidget {
  const _TaskCard({required this.task, required this.isAr, required this.vm});
  final TaskItem task;
  final bool isAr;
  final AppStateViewModel vm;

  @override
  State<_TaskCard> createState() => _TaskCardState();
}

class _TaskCardState extends State<_TaskCard> {
  bool _editingTime = false;
  bool _addingSub = false;
  final _subCtrl = TextEditingController();

  @override
  void dispose() {
    _subCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final task = widget.task;
    final isAr = widget.isAr;
    final vm = widget.vm;
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final border = isDark ? const Color(0xFF2E3D54) : const Color(0xFFE2E8F0);
    final sub = task.subTasks;
    final doneSub = sub.where((s) => s.completed).length;
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
      decoration: BoxDecoration(color: Theme.of(context).cardColor, borderRadius: BorderRadius.circular(16), border: Border.all(color: border), boxShadow: AppTokens.cardShadow(context)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              GestureDetector(
                onTap: () => vm.toggleTask(task.id),
                child: Container(
                  width: 24, height: 24,
                  decoration: BoxDecoration(
                    color: task.completed ? const Color(0xFF14B8A6) : Colors.transparent,
                    borderRadius: BorderRadius.circular(6),
                    border: Border.all(color: task.completed ? const Color(0xFF14B8A6) : const Color(0xFFCBD5E1)),
                  ),
                  child: task.completed ? const Icon(Icons.check, size: 16, color: Colors.white) : null,
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      task.title(isAr ? Language.ar : Language.en),
                      style: TextStyle(
                        fontWeight: FontWeight.w600,
                        fontSize: 14,
                        decoration: task.completed ? TextDecoration.lineThrough : null,
                        color: task.completed ? const Color(0xFF94A3B8) : (isDark ? const Color(0xFFE2E8F0) : const Color(0xFF1E293B)),
                      ),
                    ),
                    if (sub.isNotEmpty)
                      Padding(
                        padding: const EdgeInsets.only(top: 2),
                        child: Text('$doneSub/${sub.length}', style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: Color(0xFF0F766E))),
                      ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          Wrap(
            alignment: WrapAlignment.end,
            spacing: 8,
            runSpacing: 6,
            children: [
              OutlinedButton.icon(
                onPressed: () => setState(() => _addingSub = !_addingSub),
                icon: Icon(Icons.playlist_add, size: 15, color: _addingSub ? const Color(0xFF3B82F6) : const Color(0xFF64748B)),
                label: Text(isAr ? 'مهمة فرعية' : 'Subtask', style: const TextStyle(fontSize: 11)),
                style: OutlinedButton.styleFrom(
                  minimumSize: const Size(0, 34),
                  padding: const EdgeInsets.symmetric(horizontal: 10),
                  side: BorderSide(color: _addingSub ? const Color(0xFF3B82F6) : border),
                  backgroundColor: _addingSub ? const Color(0xFFEFF6FF) : Colors.transparent,
                ),
              ),
              OutlinedButton.icon(
                onPressed: () => setState(() => _editingTime = !_editingTime),
                icon: const Icon(Icons.access_time, size: 14, color: Color(0xFF14B8A6)),
                label: Text(
                  '${task.durationMinutes} ${isAr ? 'د' : 'm'}${task.scheduledTime != null && task.scheduledTime!.isNotEmpty ? ' · ${task.scheduledTime}' : ''}',
                  style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600),
                ),
                style: OutlinedButton.styleFrom(
                  minimumSize: const Size(0, 34),
                  padding: const EdgeInsets.symmetric(horizontal: 10),
                  side: BorderSide(color: _editingTime ? const Color(0xFF14B8A6) : border),
                  backgroundColor: _editingTime ? const Color(0xFFF0FDFA) : Colors.transparent,
                ),
              ),
            ],
          ),
          if (_editingTime) ...[
            const SizedBox(height: 8),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
              decoration: BoxDecoration(color: isDark ? const Color(0xFF111A2B) : const Color(0xFFF8FAFC), borderRadius: BorderRadius.circular(12), border: Border.all(color: AppTokens.softTealBorder(context))),
              child: Row(
                children: [
                  Text(isAr ? 'المدة:' : 'Duration:', style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600)),
                  const Spacer(),
                  IconButton(
                    visualDensity: VisualDensity.compact,
                    onPressed: () => vm.updateTaskTime(task.id, (task.durationMinutes - 5).clamp(5, 240), task.scheduledTime),
                    icon: const Icon(Icons.remove, size: 16),
                  ),
                  Text('${task.durationMinutes}', style: const TextStyle(fontWeight: FontWeight.bold)),
                  IconButton(
                    visualDensity: VisualDensity.compact,
                    onPressed: () => vm.updateTaskTime(task.id, (task.durationMinutes + 5).clamp(5, 240), task.scheduledTime),
                    icon: const Icon(Icons.add, size: 16),
                  ),
                  const SizedBox(width: 8),
                  OutlinedButton.icon(
                    onPressed: () {
                      final now = TimeOfDay.now();
                      showTimePicker(
                        context: context,
                        initialTime: TimeOfDay(hour: now.hour, minute: now.minute),
                      ).then((picked) {
                        if (picked != null) {
                          final h = picked.hourOfPeriod == 0 ? 12 : picked.hourOfPeriod;
                          final ampm = picked.period == DayPeriod.am ? (isAr ? 'ص' : 'AM') : (isAr ? 'م' : 'PM');
                          final t = '${h.toString().padLeft(2, '0')}:${picked.minute.toString().padLeft(2, '0')} $ampm';
                          vm.updateTaskTime(task.id, task.durationMinutes, t);
                        }
                      });
                    },
                    icon: const Icon(Icons.schedule, size: 14),
                    label: Text(task.scheduledTime?.isNotEmpty == true ? task.scheduledTime! : (isAr ? 'الوقت' : 'Time'), style: const TextStyle(fontSize: 11)),
                    style: OutlinedButton.styleFrom(minimumSize: const Size(0, 34)),
                  ),
                  if (task.scheduledTime != null && task.scheduledTime!.isNotEmpty)
                    IconButton(
                      tooltip: isAr ? 'مسح الوقت' : 'Clear time',
                      visualDensity: VisualDensity.compact,
                      onPressed: () => vm.updateTaskTime(task.id, task.durationMinutes, null),
                      icon: Icon(Icons.close, size: 14, color: AppTokens.muted(context)),
                    ),
                ],
              ),
            ),
            const SizedBox(height: 6),
            Wrap(
              spacing: 6,
              runSpacing: 6,
              children: [
                for (final preset in [10, 15, 25, 45])
                  GestureDetector(
                    onTap: () => vm.updateTaskTime(task.id, preset, task.scheduledTime),
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                      decoration: BoxDecoration(
                        color: task.durationMinutes == preset ? const Color(0xFF14B8A6) : (isDark ? const Color(0xFF182235) : Colors.white),
                        borderRadius: BorderRadius.circular(8),
                        border: Border.all(color: task.durationMinutes == preset ? const Color(0xFF14B8A6) : border),
                      ),
                      child: Text('$preset', style: TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: task.durationMinutes == preset ? Colors.white : const Color(0xFF475569))),
                    ),
                  ),
              ],
            ),
          ],
          if (_addingSub) ...[
            const SizedBox(height: 8),
            Row(
              children: [
                Expanded(
                  child: TextField(
                    controller: _subCtrl,
                    decoration: InputDecoration(hintText: isAr ? 'مهمة فرعية...' : 'Subtask...', isDense: true, border: OutlineInputBorder(borderRadius: BorderRadius.circular(12))),
                    onSubmitted: (_) {
                      final t = _subCtrl.text.trim();
                      if (t.isNotEmpty) {
                        vm.addSubTask(task.id, t);
                        _subCtrl.clear();
                      }
                    },
                  ),
                ),
                const SizedBox(width: 8),
                ElevatedButton(
                  style: ElevatedButton.styleFrom(backgroundColor: const Color(0xFF3B82F6), minimumSize: const Size(0, 44)),
                  onPressed: () {
                    final t = _subCtrl.text.trim();
                    if (t.isNotEmpty) {
                      vm.addSubTask(task.id, t);
                      _subCtrl.clear();
                    }
                  },
                  child: Text(isAr ? 'إضافة' : 'Add', style: const TextStyle(color: Colors.white, fontSize: 11)),
                ),
              ],
            ),
          ],
          if (sub.isNotEmpty) ...[
            const SizedBox(height: 8),
            ...sub.map((s) => Padding(
                  padding: const EdgeInsetsDirectional.only(start: 36, bottom: 3),
                  child: Row(
                    children: [
                      GestureDetector(
                        onTap: () => vm.toggleSubTask(task.id, s.id),
                        child: Container(
                          width: 16, height: 16,
                          decoration: BoxDecoration(color: s.completed ? const Color(0xFF14B8A6) : Colors.transparent, borderRadius: BorderRadius.circular(4), border: Border.all(color: s.completed ? const Color(0xFF14B8A6) : const Color(0xFFCBD5E1))),
                          child: s.completed ? const Icon(Icons.check, size: 11, color: Colors.white) : null,
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(child: Text(s.title, style: TextStyle(fontSize: 12, decoration: s.completed ? TextDecoration.lineThrough : null, color: s.completed ? const Color(0xFF94A3B8) : (isDark ? Colors.white70 : const Color(0xFF475569))))),
                    ],
                  ),
                )),
          ],
        ],
      ),
    );
  }
}

class _BreathingDialog extends StatefulWidget {
  const _BreathingDialog({required this.isAr});
  final bool isAr;

  @override
  State<_BreathingDialog> createState() => _BreathingDialogState();
}

class _BreathingDialogState extends State<_BreathingDialog> with SingleTickerProviderStateMixin {
  late final AnimationController _ctrl;
  int _phase = 0; // 0 inhale, 1 hold, 2 exhale
  int _remaining = 4;
  bool _running = false;
  final _durations = [4, 7, 8];

  @override
  void initState() {
    super.initState();
    _ctrl = AnimationController(vsync: this, duration: const Duration(seconds: 4));
  }

  @override
  void dispose() {
    _ctrl.dispose();
    super.dispose();
  }

  void _start() {
    setState(() {
      _running = true;
      _phase = 0;
      _remaining = _durations[0];
    });
    _tick();
  }

  void _tick() {
    if (!mounted || !_running) return;
    Future.delayed(const Duration(seconds: 1), () {
      if (!mounted || !_running) return;
      setState(() {
        _remaining--;
        if (_remaining <= 0) {
          _phase = (_phase + 1) % 3;
          _remaining = _durations[_phase];
          if (_phase == 0) {
            _ctrl.duration = Duration(seconds: _durations[0]);
            _ctrl.forward(from: 0);
          } else if (_phase == 1) {
            _ctrl.value = 1;
          } else {
            _ctrl.reverse(from: 1);
          }
        }
      });
      _tick();
    });
  }

  String _phaseLabel() {
    if (_phase == 0) return widget.isAr ? 'شهيق' : 'Inhale';
    if (_phase == 1) return widget.isAr ? 'احتفظ' : 'Hold';
    return widget.isAr ? 'زفير' : 'Exhale';
  }

  @override
  Widget build(BuildContext context) {
    final isAr = widget.isAr;
    final scale = _phase == 0
        ? 1.0 + 0.6 * (1 - (_remaining / _durations[0]))
        : _phase == 1
            ? 1.6
            : 1.6 - 0.6 * (1 - (_remaining / _durations[2]));
    return AlertDialog(
      title: Text(isAr ? 'تمرين التنفس 4-7-8' : '4-7-8 Breathing'),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          AnimatedScale(
            scale: _running ? scale : 1.0,
            duration: const Duration(milliseconds: 900),
            curve: Curves.easeInOut,
            child: Container(
              width: 120,
              height: 120,
              decoration: BoxDecoration(shape: BoxShape.circle, color: const Color(0xFF14B8A6).withValues(alpha: 0.2), border: Border.all(color: const Color(0xFF14B8A6), width: 3)),
              child: Center(child: Text(_running ? '$_remaining' : '', style: const TextStyle(fontSize: 32, fontWeight: FontWeight.bold, color: Color(0xFF14B8A6)))),
            ),
          ),
          const SizedBox(height: 12),
          Text(_running ? _phaseLabel() : (isAr ? 'جاهز؟' : 'Ready?'), style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold)),
          const SizedBox(height: 4),
          Text('4-7-8: ${isAr ? 'شهيق 4، احتفظ 7، زفير 8' : 'inhale 4, hold 7, exhale 8'}', style: TextStyle(fontSize: 12, color: AppTokens.textSecondary(context))),
        ],
      ),
      actions: [
        TextButton(onPressed: () { setState(() => _running = false); Navigator.pop(context); }, child: Text(isAr ? 'إغلاق' : 'Close')),
        ElevatedButton(
          style: ElevatedButton.styleFrom(backgroundColor: const Color(0xFF14B8A6)),
          onPressed: _running ? null : _start,
          child: Text(isAr ? 'بدء' : 'Start', style: const TextStyle(color: Colors.white)),
        ),
      ],
    );
  }
}
