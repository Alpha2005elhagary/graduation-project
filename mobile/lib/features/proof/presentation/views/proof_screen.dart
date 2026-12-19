import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:provider/provider.dart';

import '../../../../app/dependencies.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/theme_view_model.dart';
import '../../../../core/widgets/app_widgets.dart';
import '../../../app_state/domain/entities/app_state.dart';
import '../../../app_state/presentation/viewmodels/app_state_view_model.dart';

/// Live-camera habit proof verification. Opens the device camera directly
/// (never the gallery), sends the photo to the server vision endpoint and
/// stores the result in the synced AppState so it appears on web too.
class ProofScreen extends StatefulWidget {
  const ProofScreen({super.key});

  @override
  State<ProofScreen> createState() => _ProofScreenState();
}

class _ProofScreenState extends State<ProofScreen> {
  String? _busyHabitId;
  final Map<String, Map<String, dynamic>> _results = <String, Map<String, dynamic>>{};
  final Map<String, String> _errors = <String, String>{};

  Future<void> _captureAndVerify(Habit habit) async {
    if (_busyHabitId != null) return;
    final bool arabic = context.read<ThemeViewModel>().isArabic;
    final String lang = arabic ? 'ar' : 'en';

    XFile? shot;
    try {
      shot = await ImagePicker().pickImage(
        source: ImageSource.camera,
        preferredCameraDevice: CameraDevice.rear,
        maxWidth: 1280,
        maxHeight: 1280,
        imageQuality: 85,
      );
    } catch (_) {
      if (mounted) {
        setState(() => _errors[habit.id] = arabic
            ? 'تعذر فتح الكاميرا. اسمح للتطبيق باستخدام الكاميرا وحاول مرة أخرى.'
            : 'Could not open the camera. Allow camera permission and try again.');
      }
      return;
    }
    if (shot == null || !mounted) return;

    setState(() {
      _busyHabitId = habit.id;
      _errors.remove(habit.id);
    });

    final remote = context.read<AppDependencies>().coachRemote;
    try {
      final List<int> bytes = await shot.readAsBytes();
      final String mime = shot.mimeType ??
          (shot.path.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg');
      final String base64Image = base64Encode(bytes);
      final Map<String, dynamic> result =
          await remote.verifyProof(
                taskTitle: arabic ? habit.nameAr : habit.nameEn,
                habitType: habit.type,
                imageBase64: base64Image,
                mimeType: mime,
                lang: lang,
              );
      if (!mounted) return;
      final bool verified = result['verified'] == true;
      final int score = result['matchScore'] is num
          ? (result['matchScore'] as num).round()
          : (int.tryParse('${result['matchScore'] ?? 0}') ?? 0);
      final String reason = (result['reason'] ?? result['feedback'] ?? '').toString();
      final AppStateViewModel stateVm = context.read<AppStateViewModel>();
      stateVm.saveHabitProof(<String, dynamic>{
        'habitId': habit.id,
        'selected': true,
        'status': verified ? 'verified' : 'rejected',
        'matchScore': score,
        'aiConfidence': score,
        'aiFeedback': reason,
        'visionVerifiedBadge': verified,
        'imageDataUrl': 'data:$mime;base64,$base64Image',
        'verifiedAt': DateTime.now().toIso8601String(),
      });
      if (verified) {
        final String? checked = stateVm.checkIn(habit.id, 'succeeded');
        // If it was already checked in today, keep the existing check-in.
        if (checked == null) {
          // Habit no longer exists; nothing else to do.
        }
      }
      setState(() {
        _results[habit.id] = <String, dynamic>{
          'verified': verified,
          'score': score,
          'reason': reason,
          'localFallback': result['localFallback'] == true,
        };
      });
    } catch (e) {
      if (!mounted) return;
      setState(() => _errors[habit.id] = arabic
          ? 'تعذر إكمال التحقق الآن. تحقق من الاتصال وحاول مرة أخرى.'
          : 'Could not complete verification now. Check your connection and try again.');
    } finally {
      if (mounted) setState(() => _busyHabitId = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    final Ma3akPalette c = context.colors;
    final bool arabic = context.watch<ThemeViewModel>().isArabic;
    final AppStateViewModel stateVm = context.watch<AppStateViewModel>();
    final List<Habit> habits = stateVm.state.activeHabits;

    return Scaffold(
      backgroundColor: c.background,
      appBar: AppBar(
        backgroundColor: c.background,
        foregroundColor: c.onSurface,
        title: Text(
          arabic ? 'التحقق بالكاميرا' : 'Camera verification',
          style: Theme.of(context).textTheme.titleLarge,
        ),
      ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 12, 20, 28),
        children: <Widget>[
          Text(
            arabic
                ? 'التقط صورة حقيقية بالكاميرا الآن. الذكاء الاصطناعي يتحقق أن الصورة تطابق العادة، وعند النجاح تُسجَّل العادة تلقائياً.'
                : 'Take a real photo with the live camera now. AI checks that it matches the habit, and the habit is completed automatically when verified.',
            style: Theme.of(context).textTheme.bodyMedium?.copyWith(color: c.onSurfaceVariant),
          ),
          const SizedBox(height: 16),
          if (habits.isEmpty)
            Ma3akCard(
              child: Text(
                arabic
                    ? 'أضف عادة أولاً من الصفحة الرئيسية، ثم ارجع هنا للتحقق بالكاميرا.'
                    : 'Add a habit first from Home, then come back here to verify with the camera.',
                style: Theme.of(context).textTheme.bodyMedium,
              ),
            ),
          for (final Habit habit in habits) ...<Widget>[
            const SizedBox(height: 12),
            Ma3akCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Row(
                    children: <Widget>[
                      Icon(
                        habit.type == 'quit'
                            ? Icons.block_rounded
                            : Icons.check_circle_outline_rounded,
                        color: c.primary,
                        size: 20,
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          arabic ? habit.nameAr : habit.nameEn,
                          style: Theme.of(context).textTheme.titleMedium,
                        ),
                      ),
                      if (habit.checkIns.any((HabitCheckIn ci) =>
                          ci.dateKey == _todayKey() && ci.outcome != 'relapsed'))
                        Icon(Icons.verified_rounded, color: c.primary, size: 20),
                    ],
                  ),
                  const SizedBox(height: 10),
                  FilledButton.icon(
                    onPressed: _busyHabitId == null ? () => _captureAndVerify(habit) : null,
                    icon: _busyHabitId == habit.id
                        ? SizedBox(
                            width: 18,
                            height: 18,
                            child: CircularProgressIndicator(strokeWidth: 2, color: c.onPrimary),
                          )
                        : const Icon(Icons.camera_alt_rounded),
                    label: Text(
                      _busyHabitId == habit.id
                          ? (arabic ? 'جاري التحقق...' : 'Verifying...')
                          : (arabic ? 'افتح الكاميرا والتقط صورة' : 'Open camera and capture'),
                    ),
                    style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(48)),
                  ),
                  if (_errors[habit.id] != null) ...<Widget>[
                    const SizedBox(height: 8),
                    Text(
                      _errors[habit.id]!,
                      style: Theme.of(context).textTheme.bodySmall?.copyWith(color: c.error),
                    ),
                  ],
                  if (_results[habit.id] != null) ...<Widget>[
                    const SizedBox(height: 10),
                    _ResultBox(result: _results[habit.id]!, arabic: arabic),
                  ],
                ],
              ),
            ),
          ],
        ],
      ),
    );
  }

  static String _todayKey() {
    final DateTime n = DateTime.now();
    return '${n.year}-${n.month.toString().padLeft(2, '0')}-${n.day.toString().padLeft(2, '0')}';
  }
}

class _ResultBox extends StatelessWidget {
  const _ResultBox({required this.result, required this.arabic});

  final Map<String, dynamic> result;
  final bool arabic;

  @override
  Widget build(BuildContext context) {
    final Ma3akPalette c = context.colors;
    final bool verified = result['verified'] == true;
    final int score = (result['score'] as num?)?.toInt() ?? 0;
    final String reason = (result['reason'] ?? '').toString();
    final bool fallback = result['localFallback'] == true;
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: verified ? c.secondaryContainer : c.errorContainer,
        borderRadius: BorderRadius.circular(14),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Row(
            children: <Widget>[
              Icon(
                verified ? Icons.verified_rounded : Icons.gpp_maybe_rounded,
                size: 18,
                color: verified ? c.onSecondaryContainer : c.onErrorContainer,
              ),
              const SizedBox(width: 6),
              Expanded(
                child: Text(
                  verified
                      ? (arabic ? 'تم التحقق بنجاح · $score%' : 'Verified · $score%')
                      : (arabic ? 'لم يتم التحقق · $score%' : 'Not verified · $score%'),
                  style: Theme.of(context).textTheme.labelLarge?.copyWith(
                        color: verified ? c.onSecondaryContainer : c.onErrorContainer,
                      ),
                ),
              ),
            ],
          ),
          if (reason.isNotEmpty) ...<Widget>[
            const SizedBox(height: 6),
            Text(
              reason,
              style: Theme.of(context).textTheme.bodySmall?.copyWith(
                    color: verified ? c.onSecondaryContainer : c.onErrorContainer,
                  ),
            ),
          ],
          if (fallback) ...<Widget>[
            const SizedBox(height: 6),
            Text(
              arabic
                  ? 'خدمة الرؤية غير مهيأة على الخادم حالياً.'
                  : 'Vision service is not configured on the server yet.',
              style: Theme.of(context).textTheme.bodySmall?.copyWith(
                    color: verified ? c.onSecondaryContainer : c.onErrorContainer,
                  ),
            ),
          ],
        ],
      ),
    );
  }
}
