import 'dart:convert';
import 'dart:math';

import 'package:http/http.dart' as http;

import '../../domain/repositories/ai_coach_repository.dart';

class AiCoachRepositoryImpl implements IAiCoachRepository {
  AiCoachRepositoryImpl({this.defaultBaseUrl});

  final String? defaultBaseUrl;

  @override
  Future<String> chat({
    required List<Map<String, String>> messages,
    required String userProfileText,
    required List<Map<String, dynamic>> habits,
    required String userName,
    required String lang,
    String? baseUrl,
  }) async {
    final url = (baseUrl ?? defaultBaseUrl);
    if (url == null || url.isEmpty) {
      return _smartReply(messages, userProfileText, habits, userName, lang);
    }
    try {
      final res = await http.post(
        Uri.parse('$url/api/coach/chat'),
        headers: {'Content-Type': 'application/json'},
        body: jsonEncode({
          'messages': messages,
          'userProfileText': userProfileText,
          'habits': habits,
          'userName': userName,
          'lang': lang,
        }),
      ).timeout(const Duration(seconds: 20));
      if (res.statusCode == 200) {
        final data = jsonDecode(res.body) as Map<String, dynamic>;
        final reply = data['reply'];
        if (reply is String && reply.isNotEmpty) return reply;
      }
      return _smartReply(messages, userProfileText, habits, userName, lang);
    } catch (_) {
      return _smartReply(messages, userProfileText, habits, userName, lang);
    }
  }

  String _smartReply(
    List<Map<String, String>> messages,
    String userProfileText,
    List<Map<String, dynamic>> habits,
    String userName,
    String lang,
  ) {
    final isAr = lang == 'ar';
    final lastUser = messages.isNotEmpty ? messages.last['content'] ?? '' : '';
    final lower = lastUser.toLowerCase();
    final active = habits.where((h) => h['type'] != 'archived').toList();
    final maxStreak = active.isEmpty
        ? 0
        : active.map((h) => (h['streakDays'] as num?)?.toInt() ?? 0).reduce(max);
    final highCraving = active.any((h) => ((h['lastCraving'] as num?)?.toInt() ?? 0) >= 7);
    final lowMood = active.any((h) => ((h['lastMood'] as num?)?.toInt() ?? 10) <= 4);

    // Crisis / urge
    if (lower.contains('craving') || lower.contains('urge') || lower.contains('رغبة') || lower.contains('إغراء') || lower.contains('أريد') && lower.contains('دخان')) {
      if (isAr) {
        return 'أنا معك. جرّب قاعدة 5 دقائق: أخر الرغبة 5 دقائق، غير مكانك، وتنفس 4-7-8 (شهيق 4، حبس 7، زفير 8). تذكّر دافعك: ${userProfileText.trim().isEmpty ? 'أنت قوي' : userProfileText.trim()}.';
      }
      return 'I am with you. Try the 5-minute delay: postpone the urge 5 minutes, change your environment, breathe 4-7-8 (inhale 4, hold 7, exhale 8). Remember your motivation: ${userProfileText.trim().isEmpty ? 'you are strong' : userProfileText.trim()}.';
    }

    // Stress / anxiety
    if (lower.contains('stress') || lower.contains('anxious') || lower.contains('توتر') || lower.contains('قلق') || lower.contains(' pressures')) {
      if (isAr) {
        return 'التوتر شائع. خطوات سريعة: 1) تنفس 4-7-8 (3 دورات). 2) اشرب ماء. 3) 10 خطوات. 4) سجّل 3 أشياء ممتنة. ${maxStreak > 0 ? 'سلسلتك $maxStreak أيام — لا تكسرها.' : ''}';
      }
      return 'Stress is common. Quick steps: 1) Breathe 4-7-8 (3 cycles). 2) Drink water. 3) Walk 10 steps. 4) Note 3 gratitudes. ${maxStreak > 0 ? 'Your $maxStreak-day streak — protect it.' : ''}';
    }

    // Plan / habits
    if (lower.contains('plan') || lower.contains('habit') || lower.contains('خطة') || lower.contains('عادة') || lower.contains('روتين')) {
      if (isAr) {
        return 'خطة بسيطة (7 أيام): 1) اختر 1-2 عادات. 2) حدّد وقتاً محدداً. 3) تتبع يومياً. 4) مكافأة صغيرة. 5) مراجعة كل 7 أيام. ${active.length} عادات نشطة حالياً — ${active.length >= 3 ? 'ركّز على الأهم' : 'أضف عادة إيجابية'}.';
      }
      return 'Simple plan (7 days): 1) Pick 1-2 habits. 2) Fix a time. 3) Track daily. 4) Small reward. 5) Review weekly. You have ${active.length} active habits — ${active.length >= 3 ? 'focus on the top one' : 'add one positive habit'}.';
    }

    // Sleep
    if (lower.contains('sleep') || lower.contains('نوم') || lower.contains('أرق')) {
      if (isAr) {
        return 'لتحسين النوم: 1) أوقف الشاشات قبل ساعة. 2) غرفة باردة/مظلمة. 3) تنفس 4-7-8. 4) وقت ثابت. 5) تجنب الكافيين بعد 2 ظهراً. وضع النوم في التطبيق يساعد.';
      }
      return 'For better sleep: 1) Screens off 1h before. 2) Cool/dark room. 3) 4-7-8 breathing. 4) Fixed bedtime. 5) No caffeine after 2pm. Bedtime mode helps.';
    }

    // Greeting / thanks
    if (lower.contains('hi') || lower.contains('hello') || lower.contains('مرحبا') || lower.contains('سلام') || lower.contains('شكرا') || lower.contains('thank')) {
      if (isAr) {
        return 'أهلاً $userName! أنا مدربك. ${active.isNotEmpty ? 'لديك $active.length عادات نشطة وسلسلة $maxStreak أيام.' : 'لنبدأ بعادة واحدة.'} كيف أستطيع مساعدتك اليوم؟';
      }
      return 'Hello $userName! I am your coach. ${active.isNotEmpty ? 'You have $active.length active habits and a $maxStreak-day streak.' : 'Let us start with one habit.'} How can I help today?';
    }

    // Default contextual
    if (isAr) {
      final risk = highCraving ? 'خطر مرتفع — استخدم التأجيل.' : (lowMood ? 'مزاج منخفض — كن لطيفاً مع نفسك.' : 'أنت على المسار.');
      return 'أنا مدربك الذكي. $risk ${active.isNotEmpty ? 'تابع $maxStreak-day streak.' : 'ابدأ بعادة صغيرة.'} ${userProfileText.trim().isNotEmpty ? 'تذكّر دافعك.' : ''}';
    }
    final risk = highCraving ? 'High risk — use delay.' : (lowMood ? 'Low mood — be kind to yourself.' : 'You are on track.');
    return 'I am your AI coach. $risk ${active.isNotEmpty ? 'Keep your $maxStreak-day streak.' : 'Start small.'} ${userProfileText.trim().isNotEmpty ? 'Remember your motivation.' : ''}';
  }
}