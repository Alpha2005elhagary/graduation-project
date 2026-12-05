abstract class IAiCoachRepository {
  /// Returns assistant reply for the given conversation. Throws on network failure.
  Future<String> chat({
    required List<Map<String, String>> messages,
    required String userProfileText,
    required List<Map<String, dynamic>> habits,
    required String userName,
    required String lang,
    String? baseUrl,
  });
}