import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../../../app/main_shell.dart';
import '../../../../core/localization/app_strings.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/bedtime_mode.dart';
import '../../../../core/theme/theme_view_model.dart';
import '../../../../core/utils/leveling.dart';
import '../../../../core/widgets/app_widgets.dart';
import '../../../app_state/domain/entities/app_state.dart';
import '../../../app_state/presentation/viewmodels/app_state_view_model.dart';
import '../../../auth/presentation/viewmodels/auth_view_model.dart';
import '../../../home/presentation/views/first_time_guide_dialog.dart';

class SettingsScreen extends StatefulWidget {
  const SettingsScreen({super.key});

  @override
  State<SettingsScreen> createState() => _SettingsScreenState();
}

class _SettingsScreenState extends State<SettingsScreen> {
  int _tab = 0;

  @override
  Widget build(BuildContext context) {
    final AppStrings s = AppStrings.of(context);
    final Ma3akPalette c = context.colors;
    final ThemeViewModel theme = context.watch<ThemeViewModel>();
    final AppStateViewModel stateVm = context.watch<AppStateViewModel>();
    final AppState state = stateVm.state;
    final LevelInfo level = LevelInfo.fromDays(state.totalStreakDays);

    return TabPage(
      header: Ma3akAppBar(
        onBellTap: () => context.push('/notifications'),
      ),
      child: ListView(
        padding: const EdgeInsets.fromLTRB(20, 16, 20, 28),
        children: <Widget>[
          Text(s.t('settings_title'), style: Theme.of(context).textTheme.headlineLarge),
          const SizedBox(height: 14),
          Container(
            padding: const EdgeInsets.all(4),
            decoration: BoxDecoration(color: c.surfaceContainer, borderRadius: BorderRadius.circular(999)),
            child: Row(
              children: <Widget>[
                _Tab(label: s.t('appearance_and_lang'), selected: _tab == 0, onTap: () => setState(() => _tab = 0)),
                _Tab(label: s.t('sleep_mode'), selected: _tab == 1, onTap: () => setState(() => _tab = 1)),
                _Tab(label: s.t('smart_notifications'), selected: _tab == 2, onTap: () => setState(() => _tab = 2)),
              ],
            ),
          ),
          const SizedBox(height: 16),
          if (_tab == 0) ...<Widget>[
            Ma3akCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Row(
                    children: <Widget>[
                      Icon(Icons.palette_outlined, color: c.primary, size: 20),
                      const SizedBox(width: 8),
                      Text(s.t('appearance_and_lang'), style: Theme.of(context).textTheme.titleMedium),
                    ],
                  ),
                  const Divider(height: 26),
                  Text(s.t('theme'), style: Theme.of(context).textTheme.titleMedium),
                  Text(s.t('theme_sub'), style: Theme.of(context).textTheme.bodySmall),
                  const SizedBox(height: 10),
                  Wrap(
                    spacing: 8,
                    children: <Widget>[
                      for (final AppThemeMode mode in AppThemeMode.values)
                        _Choice(
                          label: switch (mode) {
                            AppThemeMode.light => s.t('light'),
                            AppThemeMode.dark => s.t('dark'),
                            AppThemeMode.sleep => s.t('sleep'),
                          },
                          selected: theme.themeMode == mode,
                          onTap: () {
                            theme.setTheme(mode);
                            if (mode == AppThemeMode.sleep) {
                              stateVm.setBedtimeSettings(enabled: true, manualOverride: 'force_on');
                            } else if (state.bedtimeSettings.manualOverride == 'force_on') {
                              stateVm.setBedtimeSettings(manualOverride: 'auto');
                            }
                          },
                        ),
                    ],
                  ),
                  const Divider(height: 26),
                  Text(s.t('language'), style: Theme.of(context).textTheme.titleMedium),
                  Text(s.t('language_sub'), style: Theme.of(context).textTheme.bodySmall),
                  const SizedBox(height: 10),
                  Wrap(
                    spacing: 8,
                    children: <Widget>[
                      _Choice(label: s.t('arabic_rtl'), selected: theme.isArabic, onTap: () => theme.setLocale(const Locale('ar'))),
                      _Choice(label: s.t('english_ltr'), selected: !theme.isArabic, onTap: () => theme.setLocale(const Locale('en'))),
                    ],
                  ),
                ],
              ),
            ),
            const SizedBox(height: 14),
            Ma3akListTile(
              icon: Icons.emoji_events_outlined,
              title: s.t('profile_achievements'),
              subtitle: s
                  .t('profile_achievements_sub')
                  .replaceAll('{name}', state.displayName)
                  .replaceAll('{level}', '${level.level}')
                  .replaceAll('{badges}', '${level.level}/6'),
              onTap: () => context.push('/achievements'),
            ),
            const SizedBox(height: 14),
            Ma3akCard(
              child: Row(
                children: <Widget>[
                  const Ma3akIconBadge(Icons.menu_book_outlined),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: <Widget>[
                        Text(s.t('quick_guide'), style: Theme.of(context).textTheme.titleMedium),
                        Text(s.t('quick_guide_sub'), style: Theme.of(context).textTheme.bodySmall),
                      ],
                    ),
                  ),
                  OutlinedButton(
                    onPressed: () => FirstTimeGuideDialog.show(context),
                    style: OutlinedButton.styleFrom(
                      backgroundColor: c.secondaryContainer,
                      foregroundColor: c.onSecondaryContainer,
                      side: BorderSide.none,
                      minimumSize: const Size(0, 38),
                    ),
                    child: Text(s.t('show_guide')),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 14),
            Ma3akCard(
              child: Row(
                children: <Widget>[
                  const Ma3akIconBadge(Icons.storage_outlined),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: <Widget>[
                        Text(s.t('data_management'), style: Theme.of(context).textTheme.titleMedium),
                        Text(s.t('reset_data'), style: Theme.of(context).textTheme.bodySmall),
                      ],
                    ),
                  ),
                  OutlinedButton(
                    onPressed: () async {
                      final bool? ok = await showDialog<bool>(
                        context: context,
                        builder: (BuildContext ctx) => AlertDialog(
                          title: Text(s.t('reset_data')),
                          content: Text(s.pick(
                            ar: 'هيتم حذف كل العادات والمهام والملاحظات. هل أنت متأكد؟',
                            en: 'This deletes all your habits, tasks and notes. Are you sure?',
                          )),
                          actions: <Widget>[
                            TextButton(onPressed: () => Navigator.of(ctx).pop(false), child: Text(s.t('cancel'))),
                            FilledButton(onPressed: () => Navigator.of(ctx).pop(true), child: Text(s.t('confirm'))),
                          ],
                        ),
                      );
                      if (ok == true) stateVm.resetData();
                    },
                    style: OutlinedButton.styleFrom(
                      foregroundColor: c.error,
                      side: BorderSide(color: c.error),
                      minimumSize: const Size(0, 38),
                    ),
                    child: Text(s.t('reset')),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 14),
            Ma3akListTile(
              icon: Icons.support_agent_rounded,
              title: s.t('help_privacy'),
              onTap: () => context.push('/help'),
            ),
            const SizedBox(height: 14),
            OutlinedButton.icon(
              onPressed: () async {
                await stateVm.flush();
                if (!context.mounted) return;
                await context.read<AuthViewModel>().signOut();
                stateVm.clear();
                if (context.mounted) context.go('/welcome');
              },
              icon: Icon(Icons.logout_rounded, color: c.error),
              label: Text(s.t('sign_out'), style: TextStyle(color: c.error)),
              style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(52)),
            ),
          ],
          if (_tab == 1)
            Ma3akCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Row(
                    children: <Widget>[
                      Icon(Icons.bedtime_outlined, color: c.primary, size: 22),
                      const SizedBox(width: 8),
                      Expanded(child: Text(s.t('sleep_mode'), style: Theme.of(context).textTheme.titleLarge)),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                        decoration: BoxDecoration(color: c.secondaryContainer, borderRadius: BorderRadius.circular(999)),
                        child: Text(
                          BedtimeMode.isActive(state.bedtimeSettings, DateTime.now())
                              ? s.pick(ar: 'مفعّل الآن', en: 'Active now')
                              : s.pick(ar: 'تلقائي', en: 'Auto'),
                          style: Theme.of(context).textTheme.labelSmall?.copyWith(color: c.onSecondaryContainer),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 6),
                  Text(
                    s.pick(
                      ar: 'وضع النوم يبدّل الألوان إلى لوحة دافئة مريحة للعين، ويكتم الإشعارات غير العاجلة من ${state.bedtimeSettings.startTime} إلى ${state.bedtimeSettings.endTime}.',
                      en: 'Sleep mode uses a warm palette for your eyes and mutes non-urgent alerts from ${state.bedtimeSettings.startTime} to ${state.bedtimeSettings.endTime}.',
                    ),
                    style: Theme.of(context).textTheme.bodyMedium?.copyWith(color: c.onSurfaceVariant),
                  ),
                  const Divider(height: 26),
                  Text(s.pick(ar: 'وضع التشغيل', en: 'Mode'), style: Theme.of(context).textTheme.titleMedium),
                  const SizedBox(height: 8),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: <Widget>[
                      for (final String opt in const <String>['auto', 'force_on', 'force_off'])
                        _Choice(
                          label: switch (opt) {
                            'force_on' => s.pick(ar: 'تشغيل إجباري', en: 'Always on'),
                            'force_off' => s.pick(ar: 'إيقاف إجباري', en: 'Always off'),
                            _ => s.pick(ar: 'تلقائي حسب الجدول', en: 'Auto schedule'),
                          },
                          selected: state.bedtimeSettings.manualOverride == opt,
                          onTap: () => stateVm.setBedtimeSettings(manualOverride: opt),
                        ),
                    ],
                  ),
                  const Divider(height: 26),
                  SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    activeThumbColor: c.primary,
                    value: state.bedtimeSettings.enabled,
                    onChanged: (bool value) => stateVm.setBedtimeEnabled(value),
                    title: Text(s.pick(ar: 'تشغيل الجدول الزمني', en: 'Enable schedule'), style: Theme.of(context).textTheme.titleMedium),
                    subtitle: Text(s.pick(ar: 'يعمل تلقائياً في الوقت المحدد', en: 'Turns on automatically at the set time')),
                  ),
                  const SizedBox(height: 8),
                  Row(
                    children: <Widget>[
                      Expanded(
                        child: OutlinedButton.icon(
                          onPressed: () => _pickBedtime(context, stateVm, isStart: true),
                          icon: const Icon(Icons.bedtime_outlined, size: 18),
                          label: Text('${s.pick(ar: 'من', en: 'From')} ${state.bedtimeSettings.startTime}'),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: OutlinedButton.icon(
                          onPressed: () => _pickBedtime(context, stateVm, isStart: false),
                          icon: const Icon(Icons.wb_twilight_outlined, size: 18),
                          label: Text('${s.pick(ar: 'إلى', en: 'To')} ${state.bedtimeSettings.endTime}'),
                        ),
                      ),
                    ],
                  ),
                  const Divider(height: 26),
                  SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    activeThumbColor: c.primary,
                    value: state.bedtimeSettings.muteNonEmergency,
                    onChanged: (bool value) => stateVm.setBedtimeSettings(muteNonEmergency: value),
                    title: Text(s.pick(ar: 'كتم الإشعارات غير العاجلة', en: 'Mute non-urgent alerts'), style: Theme.of(context).textTheme.titleMedium),
                    subtitle: Text(s.pick(ar: 'صمت هادئ أثناء وقت النوم', en: 'Quiet alerts during bedtime')),
                  ),
                  SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    activeThumbColor: c.primary,
                    value: state.bedtimeSettings.warmTintEnabled,
                    onChanged: (bool value) => stateVm.setBedtimeSettings(warmTintEnabled: value),
                    title: Text(s.pick(ar: 'ألوان دافئة مريحة للعين', en: 'Warm display tint'), style: Theme.of(context).textTheme.titleMedium),
                    subtitle: Text(s.pick(ar: 'ثيم النوم الدافئ مثل الويب', en: 'Warm sleep theme like the web')),
                  ),
                ],
              ),
            ),
          if (_tab == 2)
            Ma3akCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Text(
                    s.pick(
                      ar: 'الإشعارات تشتغل في أي وقت: والتطبيق مفتوح، في الخلفية، أو مقفول تماماً. اضغط على الوقت لتغيير موعد التذكير.',
                      en: 'Notifications work any time: app open, in background, or fully closed. Tap a time to change the reminder.',
                    ),
                    style: Theme.of(context).textTheme.bodySmall?.copyWith(color: c.onSurfaceVariant),
                  ),
                  const SizedBox(height: 8),
                  SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    activeThumbColor: c.primary,
                    value: state.notificationSettings.globalEnabled,
                    onChanged: (bool value) => stateVm.setNotificationPref(globalEnabled: value),
                    title: Text(s.t('smart_notifications'), style: Theme.of(context).textTheme.titleMedium),
                    subtitle: Text(s.pick(ar: 'تنبيهات في أنسب وقت لكل عادة', en: 'Alerts at the best time for each habit')),
                  ),
                  const Divider(),
                  SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    activeThumbColor: c.primary,
                    value: state.notificationSettings.soundEnabled,
                    onChanged: (bool value) => stateVm.setNotificationPref(soundEnabled: value),
                    title: Text(s.pick(ar: 'صوت التنبيه', en: 'Alert sound'), style: Theme.of(context).textTheme.titleMedium),
                  ),
                  const Divider(),
                  if (state.notificationSettings.reminders.isEmpty) ...<Widget>[
                    Text(
                      s.pick(
                        ar: 'مفيش مواعيد مخصصة: هيوصلك تذكير يومي افتراضي الساعة 9:00 صباحاً و 8:00 مساءً.',
                        en: 'No custom times yet: you will get default daily reminders at 9:00 AM and 8:00 PM.',
                      ),
                      style: Theme.of(context).textTheme.bodySmall,
                    ),
                    if (state.activeHabits.isNotEmpty) ...<Widget>[
                      const SizedBox(height: 8),
                      OutlinedButton.icon(
                        onPressed: () {
                          final List<Habit> active = state.activeHabits;
                          for (int i = 0; i < active.length && i < 2; i++) {
                            stateVm.setReminderTime(active[i].id, i == 0 ? '09:00' : '20:00');
                          }
                        },
                        icon: const Icon(Icons.alarm_add_rounded, size: 18),
                        label: Text(s.pick(ar: 'أضف مواعيد لعاداتي', en: 'Add times for my habits')),
                      ),
                    ],
                  ],
                  for (final HabitReminder r in state.notificationSettings.reminders)
                    Builder(
                      builder: (BuildContext context) {
                        String label = r.habitId;
                        for (final Habit h in state.habits) {
                          if (h.id == r.habitId) label = h.name(theme.isArabic ? 'ar' : 'en');
                        }
                        return ListTile(
                          contentPadding: EdgeInsets.zero,
                          title: Text(label, style: Theme.of(context).textTheme.bodyMedium),
                          subtitle: r.enabled
                              ? null
                              : Text(s.pick(ar: 'متوقف', en: 'Off'), style: Theme.of(context).textTheme.bodySmall),
                          trailing: InkWell(
                            onTap: () => _pickReminderTime(context, stateVm, r.time, (String t) => stateVm.setReminderTime(r.habitId, t)),
                            borderRadius: BorderRadius.circular(999),
                            child: Container(
                              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                              decoration: BoxDecoration(
                                color: c.secondaryContainer,
                                borderRadius: BorderRadius.circular(999),
                              ),
                              child: Row(
                                mainAxisSize: MainAxisSize.min,
                                children: <Widget>[
                                  Icon(Icons.schedule_rounded, size: 16, color: c.onSecondaryContainer),
                                  const SizedBox(width: 6),
                                  Text(r.time, style: Theme.of(context).textTheme.labelMedium?.copyWith(color: c.onSecondaryContainer)),
                                ],
                              ),
                            ),
                          ),
                        );
                      },
                    ),
                  const Divider(),
                  const SizedBox(height: 6),
                  FilledButton.icon(
                    onPressed: () async {
                      final bool ok = await stateVm.sendTestNotification();
                      if (!context.mounted) return;
                      ScaffoldMessenger.of(context).showSnackBar(
                        SnackBar(
                          content: Text(
                            ok
                                ? s.pick(ar: 'تم إرسال إشعار تجريبي. شوف شريط الإشعارات.', en: 'Test notification sent. Check your notification bar.')
                                : s.pick(ar: 'اسمح بالإشعارات من إعدادات الهاتف أولاً.', en: 'Allow notifications from phone settings first.'),
                          ),
                        ),
                      );
                    },
                    icon: const Icon(Icons.notifications_active_outlined),
                    label: Text(s.pick(ar: 'أرسل إشعار تجريبي الآن', en: 'Send a test notification now')),
                    style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(46)),
                  ),
                  const SizedBox(height: 8),
                  Text(
                    s.pick(
                      ar: 'ملاحظة: لكي تصل الإشعارات والتطبيق مقفول، افتح إعدادات الهاتف → معاك → البطارية → "بدون قيود" (Disable battery optimization).',
                      en: 'Note: for notifications to arrive while the app is closed, open phone settings → MA3AK → Battery → "Unrestricted" (disable battery optimization).',
                    ),
                    style: Theme.of(context).textTheme.bodySmall?.copyWith(color: c.onSurfaceVariant),
                  ),
                ],
              ),
            ),
        ],
      ),
    );
  }

  Future<void> _pickReminderTime(
    BuildContext context,
    AppStateViewModel vm,
    String current,
    void Function(String time) onPicked,
  ) async {
    final List<String> parts = current.split(':');
    final TimeOfDay initial = TimeOfDay(
      hour: int.tryParse(parts.isNotEmpty ? parts[0] : '') ?? 9,
      minute: int.tryParse(parts.length > 1 ? parts[1] : '') ?? 0,
    );
    final TimeOfDay? picked = await showTimePicker(context: context, initialTime: initial);
    if (picked == null) return;
    onPicked('${picked.hour.toString().padLeft(2, '0')}:${picked.minute.toString().padLeft(2, '0')}');
  }

  Future<void> _pickBedtime(BuildContext context, AppStateViewModel vm, {required bool isStart}) async {
    final BedtimeSettings current = vm.state.bedtimeSettings;
    final List<String> parts = (isStart ? current.startTime : current.endTime).split(':');
    final TimeOfDay initial = TimeOfDay(
      hour: int.tryParse(parts.isNotEmpty ? parts[0] : '') ?? 22,
      minute: int.tryParse(parts.length > 1 ? parts[1] : '') ?? 30,
    );
    final TimeOfDay? picked = await showTimePicker(context: context, initialTime: initial);
    if (picked == null) return;
    final String formatted =
        '${picked.hour.toString().padLeft(2, '0')}:${picked.minute.toString().padLeft(2, '0')}';
    if (isStart) {
      vm.setBedtimeSettings(startTime: formatted);
    } else {
      vm.setBedtimeSettings(endTime: formatted);
    }
  }
}

class _Tab extends StatelessWidget {
  const _Tab({required this.label, required this.selected, required this.onTap});

  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final Ma3akPalette c = context.colors;
    return Expanded(
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(999),
        child: Container(
          padding: const EdgeInsets.symmetric(vertical: 10, horizontal: 4),
          decoration: BoxDecoration(
            color: selected ? c.primary : Colors.transparent,
            borderRadius: BorderRadius.circular(999),
          ),
          child: Text(
            label,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            textAlign: TextAlign.center,
            style: Theme.of(context).textTheme.labelSmall?.copyWith(
                  color: selected ? c.onPrimary : c.onSurfaceVariant,
                ),
          ),
        ),
      ),
    );
  }
}

class _Choice extends StatelessWidget {
  const _Choice({required this.label, required this.selected, required this.onTap});

  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final Ma3akPalette c = context.colors;
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(999),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
        decoration: BoxDecoration(
          color: selected ? c.secondaryContainer : c.surfaceLow,
          borderRadius: BorderRadius.circular(999),
          border: Border.all(color: selected ? c.primary : c.outlineVariant),
        ),
        child: Text(
          label,
          style: Theme.of(context).textTheme.labelMedium?.copyWith(
                color: selected ? c.onSecondaryContainer : c.onSurfaceVariant,
              ),
        ),
      ),
    );
  }
}
