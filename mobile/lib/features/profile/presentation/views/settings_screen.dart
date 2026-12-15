import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../../../app/main_shell.dart';
import '../../../../core/localization/app_strings.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/theme_view_model.dart';
import '../../../../core/utils/leveling.dart';
import '../../../../core/widgets/app_widgets.dart';
import '../../../app_state/domain/entities/app_state.dart';
import '../../../app_state/presentation/viewmodels/app_state_view_model.dart';
import '../../../auth/presentation/viewmodels/auth_view_model.dart';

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
                          onTap: () => theme.setTheme(mode),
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
                    onPressed: () => context.push('/help'),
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
                  Text(s.t('sleep_mode'), style: Theme.of(context).textTheme.titleLarge),
                  const SizedBox(height: 6),
                  Text(
                    s.pick(
                      ar: 'وضع النوم يبدّل الألوان إلى لوحة دافئة مريحة للعين، ويكتم الإشعارات غير العاجلة من ${state.bedtimeSettings.startTime} إلى ${state.bedtimeSettings.endTime}.',
                      en: 'Sleep mode uses a warm palette for your eyes and mutes non-urgent alerts from ${state.bedtimeSettings.startTime} to ${state.bedtimeSettings.endTime}.',
                    ),
                    style: Theme.of(context).textTheme.bodyMedium?.copyWith(color: c.onSurfaceVariant),
                  ),
                  const SizedBox(height: 14),
                  SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    activeThumbColor: c.primary,
                    value: theme.isSleepMode,
                    onChanged: (bool value) {
                      theme.setTheme(value ? AppThemeMode.sleep : AppThemeMode.light);
                      stateVm.setBedtimeEnabled(value);
                    },
                    title: Text(s.t('sleep_mode'), style: Theme.of(context).textTheme.titleMedium),
                    subtitle: Text('${state.bedtimeSettings.startTime} — ${state.bedtimeSettings.endTime}'),
                  ),
                ],
              ),
            ),
          if (_tab == 2)
            Ma3akCard(
              child: Column(
                children: <Widget>[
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
                          trailing: Text(r.time, style: Theme.of(context).textTheme.labelMedium?.copyWith(color: c.primary)),
                        );
                      },
                    ),
                ],
              ),
            ),
        ],
      ),
    );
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
