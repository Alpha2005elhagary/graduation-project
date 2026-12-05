import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../../core/theme/app_tokens.dart';

import '../../../core/utils/tts.dart';
import '../../../domain/entities/entities.dart';
import '../../../presentation/viewmodels/app_state_view_model.dart';
import '../../../presentation/widgets/sidebar_layout.dart';

class CoachScreen extends StatefulWidget {
  const CoachScreen({super.key});

  @override
  State<CoachScreen> createState() => _CoachScreenState();
}

class _CoachScreenState extends State<CoachScreen> {
  final _input = TextEditingController();
  bool _isLoading = false;
  String? _editingId;
  final _editCtrl = TextEditingController();
  bool _voiceMode = false;
  bool _v2s = true;

  Future<void> _send(AppStateViewModel vm, bool isAr) async {
    final text = _input.text.trim();
    if (text.isEmpty || _isLoading) return;
    _input.clear();
    final now = TimeOfDay.now();
    final ts = '${now.hour.toString().padLeft(2, '0')}:${now.minute.toString().padLeft(2, '0')}';
    vm.addMessage(ChatMessage(id: 'u-${DateTime.now().millisecondsSinceEpoch}', role: 'user', content: text, timestamp: ts));
    setState(() => _isLoading = true);
    final reply = await vm.fetchCoachReply(text);
    final t2 = TimeOfDay.now();
    final ts2 = '${t2.hour.toString().padLeft(2, '0')}:${t2.minute.toString().padLeft(2, '0')}';
    vm.addMessage(ChatMessage(id: 'a-${DateTime.now().millisecondsSinceEpoch}', role: 'assistant', content: reply, timestamp: ts2));
    if (_v2s) TtsService.speak(reply, isAr);
    if (mounted) setState(() => _isLoading = false);
  }

  @override
  Widget build(BuildContext context) {
    final vm = context.watch<AppStateViewModel>();
    final isAr = vm.lang == Language.ar;
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final card = Theme.of(context).cardColor;
    final border = isDark ? const Color(0xFF2A374C) : const Color(0xFFE2E8F0);

    final quick = isAr
        ? ['أعطني خطة سريعة لـ 5 دقائق', 'ذكّرني بدافعي الأساسي', 'ليه الرغبة بتزيد بالليل؟']
        : ['Give me a 5-minute urge plan', 'Remind me of my core motivation', 'Why do cravings peak at night?'];

    return SidebarLayout(
      child: Column(
        children: [
          // Header bar (web-style)
          Container(
            padding: const EdgeInsets.fromLTRB(16, 14, 16, 12),
            decoration: BoxDecoration(border: Border(bottom: BorderSide(color: border))),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Container(
                      width: 44, height: 44,
                      decoration: BoxDecoration(color: const Color(0xFF3B82F6), borderRadius: BorderRadius.circular(16), boxShadow: [BoxShadow(color: const Color(0xFF3B82F6).withValues(alpha: 0.28), blurRadius: 18, offset: const Offset(0, 6))]),
                      child: const Icon(Icons.smart_toy, color: Colors.white, size: 22),
                    ),
                    const SizedBox(width: 12),
                    Expanded(child: Text(isAr ? 'المدرب الذكي' : 'AI Coach', style: TextStyle(fontSize: MediaQuery.sizeOf(context).width >= 640 ? 22 : 20, fontWeight: FontWeight.bold))),
                  ],
                ),
                const SizedBox(height: 10),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    // Auto-speak pill
                    GestureDetector(
                      onTap: () => setState(() => _v2s = !_v2s),
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                        decoration: BoxDecoration(
                          color: _v2s ? const Color(0xFFF0FDFA) : card,
                          borderRadius: BorderRadius.circular(14),
                          border: Border.all(color: _v2s ? const Color(0xFF5EEAD4) : border),
                        ),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Icon(_v2s ? Icons.volume_up : Icons.volume_off, size: 16, color: _v2s ? const Color(0xFF14B8A6) : const Color(0xFF94A3B8)),
                            const SizedBox(width: 6),
                            Text(isAr ? 'نطق الردود' : 'Auto-speak', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: _v2s ? const Color(0xFF0F766E) : const Color(0xFF475569))),
                            const SizedBox(width: 6),
                            Container(
                              width: 32, height: 18,
                              padding: const EdgeInsets.all(2),
                              decoration: BoxDecoration(color: _v2s ? const Color(0xFF14B8A6) : (isDark ? const Color(0xFF334155) : const Color(0xFFE2E8F0)), borderRadius: BorderRadius.circular(10)),
                              child: Align(alignment: _v2s ? Alignment.centerRight : Alignment.centerLeft, child: Container(width: 14, height: 14, decoration: const BoxDecoration(color: Colors.white, shape: BoxShape.circle))),
                            ),
                          ],
                        ),
                      ),
                    ),
                    // Text | Voice segmented
                    Container(
                      padding: const EdgeInsets.all(4),
                      decoration: BoxDecoration(color: isDark ? const Color(0xFF111A2B) : const Color(0xFFF1F5F9), borderRadius: BorderRadius.circular(16)),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          _segBtn(Icons.message, isAr ? 'نصي' : 'Text', !_voiceMode, () => setState(() => _voiceMode = false), isDark),
                          _segBtn(Icons.mic, isAr ? 'صوتي' : 'Voice', _voiceMode, () => setState(() => _voiceMode = true), isDark),
                        ],
                      ),
                    ),
                    // Clear chat
                    OutlinedButton.icon(
                      onPressed: vm.messages.isEmpty ? null : () => _confirmClear(context, vm, isAr),
                      icon: const Icon(Icons.delete_outline, size: 16, color: Color(0xFFE11D48)),
                      label: Text(isAr ? 'مسح المحادثة' : 'Clear chat', style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: Color(0xFFE11D48))),
                      style: OutlinedButton.styleFrom(
                        minimumSize: const Size(0, 40),
                        side: BorderSide(color: isDark ? const Color(0xFF7F1D1D) : const Color(0xFFFECDD3)),
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
          // Messages
          Expanded(
            child: vm.messages.isEmpty && !_isLoading
                ? Center(
                    child: Padding(
                      padding: const EdgeInsets.all(24),
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(Icons.chat_bubble_outline, size: 48, color: AppTokens.muted(context)),
                          const SizedBox(height: 12),
                          Text(isAr ? 'ابدأ محادثة مع مدربك الذكي' : 'Start a chat with your AI coach', style: TextStyle(color: AppTokens.textSecondary(context), fontSize: 15)),
                        ],
                      ),
                    ),
                  )
                : ListView.builder(
                    padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
                    itemCount: vm.messages.length + (_isLoading ? 1 : 0),
                    itemBuilder: (_, i) {
                      if (i == vm.messages.length) {
                        return Align(
                          alignment: Alignment.centerLeft,
                          child: Container(
                            margin: const EdgeInsets.symmetric(vertical: 4),
                            padding: const EdgeInsets.all(12),
                            decoration: BoxDecoration(color: card, borderRadius: BorderRadius.circular(14), border: Border.all(color: border)),
                            child: Row(mainAxisSize: MainAxisSize.min, children: [
                              const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2, color: Color(0xFF3B82F6))),
                              const SizedBox(width: 8),
                              Text(isAr ? 'المدرب يكتب...' : 'Coach is typing...', style: TextStyle(fontSize: 12, color: AppTokens.textSecondary(context))),
                            ]),
                          ),
                        );
                      }
                      return _bubble(context, vm, isAr, card, border, vm.messages[i]);
                    },
                  ),
          ),
          // Quick prompts
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
            child: Row(
              children: [
                for (final q in quick)
                  Padding(
                    padding: const EdgeInsetsDirectional.only(end: 8),
                    child: ActionChip(
                      label: Text(q, style: const TextStyle(fontSize: 11)),
                      onPressed: () { _input.text = q; _send(vm, isAr); },
                    ),
                  ),
              ],
            ),
          ),
          // Composer
          Container(
            padding: EdgeInsets.fromLTRB(12, 8, 12, 12 + MediaQuery.of(context).padding.bottom * 0),
            decoration: BoxDecoration(color: card, border: Border(top: BorderSide(color: border))),
            child: Row(
              children: [
                IconButton(
                  icon: Icon(Icons.mic, color: _voiceMode ? const Color(0xFF3B82F6) : const Color(0xFF94A3B8)),
                  tooltip: isAr ? 'إدخال صوتي' : 'Voice input',
                  onPressed: () {
                    setState(() => _voiceMode = true);
                    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(isAr ? 'الإدخال الصوتي غير متاح على هذه المنصة' : 'Voice input not available on this platform')));
                  },
                ),
                Expanded(
                  child: TextField(
                    controller: _input,
                    textInputAction: TextInputAction.send,
                    decoration: InputDecoration(
                      hintText: isAr ? 'اكتب ما تشعر به...' : 'Share how you feel...',
                      border: OutlineInputBorder(borderRadius: BorderRadius.circular(16)),
                      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                    ),
                    onSubmitted: (_) => _send(vm, isAr),
                  ),
                ),
                const SizedBox(width: 8),
                Material(
                  color: const Color(0xFF3B82F6),
                  borderRadius: BorderRadius.circular(16),
                  child: InkWell(
                    borderRadius: BorderRadius.circular(16),
                    onTap: _isLoading ? null : () => _send(vm, isAr),
                    child: const Padding(padding: EdgeInsets.all(12), child: Icon(Icons.send, color: Colors.white, size: 20)),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _segBtn(IconData icon, String label, bool active, VoidCallback onTap, bool isDark) {
    return GestureDetector(
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
        decoration: BoxDecoration(
          color: active ? (isDark ? const Color(0xFF182235) : Colors.white) : Colors.transparent,
          borderRadius: BorderRadius.circular(12),
          boxShadow: active ? [BoxShadow(color: Colors.black.withValues(alpha: 0.06), blurRadius: 6)] : null,
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, size: 14, color: active ? (_voiceMode && icon == Icons.mic ? const Color(0xFF0F766E) : const Color(0xFF3B82F6)) : const Color(0xFF94A3B8)),
            const SizedBox(width: 5),
            Text(label, style: TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: active ? (isDark ? Colors.white : const Color(0xFF1E293B)) : const Color(0xFF64748B))),
          ],
        ),
      ),
    );
  }

  Widget _bubble(BuildContext context, AppStateViewModel vm, bool isAr, Color card, Color border, ChatMessage m) {
    final isUser = m.role == 'user';
    final isEditing = _editingId == m.id;
    return Align(
      alignment: isUser ? Alignment.centerRight : Alignment.centerLeft,
      child: Container(
        margin: const EdgeInsets.symmetric(vertical: 5),
        padding: const EdgeInsets.all(12),
        constraints: const BoxConstraints(maxWidth: 340),
        decoration: BoxDecoration(
          color: isUser ? const Color(0xFF3B82F6) : card,
          borderRadius: BorderRadius.only(
            topLeft: const Radius.circular(16),
            topRight: const Radius.circular(16),
            bottomLeft: Radius.circular(isUser ? 16 : 4),
            bottomRight: Radius.circular(isUser ? 4 : 16),
          ),
          border: isUser ? null : Border.all(color: border),
          boxShadow: [BoxShadow(color: Colors.black.withValues(alpha: 0.04), blurRadius: 6)],
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            if (isEditing) ...[
              TextField(controller: _editCtrl, maxLines: 3, decoration: const InputDecoration(border: OutlineInputBorder(), isDense: true)),
              const SizedBox(height: 6),
              Row(mainAxisAlignment: MainAxisAlignment.end, children: [
                TextButton(onPressed: () => setState(() => _editingId = null), child: Text(isAr ? 'إلغاء' : 'Cancel', style: const TextStyle(fontSize: 11))),
                ElevatedButton(
                  style: ElevatedButton.styleFrom(backgroundColor: const Color(0xFF14B8A6)),
                  onPressed: () { final cleaned = _editCtrl.text.trim(); if (cleaned.isNotEmpty) vm.editMessage(m.id, cleaned); setState(() => _editingId = null); },
                  child: Text(isAr ? 'حفظ' : 'Save', style: const TextStyle(color: Colors.white, fontSize: 11)),
                ),
              ]),
            ] else ...[
              Text(m.content, style: TextStyle(fontSize: 14, height: 1.4, color: isUser ? Colors.white : (Theme.of(context).brightness == Brightness.dark ? Colors.white : const Color(0xFF1E293B)))),
              const SizedBox(height: 4),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(m.timestamp, style: TextStyle(fontSize: 10, color: isUser ? Colors.white70 : const Color(0xFF94A3B8))),
                  Row(children: [
                    if (!isUser) IconButton(
                      visualDensity: VisualDensity.compact,
                      icon: Icon(Icons.volume_up, size: 15, color: AppTokens.textSecondary(context)),
                      onPressed: () => TtsService.speak(m.content, isAr),
                      tooltip: isAr ? 'استماع' : 'Listen',
                    ),
                    if (isUser) IconButton(
                      visualDensity: VisualDensity.compact,
                      icon: const Icon(Icons.edit, size: 14, color: Colors.white70),
                      onPressed: () { _editCtrl.text = m.content; setState(() => _editingId = m.id); },
                    ),
                    IconButton(
                      visualDensity: VisualDensity.compact,
                      icon: Icon(Icons.delete, size: 15, color: isUser ? Colors.white70 : const Color(0xFF94A3B8)),
                      onPressed: () => vm.deleteMessage(m.id),
                    ),
                  ]),
                ],
              ),
            ],
          ],
        ),
      ),
    );
  }

  void _confirmClear(BuildContext context, AppStateViewModel vm, bool isAr) {
    showDialog(
      context: context,
      builder: (_) => AlertDialog(
        title: Text(isAr ? 'مسح المحادثة؟' : 'Clear chat?'),
        content: Text(isAr ? 'سيتم حذف كل الرسائل.' : 'All messages will be deleted.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context), child: Text(isAr ? 'إلغاء' : 'Cancel')),
          ElevatedButton(style: ElevatedButton.styleFrom(backgroundColor: Colors.red), onPressed: () { Navigator.pop(context); vm.clearChat(); }, child: Text(isAr ? 'مسح' : 'Clear', style: const TextStyle(color: Colors.white))),
        ],
      ),
    );
  }
}
