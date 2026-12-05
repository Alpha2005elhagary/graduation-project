import '../../domain/entities/entities.dart';

List<TrophyStatus> evaluateTrophies(List<Habit> habits) {
  // ... ported
  Habit? earlyBirdHabit;
  HabitCheckIn? earlyBirdCheckIn;
  int earlyBirdCount = 0;
  int overcameCount = 0;
  Habit? maxStreakHabit;
  int maxStreak = 0;
  final activeCategories = <HabitCategory>{};

  for (final habit in habits) {
    if (habit.streakDays > maxStreak) {
      maxStreak = habit.streakDays;
      maxStreakHabit = habit;
    }
    if (habit.streakDays >= 1) activeCategories.add(habit.category);
    for (final ci in habit.checkIns) {
      if (ci.outcome == CheckInOutcome.overcame) overcameCount++;
      if (ci.outcome != CheckInOutcome.relapsed) {
        final hour = parseCheckInHour(ci);
        if (hour != null && hour < 8) {
          earlyBirdCount++;
          earlyBirdHabit ??= habit;
          earlyBirdCheckIn ??= ci;
        }
      }
    }
  }

  int buildProgress(int current, int target) =>
      (current.clamp(0, target) / (target < 1 ? 1 : target) * 100).round().clamp(0, 100);

  return [
    TrophyStatus(
      id: TrophyId.earlyBird,
      accent: 'amber',
      unlocked: earlyBirdCount >= 1,
      currentValue: earlyBirdCount.clamp(0, 1),
      targetValue: 1,
      progressPercent: buildProgress(earlyBirdCount, 1).toDouble(),
      unitType: 'checkins',
      titleAr: 'طائر الصباح',
      titleEn: 'Early Bird',
      descriptionAr: 'إتمام عادة وتسجيلها بنجاح قبل الساعة 8:00 صباحاً.',
      descriptionEn: 'Complete and log a habit check-in before 8:00 AM.',
      unlockContextAr: (earlyBirdCount >= 1 && earlyBirdHabit != null && earlyBirdCheckIn != null)
          ? '${earlyBirdHabit.nameAr} · ${earlyBirdCheckIn.timestamp}'
          : null,
      unlockContextEn: (earlyBirdCount >= 1 && earlyBirdHabit != null && earlyBirdCheckIn != null)
          ? '${earlyBirdHabit.nameEn} · ${earlyBirdCheckIn.timestamp}'
          : null,
    ),
    TrophyStatus(
      id: TrophyId.streak7,
      accent: 'teal',
      unlocked: maxStreak >= 7,
      currentValue: maxStreak,
      targetValue: 7,
      progressPercent: buildProgress(maxStreak, 7).toDouble(),
      unitType: 'days',
      titleAr: 'زخم الأسبوع',
      titleEn: '7-Day Momentum',
      descriptionAr: 'الوصول إلى سلسلة التزام لمدة 7 أيام متواصلة في عادة واحدة.',
      descriptionEn: 'Maintain a 7-day consecutive streak on any habit.',
      unlockContextAr: (maxStreak >= 7 && maxStreakHabit != null) ? '${maxStreakHabit.nameAr} · ${maxStreakHabit.streakDays} يوم' : null,
      unlockContextEn: (maxStreak >= 7 && maxStreakHabit != null) ? '${maxStreakHabit.nameEn} · ${maxStreakHabit.streakDays} days' : null,
    ),
    TrophyStatus(
      id: TrophyId.streak21,
      accent: 'blue',
      unlocked: maxStreak >= 21,
      currentValue: maxStreak,
      targetValue: 21,
      progressPercent: buildProgress(maxStreak, 21).toDouble(),
      unitType: 'days',
      titleAr: 'ترسيخ 21 يوماً',
      titleEn: '21-Day Habit Anchor',
      descriptionAr: 'تحقيق 21 يوماً متواصلاً لتثبيت عادة يومية مستدامة.',
      descriptionEn: 'Reach a 21-day streak to anchor a lasting daily routine.',
      unlockContextAr: (maxStreak >= 21 && maxStreakHabit != null) ? '${maxStreakHabit.nameAr} · ${maxStreakHabit.streakDays} يوم' : null,
      unlockContextEn: (maxStreak >= 21 && maxStreakHabit != null) ? '${maxStreakHabit.nameEn} · ${maxStreakHabit.streakDays} days' : null,
    ),
    TrophyStatus(
      id: TrophyId.urgeConqueror,
      accent: 'emerald',
      unlocked: overcameCount >= 3,
      currentValue: overcameCount,
      targetValue: 3,
      progressPercent: buildProgress(overcameCount, 3).toDouble(),
      unitType: 'urges',
      titleAr: 'قاهر الرغبات',
      titleEn: 'Urge Conqueror',
      descriptionAr: 'تجاوز 3 رغبات صعبة بنجاح وتدوين لحظة الصمود.',
      descriptionEn: 'Successfully overcome 3 logged cravings or difficult urges.',
      unlockContextAr: overcameCount >= 3 ? '$overcameCount رغبات متجاوزة' : null,
      unlockContextEn: overcameCount >= 3 ? '$overcameCount urges overcome' : null,
    ),
    TrophyStatus(
      id: TrophyId.allRounder,
      accent: 'indigo',
      unlocked: activeCategories.length >= 3,
      currentValue: activeCategories.length,
      targetValue: 3,
      progressPercent: buildProgress(activeCategories.length, 3).toDouble(),
      unitType: 'categories',
      titleAr: 'التوازن الشامل',
      titleEn: 'Balanced Builder',
      descriptionAr: 'الحفاظ على سلاسل نشطة في 3 تصنيفات مختلفة للحياة.',
      descriptionEn: 'Hold active streaks across 3 distinct life categories.',
      unlockContextAr: activeCategories.length >= 3 ? '${activeCategories.length} / 4 تصنيفات نشطة' : null,
      unlockContextEn: activeCategories.length >= 3 ? '${activeCategories.length} / 4 active categories' : null,
    ),
    TrophyStatus(
      id: TrophyId.streak100,
      accent: 'gold',
      unlocked: maxStreak >= 100,
      currentValue: maxStreak,
      targetValue: 100,
      progressPercent: buildProgress(maxStreak, 100).toDouble(),
      unitType: 'days',
      titleAr: 'سلسلة المئة يوم',
      titleEn: '100 Day Streak',
      descriptionAr: 'إنجاز استثنائي بالثبات 100 يوم متواصل على نفس العادة.',
      descriptionEn: 'Reach a monumental 100-day unbroken streak on a single habit.',
      unlockContextAr: (maxStreak >= 100 && maxStreakHabit != null) ? '${maxStreakHabit.nameAr} · ${maxStreakHabit.streakDays} يوم' : null,
      unlockContextEn: (maxStreak >= 100 && maxStreakHabit != null) ? '${maxStreakHabit.nameEn} · ${maxStreakHabit.streakDays} days' : null,
    ),
  ];
}

int? parseCheckInHour(HabitCheckIn ci) {
  if (ci.loggedHour != null && ci.loggedHour! >= 0 && ci.loggedHour! <= 23) {
    return ci.loggedHour;
  }
  // basic parse of timestamp "HH:MM"
  final m = RegExp(r'(\d{1,2}):(\d{2})').firstMatch(ci.timestamp);
  if (m == null) return null;
  final hour = int.tryParse(m.group(1)!);
  if (hour == null || hour < 0 || hour > 23) return null;
  return hour;
}