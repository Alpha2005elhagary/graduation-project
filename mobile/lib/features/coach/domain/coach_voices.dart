/// All coach voices available on the web, mapped to Egyptian Gemini Live voices on the server.
class CoachVoice {
  const CoachVoice({required this.id, required this.nameAr, required this.nameEn, required this.gender});

  final String id;
  final String nameAr;
  final String nameEn;
  final String gender;
}

const List<CoachVoice> kCoachVoices = <CoachVoice>[
  CoachVoice(id: 'Puck', nameAr: 'أطلس · دافئ وواثق', nameEn: 'Puck · Atlas (Warm)', gender: 'male'),
  CoachVoice(id: 'Fenrir', nameAr: 'طارق · حيوي وجسور', nameEn: 'Fenrir · Tarek (Bold)', gender: 'male'),
  CoachVoice(id: 'Charon', nameAr: 'حكيم · عميق وهادئ', nameEn: 'Charon · Hakeem (Calm)', gender: 'male'),
  CoachVoice(id: 'Aoede', nameAr: 'سلمى · دافئة ومحبوبة', nameEn: 'Aoede · Salma (Warm)', gender: 'female'),
  CoachVoice(id: 'Kore', nameAr: 'نور · واضحة وودودة', nameEn: 'Kore · Nour (Crisp)', gender: 'female'),
  CoachVoice(id: 'Zephyr', nameAr: 'ليلى · ناعمة ومطمئنة', nameEn: 'Zephyr · Layla (Soft)', gender: 'female'),
];


class AiModelOption {
  const AiModelOption({required this.id, required this.nameAr, required this.nameEn, required this.provider});

  final String id;
  final String nameAr;
  final String nameEn;
  final String provider;
}

const List<AiModelOption> kAiModelOptions = <AiModelOption>[
  AiModelOption(id: 'auto', nameAr: 'تلقائي (أفضل موديل متاح)', nameEn: 'Auto (best available)', provider: 'auto'),
  AiModelOption(id: 'gemini:gemini-3.5-flash-lite', nameAr: 'Gemini 3.5 Flash Lite', nameEn: 'Gemini 3.5 Flash Lite', provider: 'gemini'),
  AiModelOption(id: 'groq:openai/gpt-oss-20b', nameAr: 'GPT-OSS 20B (سريع)', nameEn: 'GPT-OSS 20B (Fast)', provider: 'groq'),
  AiModelOption(id: 'groq:openai/gpt-oss-120b', nameAr: 'GPT-OSS 120B (أذكى)', nameEn: 'GPT-OSS 120B (Smart)', provider: 'groq'),
  AiModelOption(id: 'groq:qwen/qwen3.8-27b', nameAr: 'Qwen 3.8 27B (متوازن)', nameEn: 'Qwen 3.8 27B (Balanced)', provider: 'groq'),
];
