import 'package:fl_chart/fl_chart.dart';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../../domain/entities/entities.dart';
import '../../../presentation/viewmodels/app_state_view_model.dart';

class ProgressChartWidget extends StatefulWidget {
  const ProgressChartWidget({super.key});

  @override
  State<ProgressChartWidget> createState() => _ProgressChartWidgetState();
}

class _ProgressChartWidgetState extends State<ProgressChartWidget> {
  int rangeDays = 7;

  List<double> _series(Habit h) {
    final total = rangeDays;
    final series = List<double>.filled(total, 0);
    final capped = total < h.streakDays ? total : h.streakDays;
    for (var i = 0; i < capped; i++) {
      series[total - 1 - i] = (h.streakDays - i).toDouble();
    }
    return series;
  }

  @override
  Widget build(BuildContext context) {
    final vm = context.watch<AppStateViewModel>();
    final isAr = vm.lang == Language.ar;
    final habits = vm.activeHabits;
    final colors = [Colors.teal, Colors.blue, Colors.amber, Colors.purple, Colors.pink, Colors.green];

    final data = List.generate(rangeDays, (idx) {
      final vals = <double>[];
      for (final h in habits) {
        final s = _series(h);
        vals.add(s[idx]);
      }
      return vals;
    });

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                const Icon(Icons.trending_up, color: Colors.teal),
                const SizedBox(width: 8),
                Text(isAr ? 'الاتجاهات' : 'Trends', style: const TextStyle(fontSize: 18, fontWeight: FontWeight.bold)),
                const Spacer(),
                ToggleButtons(
                  isSelected: [rangeDays == 7, rangeDays == 30],
                  onPressed: (i) => setState(() => rangeDays = i == 0 ? 7 : 30),
                  children: [Padding(padding: EdgeInsets.symmetric(horizontal: 8), child: Text('7')), Padding(padding: EdgeInsets.symmetric(horizontal: 8), child: Text('30'))],
                ),
              ],
            ),
            const SizedBox(height: 12),
            SizedBox(
              height: 220,
              child: LineChart(
                LineChartData(
                  gridData: const FlGridData(show: true),
                  titlesData: FlTitlesData(
                    bottomTitles: AxisTitles(sideTitles: SideTitles(showTitles: true, reservedSize: 22, getTitlesWidget: (v, _) => Text('${v.toInt() + 1}', style: const TextStyle(fontSize: 10)))),
                    leftTitles: const AxisTitles(sideTitles: SideTitles(showTitles: true, reservedSize: 28)),
                    topTitles: const AxisTitles(sideTitles: SideTitles(showTitles: false)),
                    rightTitles: const AxisTitles(sideTitles: SideTitles(showTitles: false)),
                  ),
                  lineBarsData: List.generate(habits.length, (hi) {
                    final spots = List.generate(rangeDays, (i) => FlSpot(i.toDouble(), data[i][hi]));
                    return LineChartBarData(
                      spots: spots,
                      isCurved: true,
                      color: colors[hi % colors.length],
                      barWidth: 2.5,
                      dotData: FlDotData(show: rangeDays == 7),
                    );
                  }),
                ),
              ),
            ),
            const SizedBox(height: 8),
            Wrap(
              spacing: 12,
              children: habits.asMap().entries.map((e) => Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Container(width: 10, height: 10, color: colors[e.key % colors.length]),
                  const SizedBox(width: 4),
                  Text(isAr ? e.value.nameAr : e.value.nameEn, style: const TextStyle(fontSize: 12)),
                ],
              )).toList(),
            ),
          ],
        ),
      ),
    );
  }
}