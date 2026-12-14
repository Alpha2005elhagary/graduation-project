import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../../../core/localization/app_strings.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/theme_view_model.dart';
import '../../../../core/widgets/app_widgets.dart';
import '../../../app_state/domain/entities/app_state.dart';
import '../../../app_state/presentation/viewmodels/app_state_view_model.dart';

class NotificationsScreen extends StatelessWidget {
  const NotificationsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final AppStrings s = AppStrings.of(context);
    final Ma3akPalette c = context.colors;
    final bool arabic = context.watch<ThemeViewModel>().isArabic;
    final AppStateViewModel stateVm = context.watch<AppStateViewModel>();
    final List<SmartNotification> items = stateVm.state.notifications;

    return Scaffold(
      body: SafeArea(
        child: Column(
          children: <Widget>[
            Ma3akPageHeader(
              title: s.t('notifications_title'),
              trailing: TextButton(
                onPressed: stateVm.markAllNotificationsRead,
                child: Text(s.t('read_all'), style: Theme.of(context).textTheme.labelMedium?.copyWith(color: c.primary)),
              ),
            ),
            Expanded(
              child: items.isEmpty
                  ? Center(
                      child: Padding(
                        padding: const EdgeInsets.all(28),
                        child: Text(
                          s.t('no_notifications'),
                          textAlign: TextAlign.center,
                          style: Theme.of(context).textTheme.bodyMedium?.copyWith(color: c.onSurfaceVariant),
                        ),
                      ),
                    )
                  : ListView.separated(
                      padding: const EdgeInsets.fromLTRB(20, 10, 20, 28),
                      itemCount: items.length,
                      separatorBuilder: (_, __) => const SizedBox(height: 10),
                      itemBuilder: (BuildContext context, int index) {
                        final SmartNotification n = items[index];
                        return Ma3akCard(
                          child: Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: <Widget>[
                              Ma3akIconBadge(
                                n.habitType == 'quit' ? Icons.shield_outlined : Icons.auto_awesome_outlined,
                                size: 38,
                              ),
                              const SizedBox(width: 12),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: <Widget>[
                                    Row(
                                      children: <Widget>[
                                        Expanded(
                                          child: Text(n.title(arabic ? 'ar' : 'en'), style: Theme.of(context).textTheme.titleMedium),
                                        ),
                                        if (!n.read)
                                          Container(
                                            width: 8,
                                            height: 8,
                                            decoration: BoxDecoration(shape: BoxShape.circle, color: c.primary),
                                          ),
                                      ],
                                    ),
                                    const SizedBox(height: 4),
                                    Text(n.body(arabic ? 'ar' : 'en'), style: Theme.of(context).textTheme.bodySmall),
                                  ],
                                ),
                              ),
                            ],
                          ),
                        );
                      },
                    ),
            ),
          ],
        ),
      ),
    );
  }
}
