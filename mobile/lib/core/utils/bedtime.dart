import '../../domain/entities/entities.dart';

bool isBedtimeModeActive(BedtimeSettings s, DateTime now) {
  if (s.manualOverride == BedtimeOverride.forceOn) return true;
  if (s.manualOverride == BedtimeOverride.forceOff) return false;
  if (!s.enabled) return false;
  final start = _parse(s.startTime);
  final end = _parse(s.endTime);
  final minutes = now.hour * 60 + now.minute;
  if (start <= end) {
    return minutes >= start && minutes < end;
  } else {
    // overnight
    return minutes >= start || minutes < end;
  }
}

int _parse(String hhmm) {
  final parts = hhmm.split(':');
  final h = int.tryParse(parts.isNotEmpty ? parts[0] : '0') ?? 0;
  final m = int.tryParse(parts.length > 1 ? parts[1] : '0') ?? 0;
  return h * 60 + m;
}