/// Level and badge rules derived from total streak days, mirroring the web app.
class LevelInfo {
  const LevelInfo({
    required this.level,
    required this.nameAr,
    required this.nameEn,
    required this.minDays,
    required this.currentDays,
    required this.nextDays,
  });

  final int level;
  final String nameAr;
  final String nameEn;
  final int minDays;
  final int currentDays;
  final int? nextDays;

  String name(bool arabic) => arabic ? nameAr : nameEn;

  int? get progressPercent {
    final int? next = nextDays;
    if (next == null) return 100;
    final int span = next - minDays;
    if (span <= 0) return 100;
    return (((currentDays - minDays) / span) * 100).clamp(0, 100).round();
  }

  static const List<({int minDays, String ar, String en})> tiers = <({int minDays, String ar, String en})>[
    (minDays: 0, ar: 'المبتدئ', en: 'Starter'),
    (minDays: 7, ar: 'البرونزي', en: 'Bronze'),
    (minDays: 21, ar: 'الفضي', en: 'Silver'),
    (minDays: 45, ar: 'الذهبي', en: 'Gold'),
    (minDays: 90, ar: 'البلاتيني', en: 'Platinum'),
    (minDays: 180, ar: 'الماسي', en: 'Diamond'),
  ];

  static LevelInfo fromDays(int days) {
    int index = 0;
    for (int i = 0; i < tiers.length; i++) {
      if (days >= tiers[i].minDays) index = i;
    }
    final ({int minDays, String ar, String en}) tier = tiers[index];
    return LevelInfo(
      level: index + 1,
      nameAr: tier.ar,
      nameEn: tier.en,
      minDays: tier.minDays,
      currentDays: days,
      nextDays: index + 1 < tiers.length ? tiers[index + 1].minDays : null,
    );
  }
}
