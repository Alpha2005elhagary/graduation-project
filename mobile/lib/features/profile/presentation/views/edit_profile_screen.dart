import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../../../core/localization/app_strings.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/widgets/app_widgets.dart';
import '../../../app_state/presentation/viewmodels/app_state_view_model.dart';

class EditProfileScreen extends StatefulWidget {
  const EditProfileScreen({super.key});

  @override
  State<EditProfileScreen> createState() => _EditProfileScreenState();
}

class _EditProfileScreenState extends State<EditProfileScreen> {
  late final TextEditingController _first;
  late final TextEditingController _last;
  late final TextEditingController _why;

  @override
  void initState() {
    super.initState();
    final AppStateViewModel stateVm = context.read<AppStateViewModel>();
    _first = TextEditingController(text: stateVm.state.userFirstName);
    _last = TextEditingController(text: stateVm.state.userLastName);
    _why = TextEditingController(text: stateVm.state.userProfileText);
  }

  @override
  void dispose() {
    _first.dispose();
    _last.dispose();
    _why.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final AppStrings s = AppStrings.of(context);
    final Ma3akPalette c = context.colors;
    final AppStateViewModel stateVm = context.watch<AppStateViewModel>();
    return Scaffold(
      body: SafeArea(
        child: Column(
          children: <Widget>[
            Ma3akPageHeader(title: s.t('edit_profile')),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.fromLTRB(20, 10, 20, 28),
                children: <Widget>[
                  Ma3akCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: <Widget>[
                        Align(
                          child: Column(
                            children: <Widget>[
                              Container(
                                width: 84,
                                height: 84,
                                decoration: BoxDecoration(shape: BoxShape.circle, color: c.secondaryContainer),
                                child: Icon(Icons.person_outline_rounded, size: 40, color: c.primary),
                              ),
                              TextButton(
                                onPressed: () => ScaffoldMessenger.of(context).showSnackBar(
                                  SnackBar(content: Text(s.t('change_photo'))),
                                ),
                                child: Text(s.t('change_photo')),
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(height: 6),
                        Text(s.t('first_name'), style: Theme.of(context).textTheme.labelLarge),
                        const SizedBox(height: 6),
                        TextField(controller: _first),
                        const SizedBox(height: 14),
                        Text(s.t('last_name'), style: Theme.of(context).textTheme.labelLarge),
                        const SizedBox(height: 6),
                        TextField(controller: _last),
                        const SizedBox(height: 14),
                        Text(s.t('email'), style: Theme.of(context).textTheme.labelLarge),
                        const SizedBox(height: 6),
                        TextField(
                          controller: TextEditingController(text: stateVm.state.userEmail),
                          enabled: false,
                          textDirection: TextDirection.ltr,
                        ),
                        const SizedBox(height: 14),
                        Text(s.t('why_started'), style: Theme.of(context).textTheme.labelLarge),
                        const SizedBox(height: 6),
                        TextField(controller: _why, maxLines: 2),
                      ],
                    ),
                  ),
                  const SizedBox(height: 18),
                  FilledButton.icon(
                    onPressed: () {
                      stateVm.updateProfile(
                        firstName: _first.text.trim(),
                        lastName: _last.text.trim(),
                        profileText: _why.text.trim(),
                      );
                      Navigator.of(context).maybePop();
                    },
                    icon: const Icon(Icons.check_rounded),
                    label: Text(s.t('save_changes')),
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
