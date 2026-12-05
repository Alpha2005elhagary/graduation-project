import 'dart:convert';
import 'dart:io' show File, Directory;

import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/services.dart' show MethodChannel;
import 'package:flutter/material.dart';
import 'package:path_provider/path_provider.dart';
import 'package:image_picker/image_picker.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../../core/theme/app_tokens.dart';
import '../../../core/routing/app_router.dart';
import '../../../core/utils/csv_download_stub.dart' if (dart.library.html) '../../../core/utils/csv_download_web.dart';
import '../../../core/utils/leveling.dart';
import '../../../core/utils/trophies.dart';
import '../../../domain/entities/entities.dart';
import '../../../presentation/viewmodels/app_state_view_model.dart';
import '../../../presentation/widgets/progress_chart_widget.dart';
import '../../../presentation/widgets/sidebar_layout.dart';

class ProfileScreen extends StatefulWidget {
  const ProfileScreen({super.key});

  @override
  State<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends State<ProfileScreen> {
  int _trophyFilter = 0; // 0 all, 1 open, 2 in progress
  int _rangeDays = 30;
  bool _showReport = false;
  bool _editing = false;
  final _firstCtrl = TextEditingController();
  final _lastCtrl = TextEditingController();
  final _noteCtrl = TextEditingController();

  @override
  void dispose() {
    _firstCtrl.dispose();
    _lastCtrl.dispose();
    _noteCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final vm = context.watch<AppStateViewModel>();
    final isAr = vm.lang == Language.ar;
    final trophies = evaluateTrophies(vm.habits);
    final unlocked = trophies.where((t) => t.unlocked).length;
    int maxStreak = 0;
    for (final h in vm.habits) {
      if (h.streakDays > maxStreak) maxStreak = h.streakDays;
    }
    final activeCount = vm.activeHabits.length;
    final archivedCount = vm.habits.where((h) => h.archived).length;
    final level = calculateLevelProgress(vm.activeHabits);
    final levelName = isAr ? level.currentTier.nameAr : level.currentTier.nameEn;
    final levelNum = level.currentTier.level;
    final progressToNext = level.progressPercent / 100;
    final daysToNext = level.daysToNext;
    final nextLevelName = level.nextTier == null ? levelName : (isAr ? level.nextTier!.nameAr : level.nextTier!.nameEn);

    // Progress analysis stats (filtered by selected date range)
    final habitCount = vm.activeHabits.length;
    final cutoff = DateTime.now().subtract(Duration(days: _rangeDays));
    int dailyLogCount = 0;
    for (final h in vm.habits) {
      for (final ci in h.checkIns) {
        DateTime? d;
        if (ci.dateKey != null) {
          try { d = DateTime.parse(ci.dateKey!); } catch (_) { d = null; }
        }
        if (d == null || !d.isBefore(cutoff)) {
          dailyLogCount++;
        }
      }
    }
    int streakSum = 0;
    for (final h in vm.activeHabits) {
      streakSum += h.streakDays;
    }
    final avgCommitment = habitCount == 0 || _rangeDays == 0
        ? 0
        : ((streakSum / (habitCount * _rangeDays)) * 100).clamp(0, 100).round();

    Widget infoCard(String label, String value, IconData icon) => Container(
          margin: const EdgeInsets.only(bottom: 8),
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(color: Theme.of(context).cardColor, borderRadius: BorderRadius.circular(16), border: Border.all(color: AppTokens.border(context)), boxShadow: AppTokens.cardShadow(context)),
          child: Row(
            children: [
              Container(width: 36, height: 36, decoration: BoxDecoration(color: AppTokens.softTeal(context), borderRadius: BorderRadius.circular(10)), child: Icon(icon, color: const Color(0xFF14B8A6), size: 18)),
              const SizedBox(width: 12),
              Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(label, style: TextStyle(fontSize: 12, color: AppTokens.textSecondary(context))),
                Text(value, style: const TextStyle(fontWeight: FontWeight.bold)),
              ])),
            ],
          ),
        );

    final filteredTrophies = trophies.where((t) {
      if (_trophyFilter == 1) return t.unlocked;
      if (_trophyFilter == 2) return !t.unlocked;
      return true;
    }).toList();

    final contentWidth = MediaQuery.sizeOf(context).width;
    final hPad = ((contentWidth - 1024) / 2).clamp(16.0, 1200.0);

    return SidebarLayout(
      child: ListView(
        padding: EdgeInsets.fromLTRB(hPad, 16, hPad, 16),
        children: [
          Text(isAr ? 'الملف الشخصي' : 'Profile', style: TextStyle(fontSize: MediaQuery.sizeOf(context).width >= 640 ? 30 : 24, fontWeight: FontWeight.bold)),
          const SizedBox(height: 12),
          // Avatar / identity card
          Container(
            padding: EdgeInsets.all(MediaQuery.sizeOf(context).width >= 640 ? 28 : 16),
            decoration: BoxDecoration(color: Theme.of(context).cardColor, borderRadius: BorderRadius.circular(16), border: Border.all(color: AppTokens.border(context)), boxShadow: AppTokens.cardShadow(context)),
            child: Row(
              children: [
                GestureDetector(
                  onTap: () => _pickAvatar(vm, isAr),
                  child: Stack(
                    children: [
                      _avatarWidget(vm),
                      Positioned(bottom: 0, right: 0, child: Container(width: 22, height: 22, decoration: BoxDecoration(color: Theme.of(context).cardColor, shape: BoxShape.circle, border: Border.all(color: const Color(0xFF14B8A6))), child: const Icon(Icons.camera_alt, size: 12, color: Color(0xFF14B8A6)))),
                    ],
                  ),
                ),
                const SizedBox(width: 16),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(vm.userName, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.bold)),
                      const SizedBox(height: 4),
                      Text('${isAr ? 'المستوى' : 'Level'} $levelNum · $levelName', style: TextStyle(fontSize: 13, color: AppTokens.textSecondary(context))),
                      Text('$maxStreak ${isAr ? 'يوم' : 'days'}', style: TextStyle(fontSize: 12, color: AppTokens.muted(context))),
                    ],
                  ),
                ),
                const SizedBox(width: 8),
                Column(
                  children: [
                    IconButton(
                      tooltip: isAr ? 'التنبيهات' : 'Notifications',
                      onPressed: vm.openNotifications,
                      icon: Stack(
                        clipBehavior: Clip.none,
                        children: [
                          const Icon(Icons.notifications, color: Color(0xFF14B8A6)),
                          if (vm.unreadNotificationsCount > 0)
                            Positioned(right: -4, top: -4, child: Container(padding: const EdgeInsets.all(3), decoration: const BoxDecoration(color: Color(0xFF3B82F6), shape: BoxShape.circle), child: Text('${vm.unreadNotificationsCount}', style: const TextStyle(color: Colors.white, fontSize: 8, fontWeight: FontWeight.bold)))),
                        ],
                      ),
                    ),
                    IconButton(
                      tooltip: isAr ? 'تعديل' : 'Edit',
                      onPressed: () {
                        _firstCtrl.text = vm.userFirstName;
                        _lastCtrl.text = vm.userLastName;
                        _noteCtrl.text = vm.userProfileText;
                        setState(() => _editing = !_editing);
                      },
                      icon: Icon(_editing ? Icons.close : Icons.edit, color: const Color(0xFF14B8A6)),
                    ),
                  ],
                ),
              ],
            ),
          ),
          if (_editing) ...[
            const SizedBox(height: 12),
            Container(
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(color: Theme.of(context).cardColor, borderRadius: BorderRadius.circular(16), border: Border.all(color: AppTokens.border(context))),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(isAr ? 'تعديل الملف' : 'Edit profile', style: const TextStyle(fontWeight: FontWeight.bold)),
                  const SizedBox(height: 10),
                  Row(children: [
                    Expanded(child: TextField(controller: _firstCtrl, decoration: InputDecoration(labelText: isAr ? 'الاسم الأول' : 'First name', isDense: true, border: const OutlineInputBorder()))),
                    const SizedBox(width: 8),
                    Expanded(child: TextField(controller: _lastCtrl, decoration: InputDecoration(labelText: isAr ? 'اسم العائلة' : 'Last name', isDense: true, border: const OutlineInputBorder()))),
                  ]),
                  const SizedBox(height: 8),
                  TextField(controller: _noteCtrl, maxLines: 2, decoration: InputDecoration(labelText: isAr ? 'ملاحظتك الشخصية (للمدرب)' : 'Personal note (for coach)', isDense: true, border: const OutlineInputBorder())),
                  if (vm.userAvatar != null && vm.userAvatar!.isNotEmpty) ...[
                    const SizedBox(height: 8),
                    Align(
                      alignment: AlignmentDirectional.centerStart,
                      child: TextButton.icon(
                        onPressed: () => vm.setUser(vm.userFirstName, vm.userLastName, vm.userEmail, null),
                        icon: const Icon(Icons.hide_image_outlined, size: 16, color: Color(0xFFE11D48)),
                        label: Text(isAr ? 'إزالة الصورة' : 'Remove photo', style: const TextStyle(fontSize: 12, color: Color(0xFFE11D48))),
                      ),
                    ),
                  ],
                  const SizedBox(height: 10),
                  Align(
                    alignment: AlignmentDirectional.centerEnd,
                    child: ElevatedButton(
                      style: ElevatedButton.styleFrom(backgroundColor: const Color(0xFF14B8A6)),
                      onPressed: () {
                        vm.setUser(_firstCtrl.text.trim(), _lastCtrl.text.trim(), vm.userEmail, vm.userAvatar);
                        vm.setUserProfileText(_noteCtrl.text.trim());
                        setState(() => _editing = false);
                        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(isAr ? 'تم الحفظ' : 'Saved')));
                      },
                      child: Text(isAr ? 'حفظ' : 'Save', style: const TextStyle(color: Colors.white)),
                    ),
                  ),
                ],
              ),
            ),
          ],
          const SizedBox(height: 8),
          infoCard(isAr ? 'العادات النشطة' : 'Active habits', '$activeCount', Icons.local_fire_department),
          infoCard(isAr ? 'مؤرشفة' : 'Archived', '$archivedCount', Icons.archive),
          infoCard(isAr ? 'الإنجازات' : 'Achievements', '$unlocked/${trophies.length}', Icons.emoji_events),
          const SizedBox(height: 8),
          SizedBox(
            width: double.infinity,
            child: ElevatedButton.icon(
              style: ElevatedButton.styleFrom(backgroundColor: const Color(0xFF14B8A6)),
              onPressed: () => context.go(AppRouter.reflections),
              icon: const Icon(Icons.book, color: Colors.white),
              label: Text(isAr ? 'التأمل اليومي' : 'Daily reflection', style: const TextStyle(color: Colors.white)),
            ),
          ),
          const SizedBox(height: 12),
          // Level & trophies
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(color: Theme.of(context).cardColor, borderRadius: BorderRadius.circular(16), border: Border.all(color: AppTokens.border(context)), boxShadow: AppTokens.cardShadow(context)),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Wrap(
                  alignment: WrapAlignment.spaceBetween,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  spacing: 12,
                  runSpacing: 8,
                  children: [
                    Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text('$levelNum', style: const TextStyle(fontSize: 28, fontWeight: FontWeight.bold, color: Color(0xFF14B8A6))),
                        const SizedBox(width: 8),
                        Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                          Text(isAr ? 'المستوى' : 'Level', style: TextStyle(fontSize: 12, color: AppTokens.textSecondary(context))),
                          Text('$levelNum · $levelName', style: const TextStyle(fontWeight: FontWeight.bold)),
                        ]),
                      ],
                    ),
                    Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
                      Text('$maxStreak ${isAr ? 'يوم' : 'days'}', style: const TextStyle(fontWeight: FontWeight.bold)),
                      if (level.nextTier != null) Text('$daysToNext ${isAr ? 'يوم' : 'days'} → $nextLevelName', style: TextStyle(fontSize: 11, color: AppTokens.muted(context))),
                    ]),
                  ],
                ),
                const SizedBox(height: 8),
                LinearProgressIndicator(value: progressToNext, backgroundColor: AppTokens.nested(context), valueColor: const AlwaysStoppedAnimation(Color(0xFF14B8A6)), minHeight: 8, borderRadius: BorderRadius.circular(4)),
                const SizedBox(height: 4),
                Text('${(progressToNext * 100).round()}%', style: TextStyle(fontSize: 11, color: AppTokens.muted(context))),
                const SizedBox(height: 12),
                // tier list
                for (final tier in levelTiers.where((t) => t.minDays > 0))
                  Padding(
                    padding: const EdgeInsets.symmetric(vertical: 2),
                    child: Row(
                      children: [
                        Text(isAr ? tier.nameAr : tier.nameEn, style: TextStyle(fontSize: 12, fontWeight: level.totalStreakDays >= tier.minDays ? FontWeight.bold : FontWeight.normal, color: level.totalStreakDays >= tier.minDays ? const Color(0xFF14B8A6) : const Color(0xFF94A3B8))),
                        const Spacer(),
                        Text('${tier.minDays} ${isAr ? 'يوم' : 'days'}', style: TextStyle(fontSize: 11, color: AppTokens.muted(context))),
                      ],
                    ),
                  ),
              ],
            ),
          ),
          const SizedBox(height: 12),
          // Trophy cup
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(color: Theme.of(context).cardColor, borderRadius: BorderRadius.circular(16), border: Border.all(color: AppTokens.border(context)), boxShadow: AppTokens.cardShadow(context)),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    const Icon(Icons.emoji_events, color: Colors.amber),
                    const SizedBox(width: 8),
                    Text(isAr ? 'كأس الإنجازات الكبرى' : 'Trophy Cup', style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold)),
                    const Spacer(),
                    Text('$unlocked/${trophies.length}', style: const TextStyle(fontWeight: FontWeight.bold)),
                  ],
                ),
                const SizedBox(height: 4),
                Text(isAr ? 'شارات متحركة تُفتح تلقائياً عند تحقيق محطات فارقة.' : 'Animated badges unlock automatically at milestone achievements.', style: TextStyle(fontSize: 11, color: AppTokens.muted(context))),
                const SizedBox(height: 8),
                SegmentedButton<int>(
                  segments: [
                    ButtonSegment(value: 0, label: Text(isAr ? 'الكل' : 'All')),
                    ButtonSegment(value: 1, label: Text(isAr ? 'المفتوحة' : 'Open')),
                    ButtonSegment(value: 2, label: Text(isAr ? 'قيد التقدم' : 'In progress')),
                  ],
                  selected: {_trophyFilter},
                  onSelectionChanged: (s) => setState(() => _trophyFilter = s.first),
                ),
                const SizedBox(height: 8),
                ...filteredTrophies.map((t) => Container(
                      margin: const EdgeInsets.only(bottom: 8),
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(color: t.unlocked ? AppTokens.softEmerald(context) : AppTokens.nested(context), borderRadius: BorderRadius.circular(12), border: Border.all(color: t.unlocked ? AppTokens.softEmeraldBorder(context) : AppTokens.border(context))),
                      child: Row(
                        children: [
                          Icon(t.unlocked ? Icons.check_circle : Icons.lock, color: t.unlocked ? Colors.teal : Colors.grey),
                          const SizedBox(width: 10),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(isAr ? t.titleAr : t.titleEn, style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 13)),
                                Text(isAr ? t.descriptionAr : t.descriptionEn, style: TextStyle(fontSize: 11, color: AppTokens.textSecondary(context))),
                                if (t.unlocked && t.unlockContextAr != null)
                                  Text(isAr ? t.unlockContextAr! : t.unlockContextEn!, style: const TextStyle(fontSize: 10, color: Color(0xFF0F766E))),
                                if (!t.unlocked)
                                  Text('${t.currentValue}/${t.targetValue} ${isAr ? 'سجّل عادة للتقدم' : 'log a habit to progress'}', style: TextStyle(fontSize: 10, color: AppTokens.muted(context))),
                              ],
                            ),
                          ),
                          if (!t.unlocked)
                            SizedBox(width: 60, child: LinearProgressIndicator(value: t.progressPercent / 100, backgroundColor: AppTokens.border(context), valueColor: const AlwaysStoppedAnimation(Color(0xFF14B8A6)), minHeight: 4, borderRadius: BorderRadius.circular(2))),
                        ],
                      ),
                    )),
              ],
            ),
          ),
          const SizedBox(height: 12),
          const ProgressChartWidget(),
          const SizedBox(height: 12),
          // Progress analysis
          Container(
            padding: EdgeInsets.all(MediaQuery.sizeOf(context).width >= 640 ? 28 : 16),
            decoration: BoxDecoration(color: Theme.of(context).cardColor, borderRadius: BorderRadius.circular(16), border: Border.all(color: AppTokens.border(context)), boxShadow: AppTokens.cardShadow(context)),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    const Icon(Icons.bar_chart, color: Color(0xFF3B82F6), size: 20),
                    const SizedBox(width: 8),
                    Text(isAr ? 'تحليل التقدم' : 'Progress analysis', style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold)),
                  ],
                ),
                const SizedBox(height: 8),
                Wrap(
                  spacing: 6,
                  runSpacing: 6,
                  children: [
                    for (final d in [7, 30, 60, 90])
                      ChoiceChip(
                        label: Text('$d ${isAr ? 'يوم' : 'days'}', style: const TextStyle(fontSize: 11)),
                        selected: _rangeDays == d,
                        onSelected: (_) => setState(() => _rangeDays = d),
                      ),
                  ],
                ),
                const SizedBox(height: 10),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    OutlinedButton.icon(
                      style: OutlinedButton.styleFrom(minimumSize: const Size(0, 44), shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16))),
                      onPressed: vm.habits.isEmpty
                          ? null
                          : () async {
                              try {
                                final csv = _buildCsv(vm);
                                final todayStr = DateTime.now().toIso8601String().substring(0, 10);
                                final filename = 'ma3ak-habits-${_rangeDays}d-$todayStr.csv';
                                if (kIsWeb) {
                                  await downloadCsvWeb(csv, filename);
                                  if (!context.mounted) return;
                                  ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(isAr ? 'تم تحميل ملف CSV' : 'CSV file downloaded')));
                                } else {
                                  // Mobile: try Downloads, then external storage, then app docs
                                  Directory? dir;
                                  try {
                                    dir = await getDownloadsDirectory();
                                  } catch (_) {
                                    dir = null;
                                  }
                                  if (dir == null) {
                                    try {
                                      dir = await getExternalStorageDirectory();
                                    } catch (_) {
                                      dir = null;
                                    }
                                  }
                                  dir ??= await getApplicationDocumentsDirectory();
                                  final file = File('${dir.path}/$filename');
                                  await file.writeAsString(csv, encoding: utf8);
                                  // Try to open the file with system viewer via MethodChannel
                                  try {
                                    const channel = MethodChannel('ma3ak/files');
                                    await channel.invokeMethod('openFile', {'path': file.path});
                                  } catch (_) {}
                                  if (!context.mounted) return;
                                  ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(isAr ? 'تم حفظ CSV: ${file.path}' : 'CSV saved: ${file.path}'), duration: const Duration(seconds: 8)));
                                }
                              } catch (e) {
                                if (!context.mounted) return;
                                ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(isAr ? 'فشل تصدير CSV' : 'CSV export failed')));
                              }
                            },
                      icon: const Icon(Icons.download, size: 16, color: Color(0xFF14B8A6)),
                      label: Text(isAr ? 'تصدير ملف CSV' : 'Export CSV', style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600)),
                    ),
                    ElevatedButton.icon(
                      style: ElevatedButton.styleFrom(
                        backgroundColor: _showReport ? const Color(0xFF475569) : const Color(0xFF3B82F6),
                        minimumSize: const Size(0, 44),
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                      ),
                      onPressed: () => setState(() => _showReport = !_showReport),
                      icon: Icon(_showReport ? Icons.visibility_off : Icons.bar_chart, size: 16, color: Colors.white),
                      label: Text(_showReport ? (isAr ? 'إخفاء التحليل' : 'Hide analysis') : (isAr ? 'حلل تقدمي' : 'Analyze progress'), style: const TextStyle(color: Colors.white, fontSize: 11, fontWeight: FontWeight.w600)),
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                Divider(height: 1, color: Theme.of(context).dividerColor.withValues(alpha: 0.15)),
                const SizedBox(height: 8),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceAround,
                  children: [
                    _stat('$habitCount', isAr ? 'عادات' : 'Habits'),
                    _stat('$dailyLogCount', isAr ? 'سجل يومي' : 'Daily log'),
                    _stat('$avgCommitment%', isAr ? 'متوسط الالتزام' : 'Avg commitment'),
                  ],
                ),
                if (_showReport) ..._reportBlock(vm, isAr, avgCommitment, dailyLogCount),

              ],
            ),
          ),
          const SizedBox(height: 12),
          // Focus history (last 7 days)
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(color: Theme.of(context).cardColor, borderRadius: BorderRadius.circular(16), border: Border.all(color: AppTokens.border(context)), boxShadow: AppTokens.cardShadow(context)),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(children: [
                  const Icon(Icons.timer_outlined, color: Color(0xFF14B8A6), size: 20),
                  const SizedBox(width: 8),
                  Text(isAr ? 'سجل التركيز' : 'Focus history', style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold)),
                  const Spacer(),
                  Text('${vm.focusHistory.fold<int>(0, (s, f) => s + f.minutes)} ${isAr ? 'دقيقة' : 'min'}', style: TextStyle(fontSize: 12, color: AppTokens.textSecondary(context))),
                ]),
                const SizedBox(height: 10),
                if (vm.focusHistory.isEmpty)
                  Text(isAr ? 'لا توجد جلسات تركيز بعد' : 'No focus sessions yet', style: TextStyle(fontSize: 12, color: AppTokens.textSecondary(context)))
                else
                  ...vm.focusHistory.reversed.take(7).map((f) => Padding(
                        padding: const EdgeInsets.only(bottom: 6),
                        child: Row(children: [
                          Expanded(child: Text(f.dateKey, style: TextStyle(fontSize: 12, color: AppTokens.textSecondary(context)))),
                          Text('${f.sessions} ${isAr ? 'جلسة' : 'sessions'} · ${f.minutes} ${isAr ? 'د' : 'm'}', style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: Color(0xFF0F766E))),
                        ]),
                      )),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Future<void> _pickAvatar(AppStateViewModel vm, bool isAr) async {
    try {
      final picked = await ImagePicker().pickImage(source: ImageSource.gallery, maxWidth: 512, imageQuality: 85);
      if (picked == null) return;
      final bytes = await picked.readAsBytes();
      final encoded = base64Encode(bytes);
      vm.setUser(vm.userFirstName, vm.userLastName, vm.userEmail, encoded);
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(isAr ? 'تعذر اختيار الصورة' : 'Could not pick image')));
    }
  }

  Widget _avatarWidget(AppStateViewModel vm) {
    final raw = vm.userAvatar;
    if (raw != null && raw.isNotEmpty) {
      try {
        final data = raw.contains(',') ? raw.split(',').last : raw;
        return CircleAvatar(radius: 32, backgroundColor: const Color(0xFF14B8A6), backgroundImage: MemoryImage(base64Decode(data)));
      } catch (_) {
        // fall through to initials
      }
    }
    return CircleAvatar(
      radius: 32,
      backgroundColor: const Color(0xFF14B8A6),
      child: Text(vm.userName.isNotEmpty ? vm.userName[0] : 'U', style: const TextStyle(color: Colors.white, fontSize: 24, fontWeight: FontWeight.bold)),
    );
  }

  String _buildCsv(AppStateViewModel vm) {
    // Prepend UTF-8 BOM so Arabic text opens cleanly in Excel & Google Sheets
    final buf = StringBuffer('\uFEFF');
    buf.writeln('habit,type,category,goalDays,streakDays,checkIns');
    for (final h in vm.habits) {
      String esc(String v) {
        final raw = v;
        final neutralized = raw.startsWith('=') || raw.startsWith('+') || raw.startsWith('-') || raw.startsWith('@') || raw.startsWith('\t') || raw.startsWith('\r') ? "'$raw" : raw;
        final escaped = neutralized.replaceAll('"', '""');
        return (escaped.contains(',') || escaped.contains('"') || escaped.contains('\n') || escaped.contains('\r')) ? '"$escaped"' : escaped;
      }
      buf.writeln('${esc(h.nameEn)},${esc(h.type.name)},${esc(h.category.name)},${h.goalDays},${h.streakDays},${h.checkIns.length}');
    }
    return buf.toString();
  }

  List<Widget> _reportBlock(AppStateViewModel vm, bool isAr, int avgCommitment, int dailyLogCount) {
    final active = vm.activeHabits;
    Habit? best;
    Habit? weakest;
    for (final h in active) {
      if (best == null || h.streakDays >= best.streakDays) best = h;
      if (weakest == null || h.streakDays <= weakest.streakDays) weakest = h;
    }
    final level = avgCommitment >= 75
        ? (isAr ? 'ممتاز' : 'Excellent')
        : avgCommitment >= 50
            ? (isAr ? 'جيد' : 'Good')
            : avgCommitment >= 25
                ? (isAr ? 'متوسط' : 'Fair')
                : (isAr ? 'يحتاج دفعة' : 'Needs a boost');
    final tips = <String>[
      if (avgCommitment < 50)
        isAr ? 'ابدأ بعادة واحدة صغيرة وثبّت وقت تذكير ثابت لها.' : 'Start with one small habit and lock a fixed reminder time.',
      if (avgCommitment >= 50)
        isAr ? 'أداءك مستقر — جرّب إضافة عادة جديدة كل أسبوعين.' : 'Your consistency is stable — add a new habit every two weeks.',
      if (weakest != null && active.length > 1)
        isAr
            ? 'أضعف عادة عندك: «${weakest.name(Language.ar)}» — قلّل الهدف مؤقتًا لتبني الزخم.'
            : 'Your weakest habit is "${weakest.name(Language.en)}" — lower its goal temporarily to rebuild momentum.',
      if (dailyLogCount == 0)
        isAr ? 'لا توجد سجلات في هذه الفترة — سجّل أول عادة اليوم.' : 'No logs in this period — log your first habit today.',
      isAr ? 'خصّص جلستي تركيز قصيرتين يوميًا لتثبيت الروتين.' : 'Schedule two short focus sessions daily to anchor your routine.',
    ];

    return [
      const SizedBox(height: 12),
      Container(
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(
          color: const Color(0xFF3B82F6).withValues(alpha: 0.06),
          borderRadius: BorderRadius.circular(14),
          border: Border.all(color: const Color(0xFF3B82F6).withValues(alpha: 0.25)),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                const Icon(Icons.auto_awesome, size: 16, color: Color(0xFF3B82F6)),
                const SizedBox(width: 6),
                Expanded(
                  child: Text(
                    isAr ? 'تقرير تقدمك · آخر $_rangeDays يوم' : 'Your progress report · last $_rangeDays days',
                    style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 14, color: Color(0xFF1D4ED8)),
                  ),
                ),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                  decoration: BoxDecoration(color: const Color(0xFF3B82F6), borderRadius: BorderRadius.circular(8)),
                  child: Text(level, style: const TextStyle(fontSize: 10, fontWeight: FontWeight.bold, color: Colors.white)),
                ),
              ],
            ),
            const SizedBox(height: 8),
            Text(
              isAr
                  ? 'خلال آخر $_rangeDays يوم سجّلت $dailyLogCount سجل عبر ${active.length} عادة نشطة، بمتوسط التزام $avgCommitment%.'
                  : 'Over the last $_rangeDays days you logged $dailyLogCount entries across ${active.length} active habits, with $avgCommitment% average consistency.',
              style: const TextStyle(fontSize: 12, height: 1.5),
            ),
            if (best != null) ...[
              const SizedBox(height: 8),
              Row(
                children: [
                  const Icon(Icons.emoji_events, size: 14, color: Color(0xFFF59E0B)),
                  const SizedBox(width: 6),
                  Expanded(
                    child: Text(
                      isAr ? 'أقوى عادة: «${best.name(Language.ar)}» · ${best.streakDays} يوم' : 'Strongest: "${best.name(Language.en)}" · ${best.streakDays} days',
                      style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
                    ),
                  ),
                ],
              ),
            ],
            const SizedBox(height: 8),
            Text(isAr ? 'توصيات' : 'Recommendations', style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold)),
            const SizedBox(height: 4),
            const SizedBox(height: 10),
            Text(isAr ? 'اتجاه العادات' : 'Habit trends', style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold)),
            const SizedBox(height: 6),
            ...active.map((h) {
              final cutoff = DateTime.now().subtract(Duration(days: _rangeDays));
              var count = 0;
              for (final ci in h.checkIns) {
                if (ci.outcome == CheckInOutcome.relapsed) continue;
                if (ci.dateKey == null) {
                  count++;
                  continue;
                }
                try {
                  final d = DateTime.parse(ci.dateKey!);
                  if (!d.isBefore(cutoff)) count++;
                } catch (_) {
                  count++;
                }
              }
              final pct = _rangeDays == 0 ? 0 : ((count / _rangeDays) * 100).clamp(0, 100).round();
              return Padding(
                padding: const EdgeInsets.only(bottom: 6),
                child: Row(
                  children: [
                    Flexible(
                      flex: 2,
                      child: Text(
                        h.name(isAr ? Language.ar : Language.en),
                        overflow: TextOverflow.ellipsis,
                        maxLines: 1,
                        style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      flex: 3,
                      child: ClipRRect(
                        borderRadius: BorderRadius.circular(3),
                        child: LinearProgressIndicator(
                          value: pct / 100,
                          minHeight: 6,
                          backgroundColor: const Color(0xFFE2E8F0).withValues(alpha: 0.5),
                          valueColor: AlwaysStoppedAnimation(pct >= 60 ? const Color(0xFF14B8A6) : const Color(0xFFF59E0B)),
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    SizedBox(
                      width: 34,
                      child: Text('$pct%', textAlign: TextAlign.end, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.bold)),
                    ),
                  ],
                ),
              );
            }),
            const SizedBox(height: 6),
            ...tips.map((t) => Padding(
                  padding: const EdgeInsets.only(bottom: 4),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Padding(padding: EdgeInsets.only(top: 5), child: Icon(Icons.circle, size: 5, color: Color(0xFF3B82F6))),
                      const SizedBox(width: 6),
                      Expanded(child: Text(t, style: const TextStyle(fontSize: 12, height: 1.4))),
                    ],
                  ),
                )),
          ],
        ),
      ),
    ];
  }

  Widget _stat(String value, String label) => Column(
        children: [
          Text(value, style: const TextStyle(fontSize: 22, fontWeight: FontWeight.bold, color: Color(0xFF14B8A6))),
          Text(label, style: TextStyle(fontSize: 11, color: AppTokens.textSecondary(context))),
        ],
      );
}