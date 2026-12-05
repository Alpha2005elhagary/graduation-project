import 'dart:math' as math;

import 'package:intl/intl.dart';

class WeeklySentimentDay {
  final String dateKey;
  final String dayLabel;
  final int sentimentScore;
  final String moodLabel;
  final bool hasEntry;
  final String? snippet;
  const WeeklySentimentDay({
    required this.dateKey,
    required this.dayLabel,
    required this.sentimentScore,
    required this.moodLabel,
    required this.hasEntry,
    this.snippet,
  });
}

class WeeklySentimentAnalysis {
  final String trendDirection; // upward | steady | recovering
  final String headline;
  final String summaryParagraph;
  final List<String> themes;
  final String coachNote;
  final List<WeeklySentimentDay> dailyScores;
  final bool aiGenerated;
  const WeeklySentimentAnalysis({
    required this.trendDirection,
    required this.headline,
    required this.summaryParagraph,
    required this.themes,
    required this.coachNote,
    required this.dailyScores,
    required this.aiGenerated,
  });
}

String toReflectionDateKey(DateTime date) {
  return '${date.year}-${date.month.toString().padLeft(2, '0')}-${date.day.toString().padLeft(2, '0')}';
}

int scoreReflectionLocally(String content, int bedtimeMood) {
  final lower = content.toLowerCase();
  int score = bedtimeMood * 8 + 12;
  const positive = [
    'هادئ','هدوء','راحة','ممتن','أفضل','سعيد','نجحت','تجاوزت','ثقة','إيجابي','فخور','فرق','نمت',
    'calm','peace','grateful','better','proud','steady','rested','relief','good','clear','confident','relaxed',
  ];
  const strain = [
    'توتر','متوتر','متعب','ضغط','قلق','رغبة','صعب','تعب','حزن','إرهاق',
    'stress','tired','anxious','craving','hard','exhausted','overwhelmed','urge','worried','rough',
  ];
  for (final w in positive) {
    if (lower.contains(w)) score += 4;
  }
  for (final w in strain) {
    if (lower.contains(w)) score -= 4;
  }
  return math.max(18, math.min(96, score.round()));
}

String _moodLabelForScore(int score, bool isAr) {
  if (isAr) {
    if (score >= 78) return 'هدوء وإيجابية';
    if (score >= 62) return 'توازن مستقر';
    if (score >= 46) return 'تحدٍّ وتأقلم';
    return 'إجهاد مسائي';
  }
  if (score >= 78) return 'Calm & Positive';
  if (score >= 62) return 'Steady Balance';
  if (score >= 46) return 'Reflective Effort';
  return 'Evening Strain';
}

WeeklySentimentAnalysis buildLocalWeeklySentiment(
  List<dynamic> reflections,
  bool isAr,
) {
  final byDate = <String, Map<String, dynamic>>{};
  for (final r in reflections) {
    final m = r as Map<String, dynamic>? ?? {};
    final key = m['dateKey'] as String? ?? '';
    if (key.isNotEmpty && !byDate.containsKey(key)) {
      byDate[key] = m;
    }
  }

  final today = DateTime.now();
  final today0 = DateTime(today.year, today.month, today.day);

  final shortFmt = DateFormat(isAr ? 'EEE' : 'EEE', isAr ? 'ar' : 'en');

  final dailyScores = <WeeklySentimentDay>[];
  int lastKnownScore = 60;

  for (var offset = 6; offset >= 0; offset--) {
    final d = today0.subtract(Duration(days: offset));
    final key = toReflectionDateKey(d);
    final entry = byDate[key];
    final dayLabel = offset == 0 ? (isAr ? 'الليلة' : 'Tonight') : shortFmt.format(d);
    if (entry != null) {
      final content = entry['content'] as String? ?? '';
      final mood = (entry['bedtimeMood'] as num?)?.toInt() ?? 7;
      final score = (entry['sentimentScore'] as num?)?.toInt() ?? scoreReflectionLocally(content, mood);
      lastKnownScore = score;
      final snippet = content.length > 72 ? '${content.substring(0, 72)}…' : content;
      dailyScores.add(WeeklySentimentDay(
        dateKey: key,
        dayLabel: dayLabel,
        sentimentScore: score,
        moodLabel: _moodLabelForScore(score, isAr),
        hasEntry: true,
        snippet: snippet,
      ));
    } else {
      dailyScores.add(WeeklySentimentDay(
        dateKey: key,
        dayLabel: dayLabel,
        sentimentScore: lastKnownScore,
        moodLabel: isAr ? 'تقدير متواصل' : 'Carryover',
        hasEntry: false,
      ));
    }
  }

  final entriesInWindow = dailyScores.where((d) => d.hasEntry).toList();
  final firstScore = entriesInWindow.isNotEmpty ? entriesInWindow.first.sentimentScore : 60;
  final lastScore = entriesInWindow.isNotEmpty ? entriesInWindow.last.sentimentScore : 60;
  final delta = lastScore - firstScore;
  int scoreSum = 0;
  for (final d in entriesInWindow) {
    scoreSum += d.sentimentScore;
  }
  final avgScore = entriesInWindow.isNotEmpty
      ? (scoreSum / entriesInWindow.length).round()
      : 60;

  final trendDirection = delta >= 8 ? 'upward' : (delta <= -6 ? 'recovering' : 'steady');

  final headline = trendDirection == 'upward'
      ? (isAr ? 'تحسن واضح في هدوء المساء هذا الأسبوع' : 'Rising evening calm across your week')
      : trendDirection == 'recovering'
          ? (isAr ? 'مسار تعافٍ مرن رغم ضغوط المساء' : 'Resilient recovery through evening strain')
          : (isAr ? 'توازن عاطفي مستقر قبل النوم' : 'Steady bedtime emotional balance');

  final summaryParagraph = entriesInWindow.isEmpty
      ? (isAr ? 'ابدأ بكتابة أول تأمل قبل النوم الليلة ليقوم المدرب الذكي برسم منحنى المشاعر الأسبوعي لك.' : 'Write your first before-bed reflection tonight so the AI Coach can map your weekly sentiment trend.')
      : (isAr
          ? 'سجّلت ${entriesInWindow.length} تأملات ليلية هذا الأسبوع بمتوسط صفاء مشاعر $avgScore%، ${delta >= 5 ? 'مع صعود تدريجي بمقدار +$delta% يعكس تحسن قدرتك على تهدئة التوتر المسائي.' : 'مع استمرار قدرتك على ملاحظة مشاعرك وتخفيف اندفاع الرغبات قبل النوم.'}'
          : 'Across ${entriesInWindow.length} bedtime reflections this week, your emotional clarity averaged $avgScore%, ${delta >= 5 ? 'climbing +$delta points as your evening wind-down habits strengthened.' : 'showing consistent self-awareness as you navigate evening triggers before sleep.'}');

  final themes = isAr
      ? ['هدوء المساء', 'مقاومة الرغبة', 'روتين النوم']
      : ['Evening Calm', 'Urge Resilience', 'Wind-Down Routine'];

  final coachNote = isAr
      ? 'دقيقتان من تدوين ما تشعر به قبل النوم تفرّغان ذهنك من ضغط اليوم وتهيّئان صباحاً أكثر ثباتاً.'
      : 'Two quiet minutes of bedtime reflection offload the day\'s tension and set up a calmer tomorrow.';

  return WeeklySentimentAnalysis(
    trendDirection: trendDirection,
    headline: headline,
    summaryParagraph: summaryParagraph,
    themes: themes,
    coachNote: coachNote,
    dailyScores: dailyScores,
    aiGenerated: false,
  );
}