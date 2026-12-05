import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../../core/theme/app_tokens.dart';
import '../../../core/utils/bedtime.dart';
import '../../../core/utils/time_format.dart';
import '../../../domain/entities/entities.dart';
import '../../../presentation/viewmodels/app_state_view_model.dart';
import '../../../presentation/widgets/sidebar_layout.dart';

class SettingsScreen extends StatefulWidget {
  const SettingsScreen({super.key});

  @override
  State<SettingsScreen> createState() => _SettingsScreenState();
}

class _SettingsScreenState extends State<SettingsScreen> {
  int _tab = 0; // 0 appearance, 1 sleep, 2 notifications
  bool _tabInitialized = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_tabInitialized) return;
    _tabInitialized = true;
    final tabParam = GoRouterState.of(context).uri.queryParameters['tab'];
    final parsed = int.tryParse(tabParam ?? '');
    if (parsed != null && parsed >= 0 && parsed <= 2) {
      _tab = parsed;
    } else {
      final vm = context.read<AppStateViewModel>();
      if (vm.settingsInitialTab >= 0 && vm.settingsInitialTab <= 2) {
        _tab = vm.settingsInitialTab;
        vm.settingsInitialTab = 0;
      }
    }
  }

  Widget _card(BuildContext context, {required Widget child}) => Container(
        padding: EdgeInsets.all(MediaQuery.sizeOf(context).width >= 640 ? 28 : 16),
        decoration: BoxDecoration(
          color: Theme.of(context).cardColor,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: AppTokens.border(context)),
          boxShadow: AppTokens.cardShadow(context),
        ),
        child: child,
      );

  String _fmt(TimeOfDay t) => '${t.hour.toString().padLeft(2, '0')}:${t.minute.toString().padLeft(2, '0')}';

  Future<void> _pickTime(BuildContext context, String current, ValueChanged<String> onPicked) async {
    final parts = current.split(':');
    final initial = TimeOfDay(hour: int.tryParse(parts.first) ?? 0, minute: int.tryParse(parts.length > 1 ? parts[1] : '0') ?? 0);
    final picked = await showTimePicker(context: context, initialTime: initial);
    if (picked != null) onPicked(_fmt(picked));
  }

  @override
  Widget build(BuildContext context) {
    final vm = context.watch<AppStateViewModel>();
    final isAr = vm.lang == Language.ar;
    final bedtimeActive = isBedtimeModeActive(vm.bedtimeSettings, DateTime.now());

    final tabs = isAr
        ? ['المظهر واللغة', 'وضع النوم', 'الإشعارات الذكية']
        : ['Appearance & Language', 'Sleep Mode', 'Smart Notifications'];
    final tabIcons = [Icons.palette_outlined, Icons.bedtime_outlined, Icons.notifications_outlined];

    final contentWidth = MediaQuery.sizeOf(context).width;
    final hPad = ((contentWidth - 768) / 2).clamp(16.0, 1200.0);

    return SidebarLayout(
      child: ListView(
        padding: EdgeInsets.fromLTRB(hPad, 16, hPad, 16),
        children: [
          Text(isAr ? 'الإعدادات' : 'Settings', style: TextStyle(fontSize: MediaQuery.sizeOf(context).width >= 640 ? 30 : 24, fontWeight: FontWeight.bold)),
          const SizedBox(height: 12),
          Container(
            padding: const EdgeInsets.all(6),
            decoration: BoxDecoration(
              color: Theme.of(context).cardColor,
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: Theme.of(context).brightness == Brightness.dark ? const Color(0xFF2A374C) : const Color(0xFFE2E8F0)),
              boxShadow: [BoxShadow(color: Colors.black.withValues(alpha: 0.03), blurRadius: 16)],
            ),
            child: Wrap(
              spacing: 4,
              runSpacing: 4,
              children: List.generate(3, (i) {
                final active = _tab == i;
                return GestureDetector(
                  onTap: () => setState(() => _tab = i),
                  child: Container(
                    padding: const EdgeInsets.symmetric(vertical: 10, horizontal: 14),
                    decoration: BoxDecoration(color: active ? const Color(0xFF14B8A6) : Colors.transparent, borderRadius: BorderRadius.circular(12)),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Icon(tabIcons[i], size: 16, color: active ? Colors.white : const Color(0xFF64748B)),
                        const SizedBox(width: 6),
                        Text(tabs[i], style: TextStyle(fontSize: 13, fontWeight: FontWeight.bold, color: active ? Colors.white : const Color(0xFF64748B))),
                      ],
                    ),
                  ),
                );
              }),
            ),
          ),
          const SizedBox(height: 16),
          if (_tab == 0) _appearance(context, vm, isAr),
          if (_tab == 1) _sleep(context, vm, isAr, bedtimeActive),
          if (_tab == 2) _notifications(context, vm, isAr),
        ],
      ),
    );
  }

  Widget _appearance(BuildContext context, AppStateViewModel vm, bool isAr) {
    return Column(
      children: [
        _card(context, child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(children: [
              const Icon(Icons.palette, color: Color(0xFF14B8A6), size: 20),
              const SizedBox(width: 8),
              Text(isAr ? 'المظهر واللغة' : 'Appearance & language', style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold)),
            ]),
            const SizedBox(height: 16),
            Text(isAr ? 'المظهر' : 'Theme', style: const TextStyle(fontWeight: FontWeight.bold)),
            const SizedBox(height: 2),
            Text(
              isAr
                  ? 'انتقال سلس بين المظهر النهاري المشرق والمظهر الليلي المريح للعين.'
                  : 'Smoothly fade between crisp daylight clarity and comfortable night focus.',
              style: TextStyle(fontSize: 12, height: 1.5, color: AppTokens.textSecondary(context)),
            ),
            const SizedBox(height: 8),
            Container(
              padding: const EdgeInsets.all(4),
              decoration: BoxDecoration(color: Theme.of(context).brightness == Brightness.dark ? const Color(0xFF111A2B) : const Color(0xFFF1F5F9), borderRadius: BorderRadius.circular(14)),
              child: Row(
                children: [
                  Expanded(child: _themeOption(isAr ? 'فاتح' : 'Light', Icons.light_mode, vm.theme == AppThemeMode.light, () => vm.setTheme(AppThemeMode.light))),
                  const SizedBox(width: 4),
                  Expanded(child: _themeOption(isAr ? 'داكن' : 'Dark', Icons.dark_mode, vm.theme == AppThemeMode.dark, () => vm.setTheme(AppThemeMode.dark))),
                ],
              ),
            ),
            const SizedBox(height: 16),
            Divider(color: Theme.of(context).dividerColor.withValues(alpha: 0.2)),
            const SizedBox(height: 8),
            Row(
              children: [
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(isAr ? 'اللغة' : 'Language', style: const TextStyle(fontWeight: FontWeight.bold)),
                    Text(
                      isAr
                          ? 'التبديل الفوري بين الواجهة العربية (RTL) والإنجليزية (LTR).'
                          : 'Switch seamlessly between Arabic (RTL) and English (LTR).',
                      style: TextStyle(fontSize: 12, height: 1.5, color: AppTokens.textSecondary(context)),
                    ),
                  ]),
                ),
                OutlinedButton.icon(
                  onPressed: vm.toggleLang,
                  icon: const Icon(Icons.language, size: 16, color: Color(0xFF14B8A6)),
                  label: Text(isAr ? 'English' : 'العربية', style: const TextStyle(fontSize: 12)),
                ),
              ],
            ),
          ],
        )),
        const SizedBox(height: 12),
        _card(context, child: Row(
          children: [
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(isAr ? 'دليل الميزات' : 'Feature guide', style: const TextStyle(fontWeight: FontWeight.bold)),
              Text(isAr ? 'أعد عرض الجولة السريعة' : 'Replay the quick tour', style: TextStyle(fontSize: 12, color: AppTokens.textSecondary(context))),
            ])),
            OutlinedButton.icon(onPressed: vm.replayGuide, icon: const Icon(Icons.explore, size: 16, color: Color(0xFF0F766E)), label: Text(isAr ? 'عرض' : 'Show', style: const TextStyle(fontSize: 12))),
          ],
        )),
        const SizedBox(height: 12),
        _card(context, child: Row(
          children: [
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(isAr ? 'إعادة تعيين البيانات' : 'Reset data', style: const TextStyle(fontWeight: FontWeight.bold)),
              Text(isAr ? 'مسح كل البيانات والعودة للبداية' : 'Clear all data and start over', style: TextStyle(fontSize: 12, color: AppTokens.textSecondary(context))),
            ])),
            OutlinedButton.icon(
              onPressed: () => _confirmReset(context, vm, isAr),
              style: OutlinedButton.styleFrom(foregroundColor: const Color(0xFFE11D48), side: const BorderSide(color: Color(0xFFFDA4AF))),
              icon: const Icon(Icons.restart_alt, size: 16),
              label: Text(isAr ? 'إعادة' : 'Reset', style: const TextStyle(fontSize: 12)),
            ),
          ],
        )),
      ],
    );
  }

  Widget _themeOption(String label, IconData icon, bool active, VoidCallback onTap) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final isDarkOption = icon == Icons.dark_mode;
    final activeBg = isDarkOption ? const Color(0xFF0F172A) : Colors.white;
    final activeFg = isDarkOption ? Colors.white : const Color(0xFF1E293B);
    return GestureDetector(
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 11),
        decoration: BoxDecoration(
          color: active ? activeBg : Colors.transparent,
          borderRadius: BorderRadius.circular(12),
          boxShadow: active ? [BoxShadow(color: Colors.black.withValues(alpha: 0.06), blurRadius: 6)] : null,
        ),
        child: Row(mainAxisAlignment: MainAxisAlignment.center, children: [
          Icon(icon, size: 17, color: isDarkOption ? const Color(0xFF2DD4BF) : const Color(0xFFF59E0B)),
          const SizedBox(width: 6),
          Text(label, style: TextStyle(fontSize: 13, fontWeight: FontWeight.bold, color: active ? activeFg : (isDark ? const Color(0xFF94A3B8) : const Color(0xFF64748B)))),
        ]),
      ),
    );
  }

  Widget _sleep(BuildContext context, AppStateViewModel vm, bool isAr, bool bedtimeActive) {
    final s = vm.bedtimeSettings;
    return _card(context, child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(children: [
          const Icon(Icons.bedtime, color: Color(0xFFF59E0B), size: 20),
          const SizedBox(width: 8),
          Text(isAr ? 'وضع النوم' : 'Sleep mode', style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold)),
          const Spacer(),
          Container(padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 3), decoration: BoxDecoration(color: bedtimeActive ? const Color(0xFFFEF3C7) : AppTokens.nested(context), borderRadius: BorderRadius.circular(20)), child: Text(bedtimeActive ? (isAr ? 'نشط' : 'Active') : (isAr ? 'تلقائي' : 'Auto'), style: TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: bedtimeActive ? const Color(0xFF92400E) : const Color(0xFF64748B)))),
        ]),
        const SizedBox(height: 4),
        Text(isAr ? 'يخفّف الإضاءة وينبهك بمواعيد النوم' : 'Dims the display and reminds you at bedtime', style: TextStyle(fontSize: 12, color: AppTokens.textSecondary(context))),
        const SizedBox(height: 16),
        Container(
          padding: const EdgeInsets.all(4),
          decoration: BoxDecoration(color: AppTokens.nested(context), borderRadius: BorderRadius.circular(12)),
          child: Row(
            children: [
              for (final opt in [
                (BedtimeOverride.auto, isAr ? 'تلقائي' : 'Auto'),
                (BedtimeOverride.forceOn, isAr ? 'تشغيل' : 'Force on'),
                (BedtimeOverride.forceOff, isAr ? 'إيقاف' : 'Force off'),
              ])
                Expanded(
                  child: GestureDetector(
                    onTap: () => vm.updateBedtimeSettings(BedtimeSettings(enabled: s.enabled, startTime: s.startTime, endTime: s.endTime, muteNonEmergency: s.muteNonEmergency, warmTintEnabled: s.warmTintEnabled, manualOverride: opt.$1)),
                    child: Container(
                      padding: const EdgeInsets.symmetric(vertical: 8),
                      decoration: BoxDecoration(color: s.manualOverride == opt.$1 ? (opt.$1 == BedtimeOverride.forceOn ? const Color(0xFFF59E0B) : const Color(0xFF14B8A6)) : Colors.transparent, borderRadius: BorderRadius.circular(12)),
                      child: Center(child: Text(opt.$2, style: TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: s.manualOverride == opt.$1 ? Colors.white : const Color(0xFF64748B)))),
                    ),
                  ),
                ),
            ],
          ),
        ),
        const SizedBox(height: 16),
        SwitchListTile(contentPadding: EdgeInsets.zero, title: Text(isAr ? 'جدولة وضع النوم' : 'Schedule sleep mode', style: const TextStyle(fontWeight: FontWeight.bold)), value: s.enabled, activeThumbColor: const Color(0xFFF59E0B), onChanged: (v) => vm.updateBedtimeSettings(BedtimeSettings(enabled: v, startTime: s.startTime, endTime: s.endTime, muteNonEmergency: s.muteNonEmergency, warmTintEnabled: s.warmTintEnabled, manualOverride: s.manualOverride))),
        Row(
          children: [
            Expanded(child: _timePill(context, isAr ? 'البداية' : 'Start', s.startTime, isAr, (v) => vm.updateBedtimeSettings(BedtimeSettings(enabled: s.enabled, startTime: v, endTime: s.endTime, muteNonEmergency: s.muteNonEmergency, warmTintEnabled: s.warmTintEnabled, manualOverride: s.manualOverride)))),
            const SizedBox(width: 8),
            Expanded(child: _timePill(context, isAr ? 'النهاية' : 'End', s.endTime, isAr, (v) => vm.updateBedtimeSettings(BedtimeSettings(enabled: s.enabled, startTime: s.startTime, endTime: v, muteNonEmergency: s.muteNonEmergency, warmTintEnabled: s.warmTintEnabled, manualOverride: s.manualOverride)))),
          ],
        ),
        const SizedBox(height: 8),
        SwitchListTile(contentPadding: EdgeInsets.zero, title: Text(isAr ? 'كتم الإشعارات غير العاجلة' : 'Mute non-urgent notifications', style: const TextStyle(fontSize: 14)), value: s.muteNonEmergency, activeThumbColor: const Color(0xFFF59E0B), onChanged: (v) => vm.updateBedtimeSettings(BedtimeSettings(enabled: s.enabled, startTime: s.startTime, endTime: s.endTime, muteNonEmergency: v, warmTintEnabled: s.warmTintEnabled, manualOverride: s.manualOverride))),
        SwitchListTile(contentPadding: EdgeInsets.zero, title: Text(isAr ? 'تخفيف الألوان (warm tint)' : 'Warm display tint', style: const TextStyle(fontSize: 14)), value: s.warmTintEnabled, activeThumbColor: const Color(0xFFF59E0B), onChanged: (v) => vm.updateBedtimeSettings(BedtimeSettings(enabled: s.enabled, startTime: s.startTime, endTime: s.endTime, muteNonEmergency: s.muteNonEmergency, warmTintEnabled: v, manualOverride: s.manualOverride))),
      ],
    ));
  }

  Widget _timePill(BuildContext context, String label, String value, bool isAr, ValueChanged<String> onPicked) {
    return GestureDetector(
      onTap: () => _pickTime(context, value, onPicked),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
        decoration: BoxDecoration(color: AppTokens.nested(context), borderRadius: BorderRadius.circular(12), border: Border.all(color: AppTokens.border(context))),
        child: Row(children: [
          const Icon(Icons.schedule, size: 15, color: Color(0xFFF59E0B)),
          const SizedBox(width: 6),
          Text('$label ', style: TextStyle(fontSize: 12, color: AppTokens.textSecondary(context))),
          Text(formatClockTime(value, isAr: isAr), style: const TextStyle(fontSize: 13, fontWeight: FontWeight.bold)),
        ]),
      ),
    );
  }

  Widget _notifications(BuildContext context, AppStateViewModel vm, bool isAr) {
    final n = vm.notificationSettings;
    final activeHabits = vm.activeHabits;

    HabitReminder reminderFor(Habit h) {
      for (final r in n.reminders) {
        if (r.habitId == h.id) return r;
      }
      return HabitReminder(habitId: h.id, peakPeriod: h.type == HabitType.quit ? PeakPeriod.evening : PeakPeriod.morning, time: h.type == HabitType.quit ? '20:00' : '08:00', smartAdaptive: true);
    }

    void updateReminder(String habitId, HabitReminder next) {
      vm.setNotificationSettings(NotificationSettings(
        globalEnabled: n.globalEnabled,
        browserPushEnabled: n.browserPushEnabled,
        soundEnabled: n.soundEnabled,
        reminders: [
          ...n.reminders.where((r) => r.habitId != habitId),
          next,
        ],
      ));
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        _card(context, child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(children: [
              const Icon(Icons.notifications, color: Color(0xFF14B8A6), size: 20),
              const SizedBox(width: 8),
              Text(isAr ? 'التنبيهات الذكية' : 'Smart notifications', style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold)),
            ]),
            const SizedBox(height: 8),
            SwitchListTile(contentPadding: EdgeInsets.zero, title: Text(isAr ? 'تفعيل التذكيرات' : 'Enable reminders', style: const TextStyle(fontWeight: FontWeight.bold)), value: n.globalEnabled, activeThumbColor: const Color(0xFF14B8A6), onChanged: (v) => vm.setNotificationSettings(NotificationSettings(globalEnabled: v, browserPushEnabled: n.browserPushEnabled, soundEnabled: n.soundEnabled, reminders: n.reminders))),
            SwitchListTile(contentPadding: EdgeInsets.zero, title: Text(isAr ? 'إشعارات المتصفح' : 'Browser push notifications', style: const TextStyle(fontSize: 14)), value: n.browserPushEnabled, activeThumbColor: const Color(0xFF14B8A6), onChanged: (v) => vm.setNotificationSettings(NotificationSettings(globalEnabled: n.globalEnabled, browserPushEnabled: v, soundEnabled: n.soundEnabled, reminders: n.reminders))),
            SwitchListTile(contentPadding: EdgeInsets.zero, title: Text(isAr ? 'نغمة تنبيه لطيفة' : 'Gentle alert chime', style: const TextStyle(fontSize: 14)), value: n.soundEnabled, activeThumbColor: const Color(0xFF14B8A6), onChanged: (v) => vm.setNotificationSettings(NotificationSettings(globalEnabled: n.globalEnabled, browserPushEnabled: n.browserPushEnabled, soundEnabled: v, reminders: n.reminders))),
          ],
        )),
        const SizedBox(height: 12),
        Text(isAr ? 'جدول التذكيرات لكل عادة' : 'Per-habit reminder schedule', style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 14)),
        const SizedBox(height: 8),
        if (activeHabits.isEmpty)
          _card(context, child: Text(isAr ? 'لا توجد عادات نشطة' : 'No active habits', style: TextStyle(color: AppTokens.textSecondary(context))))
        else
          ...activeHabits.map((h) {
            final r = reminderFor(h);
            final disabled = !n.globalEnabled;
            return Opacity(
              opacity: disabled ? 0.55 : 1,
              child: _card(context, child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(children: [
                    const Icon(Icons.local_fire_department, size: 16, color: Color(0xFF14B8A6)),
                    const SizedBox(width: 6),
                    Expanded(child: Text(h.name(vm.lang), style: const TextStyle(fontWeight: FontWeight.bold))),
                    Switch(value: r.enabled, activeThumbColor: const Color(0xFF14B8A6), onChanged: disabled ? null : (v) => updateReminder(h.id, HabitReminder(habitId: h.id, enabled: v, peakPeriod: r.peakPeriod, time: r.time, smartAdaptive: r.smartAdaptive))),
                  ]),
                  if (r.enabled) ...[
                    const SizedBox(height: 8),
                    Wrap(spacing: 6, runSpacing: 6, children: [
                      for (final period in PeakPeriod.values)
                        ChoiceChip(
                          label: Text(_periodLabel(period, isAr), style: const TextStyle(fontSize: 11)),
                          selected: r.peakPeriod == period,
                          onSelected: disabled ? null : (_) => updateReminder(h.id, HabitReminder(habitId: h.id, enabled: r.enabled, peakPeriod: period, time: _defaultTime(period), smartAdaptive: r.smartAdaptive)),
                        ),
                    ]),
                    const SizedBox(height: 8),
                    Wrap(spacing: 8, runSpacing: 8, children: [
                      GestureDetector(
                        onTap: disabled ? null : () => _pickTime(context, r.time, (v) => updateReminder(h.id, HabitReminder(habitId: h.id, enabled: r.enabled, peakPeriod: r.peakPeriod, time: v, smartAdaptive: r.smartAdaptive))),
                        child: Container(
                          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                          decoration: BoxDecoration(color: AppTokens.nested(context), borderRadius: BorderRadius.circular(10), border: Border.all(color: AppTokens.border(context))),
                          child: Row(children: [
                            const Icon(Icons.schedule, size: 14, color: Color(0xFF14B8A6)),
                            const SizedBox(width: 5),
                            Text(r.time, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold)),
                          ]),
                        ),
                      ),
                      OutlinedButton.icon(
                        onPressed: disabled ? null : () => vm.triggerTestReminder(h.id),
                        icon: const Icon(Icons.notifications_active, size: 14, color: Color(0xFF3B82F6)),
                        label: Text(isAr ? 'تجربة' : 'Test', style: const TextStyle(fontSize: 11)),
                      ),
                    ]),
                  ],
                ],
              )),
            );
          }),
      ],
    );
  }

  String _periodLabel(PeakPeriod p, bool isAr) {
    switch (p) {
      case PeakPeriod.morning:
        return isAr ? 'صباح' : 'Morning';
      case PeakPeriod.afternoon:
        return isAr ? 'ظهر' : 'Afternoon';
      case PeakPeriod.evening:
        return isAr ? 'مساء' : 'Evening';
      case PeakPeriod.night:
        return isAr ? 'ليل' : 'Night';
    }
  }

  String _defaultTime(PeakPeriod p) {
    switch (p) {
      case PeakPeriod.morning:
        return '08:00';
      case PeakPeriod.afternoon:
        return '13:00';
      case PeakPeriod.evening:
        return '20:00';
      case PeakPeriod.night:
        return '22:30';
    }
  }

  void _confirmReset(BuildContext context, AppStateViewModel vm, bool isAr) {
    showDialog(
      context: context,
      builder: (_) => AlertDialog(
        title: Text(isAr ? 'إعادة تعيين البيانات؟' : 'Reset data?'),
        content: Text(isAr ? 'سيتم مسح كل البيانات والعودة للبداية.' : 'All data will be cleared and reset.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context), child: Text(isAr ? 'إلغاء' : 'Cancel')),
          ElevatedButton(
            style: ElevatedButton.styleFrom(backgroundColor: const Color(0xFFE11D48)),
            onPressed: () { Navigator.pop(context); vm.resetData(); },
            child: Text(isAr ? 'إعادة' : 'Reset', style: const TextStyle(color: Colors.white)),
          ),
        ],
      ),
    );
  }
}
