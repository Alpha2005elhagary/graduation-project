import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import '../../../core/theme/app_tokens.dart';

import '../../domain/entities/entities.dart';
import '../viewmodels/app_state_view_model.dart';

class NotificationCenterModal extends StatelessWidget {
  const NotificationCenterModal({super.key, required this.isAr, required this.isOpen, required this.onClose});

  final bool isAr;
  final bool isOpen;
  final VoidCallback onClose;

  @override
  Widget build(BuildContext context) {
    if (!isOpen) return const SizedBox.shrink();
    final vm = context.watch<AppStateViewModel>();
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final border = isDark ? const Color(0xFF2A374C) : const Color(0xFFE2E8F0);
    final surface = isDark ? const Color(0xFF182235) : Colors.white;
    final textPrimary = isDark ? const Color(0xFFEDF2F7) : const Color(0xFF0F172A);
    final textSecondary = isDark ? const Color(0xFFA3B3C6) : const Color(0xFF64748B);
    final unreadCount = vm.unreadNotificationsCount;
    final nextUpcoming = _nextUpcoming(vm);

    return GestureDetector(
      onTap: onClose,
      child: Container(
        color: const Color(0xFF0F172A).withValues(alpha: 0.45),
        child: Center(
          child: GestureDetector(
            onTap: () {},
            child: Container(
              constraints: BoxConstraints(maxWidth: 512, maxHeight: MediaQuery.of(context).size.height * 0.85),
              margin: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: surface,
                borderRadius: BorderRadius.circular(24),
                border: Border.all(color: border.withValues(alpha: 0.8)),
                boxShadow: [BoxShadow(color: Colors.black.withValues(alpha: 0.25), blurRadius: 40)],
              ),
              clipBehavior: Clip.antiAlias,
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  // Header
                  Container(
                    padding: const EdgeInsets.fromLTRB(20, 16, 20, 16),
                    decoration: BoxDecoration(border: Border(bottom: BorderSide(color: border.withValues(alpha: 0.8)))),
                    child: Row(
                      children: [
                        Container(
                          width: 40,
                          height: 40,
                          decoration: BoxDecoration(color: const Color(0xFF14B8A6).withValues(alpha: isDark ? 0.2 : 0.12), borderRadius: BorderRadius.circular(16)),
                          child: const Icon(Icons.notifications, size: 20, color: Color(0xFF14B8A6)),
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                children: [
                                  Expanded(child: Text(isAr ? 'مركز التذكيرات' : 'Notification Center', style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold, color: textPrimary), overflow: TextOverflow.ellipsis)),
                                  if (unreadCount > 0) ...[
                                    const SizedBox(width: 8),
                                    Container(
                                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 2),
                                      decoration: BoxDecoration(color: const Color(0xFF3B82F6).withValues(alpha: isDark ? 0.2 : 0.12), borderRadius: BorderRadius.circular(20)),
                                      child: Text('$unreadCount ${isAr ? 'غير مقروء' : 'unread'}', style: const TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: Color(0xFF3B82F6))),
                                    ),
                                  ],
                                ],
                              ),
                              const SizedBox(height: 2),
                              Text(
                                (nextUpcoming != null
                                        ? '${isAr ? 'الذروة القادمة' : 'Next peak'}: ${isAr ? nextUpcoming.habitNameAr : nextUpcoming.habitNameEn} · ${nextUpcoming.time}'
                                        : (isAr ? 'لا توجد تذكيرات مفعّلة حالياً' : 'No upcoming reminders')),
                                style: TextStyle(fontSize: 11, color: textSecondary),
                                overflow: TextOverflow.ellipsis,
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(width: 8),
                        GestureDetector(
                          onTap: onClose,
                          child: Container(
                            constraints: const BoxConstraints(minHeight: 40, minWidth: 40),
                            decoration: BoxDecoration(borderRadius: BorderRadius.circular(12)),
                            child: Icon(Icons.close, size: 20, color: isDark ? const Color(0xFF94A3B8) : const Color(0xFF94A3B8)),
                          ),
                        ),
                      ],
                    ),
                  ),
                  // List
                  Flexible(
                    child: vm.notifications.isEmpty
                        ? Padding(
                            padding: const EdgeInsets.symmetric(vertical: 48, horizontal: 24),
                            child: Column(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Icon(Icons.schedule, size: 32, color: isDark ? const Color(0xFF475569) : const Color(0xFFCBD5E1)),
                                const SizedBox(height: 10),
                                Text(isAr ? 'لا توجد إشعارات مسجلة بعد. ستظهر تنبيهات أوقات الذروة هنا.' : 'No notifications yet. Peak-time reminders will appear here.', textAlign: TextAlign.center, style: TextStyle(fontSize: 13, color: textSecondary)),
                              ],
                            ),
                          )
                        : ListView.separated(
                            shrinkWrap: true,
                            itemCount: vm.notifications.length,
                            separatorBuilder: (_, __) => Divider(height: 1, color: border.withValues(alpha: 0.7)),
                            itemBuilder: (_, i) {
                              final n = vm.notifications[i];
                              return Container(
                                color: n.read ? Colors.transparent : (isDark ? const Color(0xFF134E4A).withValues(alpha: 0.2) : const Color(0xFFF0FDFA).withValues(alpha: 0.45)),
                                padding: const EdgeInsets.fromLTRB(20, 14, 20, 14),
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Row(
                                      children: [
                                        if (!n.read) ...[
                                          Container(width: 8, height: 8, decoration: const BoxDecoration(color: Color(0xFF3B82F6), shape: BoxShape.circle)),
                                          const SizedBox(width: 8),
                                        ],
                                        Icon(n.habitType == HabitType.quit ? Icons.local_fire_department : Icons.check_circle, size: 14, color: n.habitType == HabitType.quit ? const Color(0xFFF59E0B) : const Color(0xFF14B8A6)),
                                        const SizedBox(width: 6),
                                        Text(n.triggeredAt, style: TextStyle(fontSize: 11, color: textSecondary)),
                                        const SizedBox(width: 6),
                                        Text('·', style: TextStyle(fontSize: 11, color: textSecondary)),
                                        const SizedBox(width: 6),
                                        Text(_periodLabel(n.peakPeriod, isAr), style: TextStyle(fontSize: 11, color: textSecondary)),
                                        if (n.mutedInBedtime) ...[
                                          const SizedBox(width: 6),
                                          Text('·', style: TextStyle(fontSize: 11, color: textSecondary)),
                                          const SizedBox(width: 6),
                                          Text(isAr ? 'تم كتمه في وضع النوم' : 'Muted in sleep mode', style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: Color(0xFFF59E0B))),
                                        ],
                                      ],
                                    ),
                                    const SizedBox(height: 4),
                                    Text(isAr ? n.titleAr : n.titleEn, style: TextStyle(fontSize: 14, fontWeight: FontWeight.bold, color: textPrimary)),
                                    const SizedBox(height: 2),
                                    Text(isAr ? n.bodyAr : n.bodyEn, style: TextStyle(fontSize: 12, color: isDark ? const Color(0xFFCBD5E1) : const Color(0xFF475569), height: 1.5)),
                                    const SizedBox(height: 10),
                                    Align(
                                      alignment: AlignmentDirectional.centerStart,
                                      child: ElevatedButton(
                                        onPressed: () {
                                          vm.logNotificationNow(n.habitId, n.id);
                                        },
                                        style: ElevatedButton.styleFrom(
                                          backgroundColor: isDark ? const Color(0xFF14B8A6) : const Color(0xFF1E293B),
                                          minimumSize: const Size(0, 38),
                                          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
                                          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                                        ),
                                        child: Text(isAr ? 'تسجيل الحالة' : 'Log now', style: const TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w600)),
                                      ),
                                    ),
                                  ],
                                ),
                              );
                            },
                          ),
                  ),
                  // Footer
                  Container(
                    padding: const EdgeInsets.fromLTRB(20, 12, 20, 12),
                    decoration: BoxDecoration(color: isDark ? const Color(0xFF111A2B).withValues(alpha: 0.65) : const Color(0xFFF8FAFC), border: Border(top: BorderSide(color: border.withValues(alpha: 0.8)))),
                    child: Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      alignment: WrapAlignment.spaceBetween,
                      children: [
                        if (vm.notifications.isNotEmpty) ...[
                          TextButton.icon(
                            onPressed: vm.markAllNotificationsRead,
                            icon: const Icon(Icons.done_all, size: 16, color: Color(0xFF14B8A6)),
                            label: Text(isAr ? 'تحديد الكل كمقروء' : 'Mark all read', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppTokens.textSecondary(context))),
                            style: TextButton.styleFrom(minimumSize: const Size(0, 38), padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6)),
                          ),
                          TextButton.icon(
                            onPressed: vm.clearAllNotifications,
                            icon: const Icon(Icons.delete_outline, size: 14, color: Color(0xFFEF4444)),
                            label: Text(isAr ? 'مسح السجل' : 'Clear all', style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: Color(0xFFEF4444))),
                            style: TextButton.styleFrom(minimumSize: const Size(0, 38), padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6)),
                          ),
                        ],
                        TextButton.icon(
                          onPressed: () {
                            final router = GoRouter.of(context);
                            final vm = context.read<AppStateViewModel>();
                            vm.settingsInitialTab = 2;
                            onClose();
                            WidgetsBinding.instance.addPostFrameCallback((_) {
                              router.goNamed('settings');
                            });
                          },
                          icon: const Icon(Icons.settings, size: 14, color: Color(0xFF14B8A6)),
                          label: Text(isAr ? 'ضبط الأوقات' : 'Configure times', style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: Color(0xFF14B8A6))),
                          style: TextButton.styleFrom(minimumSize: const Size(0, 38), padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6)),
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

  static String _periodLabel(PeakPeriod p, bool isAr) {
    if (isAr) {
      switch (p) {
        case PeakPeriod.morning:
          return 'الصباح';
        case PeakPeriod.afternoon:
          return 'الظهيرة';
        case PeakPeriod.evening:
          return 'المساء';
        case PeakPeriod.night:
          return 'الليل';
      }
    }
    switch (p) {
      case PeakPeriod.morning:
        return 'Morning';
      case PeakPeriod.afternoon:
        return 'Afternoon';
      case PeakPeriod.evening:
        return 'Evening';
      case PeakPeriod.night:
        return 'Night';
    }
  }

  _Upcoming? _nextUpcoming(AppStateViewModel vm) {
    // Simple: find first enabled reminder's time
    final reminders = vm.notificationSettings.reminders.where((r) => r.enabled).toList();
    if (reminders.isEmpty || vm.activeHabits.isEmpty) return null;
    final r = reminders.first;
    Habit? habit;
    for (final h in vm.activeHabits) { if (h.id == r.habitId) { habit = h; break; } }
    habit ??= vm.activeHabits.isNotEmpty ? vm.activeHabits.first : null;
    if (habit == null) return null;
    return _Upcoming(habitNameAr: habit.nameAr, habitNameEn: habit.nameEn, time: r.time);
  }
}

class _Upcoming {
  final String habitNameAr;
  final String habitNameEn;
  final String time;
  _Upcoming({required this.habitNameAr, required this.habitNameEn, required this.time});
}

class SmartReminderToast extends StatelessWidget {
  const SmartReminderToast({super.key, required this.isAr, required this.notification, required this.onClose});

  final bool isAr;
  final SmartNotification notification;
  final VoidCallback onClose;

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final isUrgent = notification.isUrgent;
    final accent = isUrgent ? const Color(0xFFF59E0B) : const Color(0xFF14B8A6);
    return Positioned(
      bottom: 80,
      left: 12,
      right: 12,
      child: Container(
        constraints: const BoxConstraints(maxWidth: 448),
        margin: const EdgeInsets.symmetric(horizontal: 0),
        decoration: BoxDecoration(
          color: isDark ? const Color(0xFF182235) : Colors.white,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: isDark ? const Color(0xFF2A374C) : const Color(0xFFE2E8F0).withValues(alpha: 0.8)),
          boxShadow: [BoxShadow(color: Colors.black.withValues(alpha: 0.14), blurRadius: 44, offset: const Offset(0, 16))],
        ),
        padding: const EdgeInsets.all(16),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(
                  width: 40,
                  height: 40,
                  decoration: BoxDecoration(color: accent.withValues(alpha: isDark ? 0.2 : 0.12), borderRadius: BorderRadius.circular(12)),
                  child: Icon(Icons.notifications, size: 20, color: accent),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Text(isAr ? 'ذروة التذكير' : 'Peak reminder', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w500, color: isDark ? const Color(0xFF94A3B8) : const Color(0xFF64748B))),
                          const SizedBox(width: 6),
                          Text('·', style: TextStyle(fontSize: 11, color: isDark ? const Color(0xFF94A3B8) : const Color(0xFF64748B))),
                          const SizedBox(width: 6),
                          Text(notification.scheduledTime, style: TextStyle(fontSize: 11, fontWeight: FontWeight.w500, color: isDark ? const Color(0xFF94A3B8) : const Color(0xFF64748B))),
                        ],
                      ),
                      const SizedBox(height: 2),
                      Text(isAr ? notification.titleAr : notification.titleEn, style: TextStyle(fontSize: 14, fontWeight: FontWeight.bold, color: isDark ? const Color(0xFFF1F5F9) : const Color(0xFF0F172A))),
                      const SizedBox(height: 2),
                      Text(isAr ? notification.bodyAr : notification.bodyEn, style: TextStyle(fontSize: 12, color: isDark ? const Color(0xFFCBD5E1) : const Color(0xFF475569), height: 1.5)),
                    ],
                  ),
                ),
                GestureDetector(
                  onTap: onClose,
                  child: Container(
                    constraints: const BoxConstraints(minHeight: 40, minWidth: 40),
                    child: Icon(Icons.close, size: 16, color: isDark ? const Color(0xFF94A3B8) : const Color(0xFF94A3B8)),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                ElevatedButton(
                  onPressed: () => context.read<AppStateViewModel>().logNotificationNow(notification.habitId, notification.id),
                  style: ElevatedButton.styleFrom(backgroundColor: const Color(0xFF14B8A6), minimumSize: const Size(0, 40), padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12))),
                  child: Text(isAr ? 'تسجيل الحالة' : 'Log now', style: const TextStyle(color: Colors.white, fontSize: 13, fontWeight: FontWeight.w600)),
                ),
                OutlinedButton.icon(
                  onPressed: () => context.read<AppStateViewModel>().snoozeNotification(notification.habitId, notification.id),
                  icon: Icon(Icons.schedule, size: 14, color: AppTokens.textSecondary(context)),
                  label: Text(isAr ? 'تأجيل 15 د' : 'Snooze 15', style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w500, color: Color(0xFF334155))),
                  style: OutlinedButton.styleFrom(minimumSize: const Size(0, 40), padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8), side: BorderSide(color: isDark ? const Color(0xFF2A374C) : const Color(0xFFE2E8F0)), backgroundColor: isDark ? const Color(0xFF182235) : Colors.white, shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12))),
                ),
                TextButton.icon(
                  onPressed: () => context.read<AppStateViewModel>().askCoachNotification(notification.id),
                  icon: const Icon(Icons.smart_toy, size: 14, color: Color(0xFF3B82F6)),
                  label: Text(isAr ? 'تحدث مع المدرب' : 'Ask coach', style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: Color(0xFF3B82F6))),
                  style: TextButton.styleFrom(minimumSize: const Size(0, 40), padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8)),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}