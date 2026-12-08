import 'package:flutter_test/flutter_test.dart';
import 'package:ma3ak_flutter/core/utils/leveling.dart';

void main() {
  test('tiers are ordered by ascending minimum days', () {
    expect(levelTiers.first.id, 'starter');
    expect(levelTiers.first.minDays, 0);
    expect(levelTiers.last.id, 'diamond');
    expect(levelTiers.length, 6);

    for (var i = 1; i < levelTiers.length; i++) {
      expect(levelTiers[i].minDays, greaterThan(levelTiers[i - 1].minDays));
    }
  });

  test('no habits keeps the starter tier with no progress', () {
    final progress = calculateLevelProgress([]);

    expect(progress.totalStreakDays, 0);
    expect(progress.currentTier.id, 'starter');
    expect(progress.nextTier?.id, 'bronze');
    expect(progress.progressPercent, 0);
    expect(progress.daysToNext, 7);
  });
}
