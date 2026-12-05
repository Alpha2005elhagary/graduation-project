import '../../domain/entities/entities.dart';

class LevelTier {
  const LevelTier({required this.id, required this.level, required this.minDays, required this.nameAr, required this.nameEn});
  final String id;
  final int level;
  final int minDays;
  final String nameAr;
  final String nameEn;
}

const List<LevelTier> levelTiers = [
  LevelTier(id: 'starter', level: 1, minDays: 0, nameAr: 'المبتدئ', nameEn: 'Starter'),
  LevelTier(id: 'bronze', level: 2, minDays: 7, nameAr: 'البرونزي', nameEn: 'Bronze'),
  LevelTier(id: 'silver', level: 3, minDays: 21, nameAr: 'الفضي', nameEn: 'Silver'),
  LevelTier(id: 'gold', level: 4, minDays: 45, nameAr: 'الذهبي', nameEn: 'Gold'),
  LevelTier(id: 'platinum', level: 5, minDays: 90, nameAr: 'البلاتيني', nameEn: 'Platinum'),
  LevelTier(id: 'diamond', level: 6, minDays: 180, nameAr: 'الماسي', nameEn: 'Diamond'),
];

class LevelProgress {
  const LevelProgress({required this.totalStreakDays, required this.currentTier, required this.nextTier, required this.progressPercent, required this.daysToNext});
  final int totalStreakDays;
  final LevelTier currentTier;
  final LevelTier? nextTier;
  final int progressPercent;
  final int daysToNext;
}

LevelProgress calculateLevelProgress(List<Habit> habits) {
  final totalStreakDays = habits.fold<int>(0, (sum, h) => sum + (h.streakDays > 0 ? h.streakDays : 0));
  var currentIdx = 0;
  for (var i = 0; i < levelTiers.length; i++) {
    if (totalStreakDays >= levelTiers[i].minDays) currentIdx = i;
  }
  final currentTier = levelTiers[currentIdx];
  final nextTier = currentIdx + 1 < levelTiers.length ? levelTiers[currentIdx + 1] : null;
  var progressPercent = 100;
  var daysToNext = 0;
  if (nextTier != null) {
    final span = (nextTier.minDays - currentTier.minDays).clamp(1, 1 << 31);
    final covered = (totalStreakDays - currentTier.minDays).clamp(0, 1 << 31);
    progressPercent = ((covered / span) * 100).round().clamp(0, 100);
    daysToNext = (nextTier.minDays - totalStreakDays).clamp(0, 1 << 31);
  }
  return LevelProgress(
    totalStreakDays: totalStreakDays,
    currentTier: currentTier,
    nextTier: nextTier,
    progressPercent: progressPercent,
    daysToNext: daysToNext,
  );
}
