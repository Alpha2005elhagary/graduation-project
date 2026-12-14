import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../../../core/localization/app_strings.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/widgets/app_widgets.dart';
import '../../../app_state/presentation/viewmodels/app_state_view_model.dart';

class HabitSuggestionsScreen extends StatelessWidget {
  const HabitSuggestionsScreen({super.key});

  static const List<_SuggestionData> _items = <_SuggestionData>[
    _SuggestionData(
      icon: Icons.wb_sunny_outlined,
      titleAr: 'تخطيط أول 3 أولويات',
      titleEn: 'Plan your top 3 priorities',
      metaAr: '5 دقائق صباحاً · إنتاجية',
      metaEn: '5 minutes in the morning · productivity',
      category: 'productivity',
      period: 'morning',
    ),
    _SuggestionData(
      icon: Icons.menu_book_outlined,
      titleAr: 'قراءة 10 صفحات يومياً',
      titleEn: 'Read 10 pages a day',
      metaAr: 'مساءً · تعلّم',
      metaEn: 'Evening · learning',
      category: 'productivity',
      period: 'evening',
    ),
    _SuggestionData(
      icon: Icons.phonelink_off_rounded,
      titleAr: 'ساعة بدون شاشات قبل النوم',
      titleEn: 'One screen-free hour before bed',
      metaAr: '10:00 مساءً · نوم أعمق',
      metaEn: '10:00 PM · deeper sleep',
      category: 'mind',
      period: 'evening',
    ),
  ];

  @override
  Widget build(BuildContext context) {
    final AppStrings s = AppStrings.of(context);
    final Ma3akPalette c = context.colors;
    final AppStateViewModel stateVm = context.read<AppStateViewModel>();

    return Scaffold(
      body: SafeArea(
        child: Column(
          children: <Widget>[
            Ma3akPageHeader(title: s.t('habit_suggestions')),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.fromLTRB(20, 10, 20, 28),
                children: <Widget>[
                  Text(s.t('suggested_for_you'), style: Theme.of(context).textTheme.titleMedium),
                  const SizedBox(height: 12),
                  for (final _SuggestionData item in _items) ...<Widget>[
                    Ma3akCard(
                      child: Row(
                        children: <Widget>[
                          Ma3akIconBadge(item.icon),
                          const SizedBox(width: 12),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: <Widget>[
                                Text(s.isArabic ? item.titleAr : item.titleEn, style: Theme.of(context).textTheme.titleMedium),
                                const SizedBox(height: 2),
                                Text(s.isArabic ? item.metaAr : item.metaEn, style: Theme.of(context).textTheme.bodySmall),
                              ],
                            ),
                          ),
                          OutlinedButton(
                            onPressed: () {
                              final bool ok = stateVm.addHabit(
                                nameAr: item.titleAr,
                                nameEn: item.titleEn,
                                category: item.category,
                                peakPeriod: item.period,
                              );
                              ScaffoldMessenger.of(context).showSnackBar(
                                SnackBar(content: Text(ok ? s.t('done') : s.t('error_habit_exists'))),
                              );
                            },
                            style: OutlinedButton.styleFrom(
                              backgroundColor: c.secondaryContainer,
                              foregroundColor: c.onSecondaryContainer,
                              side: BorderSide.none,
                              minimumSize: const Size(0, 38),
                            ),
                            child: Text(s.t('add')),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 10),
                  ],
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _SuggestionData {
  const _SuggestionData({
    required this.icon,
    required this.titleAr,
    required this.titleEn,
    required this.metaAr,
    required this.metaEn,
    required this.category,
    required this.period,
  });

  final IconData icon;
  final String titleAr;
  final String titleEn;
  final String metaAr;
  final String metaEn;
  final String category;
  final String period;
}
