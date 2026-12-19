import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:provider/provider.dart';

import '../../../../core/localization/app_strings.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/utils/avatar_image.dart';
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
  String _gender = 'auto';
  bool _picking = false;

  @override
  void initState() {
    super.initState();
    final AppStateViewModel stateVm = context.read<AppStateViewModel>();
    _first = TextEditingController(text: stateVm.state.userFirstName);
    _last = TextEditingController(text: stateVm.state.userLastName);
    _why = TextEditingController(text: stateVm.state.userProfileText);
    _gender = stateVm.state.userGender;
  }

  @override
  void dispose() {
    _first.dispose();
    _last.dispose();
    _why.dispose();
    super.dispose();
  }

  Future<void> _pickPhoto() async {
    if (_picking) return;
    final AppStrings s = AppStrings.of(context);
    setState(() => _picking = true);
    try {
      final XFile? file = await ImagePicker().pickImage(
        source: ImageSource.gallery,
        maxWidth: 1024,
        maxHeight: 1024,
        imageQuality: 90,
      );
      if (file == null || !mounted) return;
      final Uint8List bytes = await file.readAsBytes();
      final String? dataUrl = avatarDataUrlFromBytes(bytes);
      if (!mounted) return;
      if (dataUrl == null) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(s.t('photo_failed'))),
        );
        return;
      }
      context.read<AppStateViewModel>().updateAvatar(dataUrl);
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(s.t('photo_failed'))),
      );
    } finally {
      if (mounted) setState(() => _picking = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final AppStrings s = AppStrings.of(context);
    final Ma3akPalette c = context.colors;
    final AppStateViewModel stateVm = context.watch<AppStateViewModel>();
    final String? avatar = stateVm.state.userAvatar;
    final bool hasPhoto = avatarBytesFromDataUrl(avatar) != null;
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
                              InkWell(
                                onTap: _picking ? null : _pickPhoto,
                                customBorder: const CircleBorder(),
                                child: Stack(
                                  children: <Widget>[
                                    _AvatarPhoto(avatar: avatar),
                                    Positioned(
                                      bottom: 0,
                                      right: 0,
                                      child: Container(
                                        width: 28,
                                        height: 28,
                                        decoration: BoxDecoration(
                                          shape: BoxShape.circle,
                                          color: c.primary,
                                          border: Border.all(color: c.surfaceLowest, width: 2),
                                        ),
                                        child: _picking
                                            ? SizedBox(
                                                width: 14,
                                                height: 14,
                                                child: Padding(
                                                  padding: const EdgeInsets.all(5),
                                                  child: CircularProgressIndicator(
                                                    strokeWidth: 2,
                                                    color: c.onPrimary,
                                                  ),
                                                ),
                                              )
                                            : Icon(Icons.photo_camera_outlined, size: 15, color: c.onPrimary),
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                              const SizedBox(height: 8),
                              Row(
                                mainAxisAlignment: MainAxisAlignment.center,
                                children: <Widget>[
                                  TextButton(
                                    onPressed: _picking ? null : _pickPhoto,
                                    child: Text(s.t('change_photo')),
                                  ),
                                  if (hasPhoto)
                                    TextButton(
                                      onPressed: () => stateVm.updateAvatar(null),
                                      child: Text(s.t('remove_photo'), style: TextStyle(color: c.error)),
                                    ),
                                ],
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
                        Text(s.t('gender'), style: Theme.of(context).textTheme.labelLarge),
                        const SizedBox(height: 6),
                        DropdownButtonFormField<String>(
                          initialValue: _gender,
                          items: <DropdownMenuItem<String>>[
                            DropdownMenuItem<String>(value: 'auto', child: Text(s.t('gender_auto'))),
                            DropdownMenuItem<String>(value: 'male', child: Text(s.t('gender_male'))),
                            DropdownMenuItem<String>(value: 'female', child: Text(s.t('gender_female'))),
                          ],
                          onChanged: (String? v) => setState(() => _gender = v ?? 'auto'),
                        ),
                        const SizedBox(height: 14),
                        Text(s.t('email'), style: Theme.of(context).textTheme.labelLarge),
                        const SizedBox(height: 6),
                        TextFormField(
                          initialValue: stateVm.state.userEmail,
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
                        userGender: _gender,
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

/// The profile photo, or the default person icon when there is none.
class _AvatarPhoto extends StatelessWidget {
  const _AvatarPhoto({required this.avatar});

  final String? avatar;

  @override
  Widget build(BuildContext context) {
    final Ma3akPalette c = context.colors;
    final Uint8List? bytes = avatarBytesFromDataUrl(avatar);
    return Container(
      width: 92,
      height: 92,
      decoration: BoxDecoration(shape: BoxShape.circle, color: c.secondaryContainer),
      clipBehavior: Clip.antiAlias,
      child: bytes == null
          ? Icon(Icons.person_outline_rounded, size: 44, color: c.primary)
          : Image.memory(
              bytes,
              fit: BoxFit.cover,
              gaplessPlayback: true,
              errorBuilder: (_, __, ___) => Icon(Icons.person_outline_rounded, size: 44, color: c.primary),
            ),
    );
  }
}
