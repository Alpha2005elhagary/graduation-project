/// Date helpers for Africa/Cairo, the timezone the product is built around.
class CairoDate {
  const CairoDate._();

  /// Egypt uses UTC+2 in winter and UTC+3 during daylight saving time
  /// (from the last Friday of April to the last Thursday of October).
  static DateTime now() {
    final DateTime utc = DateTime.now().toUtc();
    return utc.add(Duration(hours: _offsetHours(utc)));
  }

  static int _offsetHours(DateTime utc) {
    final int year = utc.year;
    final DateTime lastFridayApril = _lastWeekday(year, 4, DateTime.friday);
    final DateTime lastThursdayOctober = _lastWeekday(year, 10, DateTime.thursday);
    final bool dst = !utc.isBefore(lastFridayApril) && utc.isBefore(lastThursdayOctober);
    return dst ? 3 : 2;
  }

  static DateTime _lastWeekday(int year, int month, int weekday) {
    final DateTime lastDay = DateTime.utc(year, month + 1, 0);
    final int diff = (lastDay.weekday - weekday + 7) % 7;
    return DateTime.utc(year, month, lastDay.day - diff);
  }

  static String keyOf(DateTime date) {
    final String m = date.month.toString().padLeft(2, '0');
    final String d = date.day.toString().padLeft(2, '0');
    return '${date.year}-$m-$d';
  }

  static String todayKey() => keyOf(now());

  static DateTime parseKey(String key) {
    final List<String> parts = key.split('-');
    if (parts.length != 3) return now();
    return DateTime(
      int.tryParse(parts[0]) ?? 2000,
      int.tryParse(parts[1]) ?? 1,
      int.tryParse(parts[2]) ?? 1,
    );
  }

  static String formatArDay(DateTime date) {
    const List<String> weekdays = <String>['الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت', 'الأحد'];
    const List<String> months = <String>[
      'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
      'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر',
    ];
    return '${weekdays[date.weekday - 1]}، ${date.day} ${months[date.month - 1]}';
  }

  static String formatEnDay(DateTime date) {
    const List<String> weekdays = <String>['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const List<String> months = <String>[
      'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
      'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
    ];
    return '${weekdays[date.weekday - 1]}, ${date.day} ${months[date.month - 1]}';
  }
}
