import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../../../core/localization/app_strings.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/theme_view_model.dart';
import '../../../../core/utils/avatar_image.dart';
import '../../../../core/utils/leveling.dart';
import '../../../../core/widgets/app_widgets.dart';
import '../../../app_state/domain/entities/app_state.dart';
import '../../../app_state/presentation/viewmodels/app_state_view_model.dart';
import '../viewmodels/analytics_view_model.dart';

class AchievementsScreen extends StatelessWidget {
  const AchievementsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final AppStrings s = AppStrings.of(context);
    final Ma3akPalette c = context.colors;
    final bool arabic = context.watch<ThemeViewModel>().isArabic;
    final AppState state = context.watch<AppStateViewModel>().state;
    final AnalyticsViewModel analytics = context.watch<AnalyticsViewModel>();
    final LevelInfo level = LevelInfo.fromDays(state.totalStreakDays);

    final int bestStreak = state.activeHabits.isEmpty
        ? 0
        : state.activeHabits.map((Habit h) => h.streakDays).reduce((int a, int b) => a >= b ? a : b);
    final int overcame = state.activeHabits
        .fold<int>(0, (int sum, Habit h) => sum + h.checkIns.where((HabitCheckIn ch) => ch.outcome == 'overcame').length);
    final int categories = state.activeHabits.map((Habit h) => h.category).toSet().length;
    final List<_Trophy> trophies = <_Trophy>[
      _Trophy(Icons.wb_sunny_outlined, s.pick(ar: 'طائر الصباح', en: 'Early bird'), analytics.totalCheckIns > 0 ? 1 : 0, 1),
      _Trophy(Icons.local_fire_department_outlined, s.pick(ar: 'زخم الأسبوع', en: 'Weekly momentum'), bestStreak.clamp(0, 7), 7),
      _Trophy(Icons.workspace_premium_outlined, s.pick(ar: 'ترسيخ 21 يوماً', en: '21-day anchor'), bestStreak.clamp(0, 21), 21),
      _Trophy(Icons.shield_outlined, s.pick(ar: 'قاهر الرغبات', en: 'Urge conqueror'), overcame.clamp(0, 3), 3),
      _Trophy(Icons.explore_outlined, s.pick(ar: 'التوازن الشامل', en: 'All-rounder'), categories.clamp(0, 3), 3),
      _Trophy(Icons.military_tech_outlined, s.pick(ar: 'سلسلة المئة يوم', en: 'Hundred-day streak'), state.totalStreakDays.clamp(0, 100), 100),
    ];
    final int unlocked = trophies.where((_Trophy t) => t.progress >= 1).length;

    return Scaffold(
      body: SafeArea(
        child: Column(
          children: <Widget>[
            Ma3akPageHeader(title: s.t('achievements_title')),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.fromLTRB(20, 10, 20, 28),
                children: <Widget>[
                  Ma3akCard(
                    child: Column(
                      children: <Widget>[
                        Row(
                          children: <Widget>[
                            _ProfileAvatar(avatar: state.userAvatar),
                            const SizedBox(width: 12),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: <Widget>[
                                  Text(state.displayName, style: Theme.of(context).textTheme.titleLarge),
                                  Text(
                                    '${s.t('level')} ${level.level} · ${level.name(arabic)} · ${state.totalStreakDays} ${s.t('days')}',
                                    style: Theme.of(context).textTheme.bodySmall,
                                  ),
                                ],
                              ),
                            ),
                            OutlinedButton(
                              onPressed: () => context.push('/profile/edit'),
                              style: OutlinedButton.styleFrom(minimumSize: const Size(0, 36)),
                              child: Text(s.t('edit_name')),
                            ),
                          ],
                        ),
                        const SizedBox(height: 14),
                        ClipRRect(
                          borderRadius: BorderRadius.circular(999),
                          child: LinearProgressIndicator(
                            value: (level.progressPercent ?? 0) / 100,
                            minHeight: 8,
                            backgroundColor: c.secondaryContainer,
                            color: c.primary,
                          ),
                        ),
                        const SizedBox(height: 8),
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: <Widget>[
                            Text('${level.currentDays} ${s.t('days')}', style: Theme.of(context).textTheme.labelSmall),
                            Text('${level.progressPercent ?? 0}%', style: Theme.of(context).textTheme.labelSmall?.copyWith(color: c.primary)),
                          ],
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 14),
                  Row(
                    children: <Widget>[
                      for (final ({int minDays, String ar, String en}) tier in LevelInfo.tiers)
                        Expanded(
                          child: Padding(
                            padding: const EdgeInsets.symmetric(horizontal: 2),
                            child: Column(
                              children: <Widget>[
                                Container(
                                  height: 6,
                                  decoration: BoxDecoration(
                                    color: state.totalStreakDays >= tier.minDays ? c.primary : c.surfaceHigh,
                                    borderRadius: BorderRadius.circular(999),
                                  ),
                                ),
                                const SizedBox(height: 4),
                                Text(
                                  arabic ? tier.ar : tier.en,
                                  maxLines: 1,
                                  overflow: TextOverflow.clip,
                                  style: Theme.of(context).textTheme.labelSmall?.copyWith(fontSize: 9),
                                ),
                              ],
                            ),
                          ),
                        ),
                    ],
                  ),
                  const SizedBox(height: 18),
                  Ma3akSectionTitle(s.pick(ar: 'كأس الإنجازات الكبرى ($unlocked/${trophies.length})', en: 'Achievements ($unlocked/${trophies.length})')),
                  const SizedBox(height: 12),
                  GridView.count(
                    crossAxisCount: 2,
                    shrinkWrap: true,
                    physics: const NeverScrollableScrollPhysics(),
                    mainAxisSpacing: 10,
                    crossAxisSpacing: 10,
                    childAspectRatio: 1.18,
                    children: <Widget>[
                      for (final _Trophy t in trophies) _TrophyCard(trophy: t),
                    ],
                  ),
                  const SizedBox(height: 16),
                  Ma3akListTile(
                    icon: Icons.insert_chart_outlined_rounded,
                    title: s.t('analytics_title'),
                    subtitle: s.pick(
                      ar: '${state.activeHabits.length} عادات · ${analytics.totalCheckIns} سجل · ${analytics.commitmentPercent}%',
                      en: '${state.activeHabits.length} habits · ${analytics.totalCheckIns} logs · ${analytics.commitmentPercent}%',
                    ),
                    onTap: () => context.push('/analytics'),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _ProfileAvatar extends StatelessWidget {
  const _ProfileAvatar({required this.avatar});

  final String? avatar;

  @override
  Widget build(BuildContext context) {
    final Uint8List? bytes = avatarBytesFromDataUrl(avatar);
    if (bytes == null) {
      return const Ma3akIconBadge(Icons.person_outline_rounded, size: 54);
    }
    return Container(
      width: 54,
      height: 54,
      decoration: BoxDecoration(shape: BoxShape.circle, color: context.colors.secondaryContainer),
      clipBehavior: Clip.antiAlias,
      child: Image.memory(bytes, fit: BoxFit.cover, gaplessPlayback: true),
    );
  }
}

class _Trophy {
  const _Trophy(this.icon, this.title, this.value, this.target);

  final IconData icon;
  final String title;
  final int value;
  final int target;

  double get progress => target == 0 ? 0 : (value / target).clamp(0.0, 1.0);
}

class _TrophyCard extends StatelessWidget {
  const _TrophyCard({required this.trophy});

  final _Trophy trophy;

  @override
  Widget build(BuildContext context) {
    final Ma3akPalette c = context.colors;
    final bool unlocked = trophy.progress >= 1;
    return Ma3akCard(
      padding: const EdgeInsets.all(14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Ma3akIconBadge(
            trophy.icon,
            size: 38,
            background: unlocked ? c.secondaryContainer : c.surfaceContainer,
            color: unlocked ? c.primary : c.onSurfaceVariant,
          ),
          const SizedBox(height: 8),
          Text(trophy.title, maxLines: 1, overflow: TextOverflow.ellipsis, style: Theme.of(context).textTheme.labelLarge),
          const Spacer(),
          Text('${trophy.value}/${trophy.target}', style: Theme.of(context).textTheme.bodySmall),
          const SizedBox(height: 4),
          ClipRRect(
            borderRadius: BorderRadius.circular(999),
            child: LinearProgressIndicator(
              value: trophy.progress,
              minHeight: 6,
              backgroundColor: c.surfaceHigh,
              color: c.primary,
            ),
          ),
        ],
      ),
    );
  }
}
