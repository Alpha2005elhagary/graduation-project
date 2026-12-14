import 'package:flutter/material.dart';

import '../../../../core/localization/app_strings.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/widgets/app_widgets.dart';

class PrivacyHelpScreen extends StatelessWidget {
  const PrivacyHelpScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final AppStrings s = AppStrings.of(context);
    final Ma3akPalette c = context.colors;
    final List<({String q, String a})> faq = <({String q, String a})>[
      (
        q: s.pick(ar: 'كيف يعمل المدرب الذكي؟', en: 'How does the AI coach work?'),
        a: s.pick(
          ar: 'يحلل معاك أوقات التزامك بالعادات والمهام ليقترح عليك أفضل جدول يومي يناسب طاقتك.',
          en: 'MA3AK looks at when you keep your habits and tasks, then suggests a daily plan that fits your energy.',
        ),
      ),
      (
        q: s.pick(ar: 'هل بياناتي محفوظة بأمان؟', en: 'Is my data safe?'),
        a: s.pick(
          ar: 'نعم، جميع عاداتك وملاحظاتك مشفرة ومرتبطة بحسابك فقط ولا تتم مشاركتها مع أي طرف ثالث.',
          en: 'Yes. Your habits and notes are tied to your account only and are never shared with a third party.',
        ),
      ),
    ];

    return Scaffold(
      body: SafeArea(
        child: Column(
          children: <Widget>[
            Ma3akPageHeader(title: s.t('help_privacy')),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.fromLTRB(20, 10, 20, 28),
                children: <Widget>[
                  Text(s.t('faq'), style: Theme.of(context).textTheme.titleMedium),
                  const SizedBox(height: 10),
                  for (final ({String q, String a}) item in faq) ...<Widget>[
                    Ma3akCard(
                      padding: EdgeInsets.zero,
                      child: Theme(
                        data: Theme.of(context).copyWith(dividerColor: Colors.transparent),
                        child: ExpansionTile(
                          title: Text(item.q, style: Theme.of(context).textTheme.titleMedium),
                          iconColor: c.primary,
                          childrenPadding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
                          children: <Widget>[
                            Align(
                              alignment: AlignmentDirectional.centerStart,
                              child: Text(
                                item.a,
                                style: Theme.of(context).textTheme.bodyMedium?.copyWith(color: c.onSurfaceVariant),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                    const SizedBox(height: 10),
                  ],
                  const SizedBox(height: 12),
                  Ma3akCard(
                    child: Column(
                      children: <Widget>[
                        const Ma3akIconBadge(Icons.support_agent_rounded, size: 48),
                        const SizedBox(height: 10),
                        Text(
                          s.pick(ar: 'تحتاج مساعدة إضافية؟', en: 'Need more help?'),
                          style: Theme.of(context).textTheme.titleMedium,
                        ),
                        const SizedBox(height: 4),
                        Text(
                          s.pick(ar: 'تواصل مع فريق دعم معاك مباشرة', en: 'Contact the MA3AK support team'),
                          style: Theme.of(context).textTheme.bodySmall,
                        ),
                        const SizedBox(height: 12),
                        OutlinedButton(
                          onPressed: () => ScaffoldMessenger.of(context).showSnackBar(
                            SnackBar(content: Text(s.pick(ar: 'support@ma3ak.app', en: 'support@ma3ak.app'))),
                          ),
                          child: const Text('support@ma3ak.app'),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
