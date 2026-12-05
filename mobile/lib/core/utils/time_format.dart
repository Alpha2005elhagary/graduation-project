import 'package:intl/intl.dart';

/// Formats a stored `HH:mm` reminder time the same way the web app does
/// (`toLocaleTimeString("ar-EG", {hour:"2-digit", minute:"2-digit"})`),
/// i.e. `٠٨:٠٠ م` in Arabic and `08:00 PM` in English.
/// Arabic-Indic digits (`٢٠٢٦`), the way the web app renders Arabic numbers.
String toArabicDigits(String value) {
  const western = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
  const arabic = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  var out = value;
  for (var i = 0; i < 10; i++) {
    out = out.replaceAll(western[i], arabic[i]);
  }
  return out;
}

String formatClockTime(String hhmm, {required bool isAr}) {
  final parts = hhmm.split(':');
  final hour = int.tryParse(parts.first) ?? 0;
  final minute = int.tryParse(parts.length > 1 ? parts[1] : '0') ?? 0;
  final value = DateTime(2000, 1, 1, hour.clamp(0, 23), minute.clamp(0, 59));
  final formatted = DateFormat('hh:mm a', isAr ? 'ar' : 'en').format(value);
  return isAr ? toArabicDigits(formatted) : formatted;
}

/// Month + year heading for the monthly calendar (`ديسمبر ٢٠٢٦`).
String formatMonthYear(DateTime date, {required bool isAr}) {
  final formatted = DateFormat('MMMM yyyy', isAr ? 'ar' : 'en').format(date);
  return isAr ? toArabicDigits(formatted) : formatted;
}

/// Short weekday labels (Sunday first), matching the web calendar header.
List<String> weekdayLabels({required bool isAr}) {
  // 2024-01-07 was a Sunday.
  final sunday = DateTime(2024, 1, 7);
  return List<String>.generate(
    7,
    (i) => DateFormat('EEE', isAr ? 'ar' : 'en').format(sunday.add(Duration(days: i))),
  );
}
