import 'package:fl_chart/fl_chart.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';
import 'package:provider/provider.dart';
import '../../../core/theme/app_tokens.dart';

import '../../../core/routing/app_router.dart';

import '../../../core/utils/reflection_sentiment.dart';
import '../../../domain/entities/entities.dart';
import '../../../presentation/viewmodels/app_state_view_model.dart';
import '../../../presentation/widgets/sidebar_layout.dart';

class ReflectionsScreen extends StatefulWidget {
  const ReflectionsScreen({super.key});

  @override
  State<ReflectionsScreen> createState() => _ReflectionsScreenState();
}

class _ReflectionsScreenState extends State<ReflectionsScreen> {
  final _content = TextEditingController();
  int _mood = 7;
  bool _savedNotice = false;
  bool _isAnalyzing = false;

  @override
  void initState() {
    super.initState();
    final vm = context.read<AppStateViewModel>();
    final todayKey = toReflectionDateKey(DateTime.now());
    final matches = vm.reflections.where((r) => r.dateKey == todayKey).toList();
    final tonight = matches.isEmpty ? null : matches.first;
    if (tonight != null) {
      _content.text = tonight.content;
      _mood = tonight.bedtimeMood;
    }
  }

  @override
  void dispose() {
    _content.dispose();
    super.dispose();
  }

  List<Map<String, dynamic>> _reflectionMaps(AppStateViewModel vm) {
    return vm.reflections.map((r) => {
      'id': r.id,
      'dateKey': r.dateKey,
      'timestamp': r.timestamp,
      'content': r.content,
      'bedtimeMood': r.bedtimeMood,
      'sentimentScore': r.sentimentScore,
    }).toList();
  }

  String _formatEntryDate(String dateKey, bool isAr) {
    final todayKey = toReflectionDateKey(DateTime.now());
    if (dateKey == todayKey) return isAr ? 'الليلة' : 'Tonight';
    final parts = dateKey.split('-');
    if (parts.length != 3) return dateKey;
    final y = int.tryParse(parts[0]);
    final m = int.tryParse(parts[1]);
    final d = int.tryParse(parts[2]);
    if (y == null || m == null || d == null) return dateKey;
    final dt = DateTime(y, m, d);
    return DateFormat(isAr ? 'd MMM' : 'MMM d', isAr ? 'ar' : 'en').format(dt);
  }

  @override
  Widget build(BuildContext context) {
    final vm = context.watch<AppStateViewModel>();
    final isAr = vm.lang == Language.ar;
    final isDark = vm.theme == AppThemeMode.dark;
    final isWide = MediaQuery.sizeOf(context).width >= 1024;
    final border = isDark ? const Color(0xFF2A374C) : const Color(0xFFE2E8F0);
    final surface = isDark ? const Color(0xFF182235) : Colors.white;
    final nested = isDark ? const Color(0xFF111A2B) : const Color(0xFFF8FAFC);
    final textPrimary = isDark ? const Color(0xFFEDF2F7) : const Color(0xFF0F172A);
    final textSecondary = isDark ? const Color(0xFFA3B3C6) : const Color(0xFF64748B);
    final textMuted = isDark ? const Color(0xFF94A3B8) : const Color(0xFF64748B);

    final maps = _reflectionMaps(vm);
    final analysis = buildLocalWeeklySentiment(maps, isAr);

    final todayKey = toReflectionDateKey(DateTime.now());
    final tMatches = vm.reflections.where((r) => r.dateKey == todayKey).toList();
    final tonightEntry = tMatches.isEmpty ? null : tMatches.first;

    return SidebarLayout(
      child: SingleChildScrollView(
        padding: const EdgeInsets.all(16),
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 1100),
            child: Container(
              decoration: BoxDecoration(
                color: surface,
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: border.withValues(alpha: 0.8)),
                boxShadow: [BoxShadow(color: Colors.black.withValues(alpha: isDark ? 0.28 : 0.04), blurRadius: isDark ? 32 : 20, offset: const Offset(0, 8))],
              ),
              padding: const EdgeInsets.all(24),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  // Header
                  _buildHeader(isAr, isDark, textPrimary, textMuted, border, nested),
                  const SizedBox(height: 24),
                  // Grid
                  if (isWide)
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Expanded(flex: 5, child: _buildLeft(isAr, isDark, vm, textPrimary, textSecondary, textMuted, border, nested, tonightEntry, analysis)),
                        const SizedBox(width: 24),
                        Expanded(flex: 7, child: _buildRight(isAr, isDark, vm, textPrimary, textSecondary, textMuted, border, nested, analysis)),
                      ],
                    )
                  else
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        _buildLeft(isAr, isDark, vm, textPrimary, textSecondary, textMuted, border, nested, tonightEntry, analysis),
                        const SizedBox(height: 24),
                        _buildRight(isAr, isDark, vm, textPrimary, textSecondary, textMuted, border, nested, analysis),
                      ],
                    ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildHeader(bool isAr, bool isDark, Color textPrimary, Color textMuted, Color border, Color nested) {
    return Wrap(
      spacing: 8,
      runSpacing: 8,
      crossAxisAlignment: WrapCrossAlignment.center,
      children: [
        Icon(Icons.nightlight_round, size: 20, color: isDark ? const Color(0xFF60A5FA) : const Color(0xFF3B82F6)),
        Text(
          isAr ? 'التأمل اليومي قبل النوم' : 'Daily Reflection',
          style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold, color: textPrimary),
        ),
        OutlinedButton.icon(
          onPressed: _isAnalyzing || context.read<AppStateViewModel>().reflections.isEmpty
              ? null
              : () async {
                  setState(() => _isAnalyzing = true);
                  await Future.delayed(const Duration(milliseconds: 450));
                  if (mounted) setState(() => _isAnalyzing = false);
                },
          style: OutlinedButton.styleFrom(
            minimumSize: const Size(0, 40),
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
            side: BorderSide(color: isDark ? const Color(0xFF1E3A8A) : const Color(0xFFBFDBFE)),
            backgroundColor: isDark ? const Color(0xFF1E3A8A).withValues(alpha: 0.3) : const Color(0xFFEFF6FF),
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
          ),
          icon: Icon(Icons.refresh, size: 14, color: isDark ? const Color(0xFF93C5FD) : const Color(0xFF3B82F6)),
          label: Text(
            _isAnalyzing ? (isAr ? 'جارٍ التحليل...' : 'Analyzing...') : (isAr ? 'تحليل بالمدرب الذكي' : 'Analyze with AI Coach'),
            style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: isDark ? const Color(0xFF93C5FD) : const Color(0xFF3B82F6)),
          ),
        ),
      ],
    );
  }

  Widget _buildLeft(bool isAr, bool isDark, AppStateViewModel vm, Color textPrimary, Color textSecondary, Color textMuted, Color border, Color nested, DailyReflection? tonightEntry, WeeklySentimentAnalysis analysis) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(isAr ? 'خواطر ما قبل النوم' : 'Before-bed thoughts', style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: isDark ? const Color(0xFFE2E8F0) : const Color(0xFF334155))),
        const SizedBox(height: 8),
        TextField(
          controller: _content,
          minLines: 4,
          maxLines: 6,
          decoration: InputDecoration(
            hintText: isAr ? 'اكتب بحرية هنا...' : 'Write freely here...',
            border: OutlineInputBorder(borderRadius: BorderRadius.circular(16), borderSide: BorderSide(color: border)),
            enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(16), borderSide: BorderSide(color: border)),
            focusedBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(16), borderSide: const BorderSide(color: Color(0xFF3B82F6), width: 2)),
            filled: true,
            fillColor: nested,
            contentPadding: const EdgeInsets.all(14),
          ),
          style: TextStyle(fontSize: 14, color: textPrimary, height: 1.6),
        ),
        const SizedBox(height: 16),
        // mood slider
        Row(
          children: [
            Text(isAr ? 'هدوء ما قبل النوم' : 'Bedtime calm', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: isDark ? const Color(0xFFE2E8F0) : const Color(0xFF334155))),
            const Spacer(),
            Text('$_mood / 10', style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: Color(0xFF3B82F6))),
          ],
        ),
        Slider(
          value: _mood.toDouble(),
          min: 1,
          max: 10,
          divisions: 9,
          activeColor: const Color(0xFF3B82F6),
          onChanged: (v) => setState(() => _mood = v.round()),
        ),
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Text(isAr ? 'مجهد' : 'Stressed', style: TextStyle(fontSize: 11, color: textMuted)),
            Text(isAr ? 'هادئ ومطمئن' : 'Calm & secure', style: TextStyle(fontSize: 11, color: textMuted)),
          ],
        ),
        const SizedBox(height: 12),
        Row(
          children: [
            if (_savedNotice)
              Expanded(
                child: Row(
                  children: [
                    const Icon(Icons.check, size: 16, color: Color(0xFF14B8A6)),
                    const SizedBox(width: 6),
                    Expanded(child: Text(isAr ? 'تم الحفظ' : 'Saved', style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: Color(0xFF14B8A6)))),
                  ],
                ),
              )
            else
              const Spacer(),
            ElevatedButton(
              style: ElevatedButton.styleFrom(
                backgroundColor: const Color(0xFF14B8A6),
                minimumSize: const Size(0, 42),
                padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 10),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
              ),
              onPressed: _content.text.trim().isEmpty || _isAnalyzing
                  ? null
                  : () {
                      vm.saveReflection(_content.text.trim(), _mood);
                      setState(() => _savedNotice = true);
                      Future.delayed(const Duration(milliseconds: 3200), () {
                        if (mounted) setState(() => _savedNotice = false);
                      });
                    },
              child: Text(
                tonightEntry != null ? (isAr ? 'تحديث' : 'Update') : (isAr ? 'حفظ' : 'Save'),
                style: const TextStyle(color: Colors.white, fontSize: 13, fontWeight: FontWeight.w600),
              ),
            ),
          ],
        ),
        const SizedBox(height: 16),
        Divider(color: border.withValues(alpha: 0.6)),
        const SizedBox(height: 12),
        Text(isAr ? 'أحدث التأملات' : 'Recent reflections', style: TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: textMuted)),
        const SizedBox(height: 8),
        if (vm.reflections.isEmpty)
          Text(isAr ? 'لم تدون أي تأملات قبل النوم بعد.' : 'No bedtime reflections yet.', style: TextStyle(fontSize: 12, color: textMuted))
        else
          ...vm.reflections.take(3).map((r) => Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              Text(_formatEntryDate(r.dateKey, isAr), style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: textPrimary)),
                              const SizedBox(width: 6),
                              Text('·', style: TextStyle(fontSize: 11, color: textMuted)),
                              const SizedBox(width: 6),
                              Text('${r.bedtimeMood}/10', style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: Color(0xFF3B82F6))),
                            ],
                          ),
                          const SizedBox(height: 2),
                          Text(r.content, style: TextStyle(fontSize: 12, color: isDark ? const Color(0xFFCBD5E1) : const Color(0xFF475569)), maxLines: 2, overflow: TextOverflow.ellipsis),
                        ],
                      ),
                    ),
                    IconButton(
                      icon: Icon(Icons.delete_outline, size: 16, color: textMuted),
                      onPressed: () => vm.deleteReflection(r.id),
                      constraints: const BoxConstraints(minWidth: 34, minHeight: 34),
                      padding: EdgeInsets.zero,
                    ),
                  ],
                ),
              )),
      ],
    );
  }

  Widget _buildRight(bool isAr, bool isDark, AppStateViewModel vm, Color textPrimary, Color textSecondary, Color textMuted, Color border, Color nested, WeeklySentimentAnalysis analysis) {
    final trendIcon = analysis.trendDirection == 'upward' ? Icons.trending_up : Icons.show_chart;
    final trendColor = analysis.trendDirection == 'upward' ? const Color(0xFF14B8A6) : const Color(0xFF3B82F6);
    return Container(
      decoration: BoxDecoration(
        color: nested,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: border.withValues(alpha: 0.7)),
      ),
      padding: const EdgeInsets.all(20),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Icon(trendIcon, size: 16, color: trendColor),
              const SizedBox(width: 6),
              Expanded(child: Text(isAr ? 'اتجاه المشاعر (7 أيام)' : 'Sentiment trend (7 days)', style: TextStyle(fontSize: 14, fontWeight: FontWeight.bold, color: textPrimary))),
              const SizedBox(width: 8),
              Text(analysis.trendDirection == 'upward' ? (isAr ? 'تصاعدي' : 'Upward') : analysis.trendDirection == 'recovering' ? (isAr ? 'تعافٍ' : 'Recovering') : (isAr ? 'مستقر' : 'Steady'), style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: trendColor)),
              const SizedBox(width: 6),
              Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const Icon(Icons.auto_awesome, size: 12, color: Color(0xFF3B82F6)),
                  const SizedBox(width: 2),
                  Text(analysis.aiGenerated ? (isAr ? 'مزامنة' : 'Synced') : (isAr ? 'محلي' : 'Local'), style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: Color(0xFF3B82F6))),
                ],
              ),
            ],
          ),
          const SizedBox(height: 12),
          SizedBox(
            height: 185,
            child: _SentimentChart(analysis: analysis, isDark: isDark),
          ),
          const SizedBox(height: 12),
          Divider(color: border.withValues(alpha: 0.6)),
          const SizedBox(height: 8),
          Text(analysis.headline, style: TextStyle(fontSize: 15, fontWeight: FontWeight.bold, color: textPrimary)),
          const SizedBox(height: 6),
          Text(analysis.summaryParagraph, style: TextStyle(fontSize: 12, color: isDark ? const Color(0xFFCBD5E1) : const Color(0xFF475569), height: 1.6)),
          const SizedBox(height: 10),
          Wrap(
            spacing: 6,
            runSpacing: 4,
            children: [
              Text(isAr ? 'المواضيع:' : 'Themes:', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: textMuted)),
              ...analysis.themes.map((th) => Text(th, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w500, color: Color(0xFF0F766E)))),
            ],
          ),
          const SizedBox(height: 12),
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: isDark ? const Color(0xFF182235) : Colors.white,
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: isDark ? const Color(0xFF1E3A8A) : const Color(0xFFBFDBFE)),
            ),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Icon(Icons.smart_toy_outlined, size: 16, color: Color(0xFF3B82F6)),
                const SizedBox(width: 8),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(isAr ? 'ملاحظة المدرب' : 'Coach note', style: const TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: Color(0xFF3B82F6))),
                      const SizedBox(height: 2),
                      Text(analysis.coachNote, style: TextStyle(fontSize: 12, color: isDark ? const Color(0xFFCBD5E1) : const Color(0xFF475569), height: 1.5)),
                    ],
                  ),
                ),
                TextButton(
                  onPressed: () => context.go(AppRouter.coach),
                  style: TextButton.styleFrom(minimumSize: const Size(0, 34), padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4)),
                  child: Text(isAr ? 'تحدث' : 'Talk', style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: Color(0xFF3B82F6))),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _SentimentChart extends StatelessWidget {
  final WeeklySentimentAnalysis analysis;
  final bool isDark;
  const _SentimentChart({required this.analysis, required this.isDark});

  @override
  Widget build(BuildContext context) {
    final spots = analysis.dailyScores.asMap().entries.map((e) {
      return FlSpot(e.key.toDouble(), e.value.sentimentScore.toDouble());
    }).toList();

    return LineChart(
      LineChartData(
        minY: 0,
        maxY: 100,
        gridData: FlGridData(
          show: true,
          drawVerticalLine: false,
          horizontalInterval: 25,
          getDrawingHorizontalLine: (_) => FlLine(color: const Color(0xFF94A3B8).withValues(alpha: 0.22), dashArray: [4, 4]),
        ),
        titlesData: FlTitlesData(
          bottomTitles: AxisTitles(
            sideTitles: SideTitles(
              showTitles: true,
              reservedSize: 22,
              getTitlesWidget: (v, _) {
                final idx = v.toInt();
                if (idx < 0 || idx >= analysis.dailyScores.length) return const SizedBox.shrink();
                return Text(analysis.dailyScores[idx].dayLabel, style: TextStyle(fontSize: 10, color: AppTokens.muted(context)));
              },
            ),
          ),
          leftTitles: AxisTitles(
            sideTitles: SideTitles(
              showTitles: true,
              reservedSize: 28,
              interval: 25,
              getTitlesWidget: (v, _) => Text(v.toInt().toString(), style: TextStyle(fontSize: 10, color: AppTokens.muted(context))),
            ),
          ),
          topTitles: const AxisTitles(sideTitles: SideTitles(showTitles: false)),
          rightTitles: const AxisTitles(sideTitles: SideTitles(showTitles: false)),
        ),
        borderData: FlBorderData(show: false),
        lineBarsData: [
          LineChartBarData(
            spots: spots,
            isCurved: true,
            color: const Color(0xFF3B82F6),
            barWidth: 2.5,
            dotData: FlDotData(
              show: true,
              getDotPainter: (spot, percent, barData, index) => FlDotCirclePainter(
                radius: 4,
                color: const Color(0xFF14B8A6),
                strokeWidth: 2,
                strokeColor: Colors.white,
              ),
            ),
            belowBarData: BarAreaData(
              show: true,
              gradient: LinearGradient(
                begin: Alignment.topCenter,
                end: Alignment.bottomCenter,
                colors: [const Color(0xFF3B82F6).withValues(alpha: 0.28), const Color(0xFF14B8A6).withValues(alpha: 0.02)],
              ),
            ),
          ),
        ],
      ),
    );
  }
}