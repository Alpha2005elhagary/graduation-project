import type { Language, UserGenderPreference } from "../types.ts";

export type DetectedGender = "male" | "female" | "unknown";
export type TitleCategory =
  | "engineering"
  | "academic"
  | "medical"
  | "teaching"
  | "legal"
  | "judiciary"
  | "military_police"
  | "religious"
  | "respect"
  | "none";

export interface UserNameAnalysis {
  has_title: boolean;
  title_raw: string | null;
  title_normalized: string | null;
  title_corrected: boolean;
  title_category: TitleCategory;
  ignored_honorific: string | null;
  other_titles: string[];
  gender: DetectedGender;
  gender_source: "provided" | "title" | "first_name" | "none";
  first_name: string;
  formality: "formal" | "casual";
  use_name_in_reply: boolean;
  address_ar: string | null;
  address_en: string | null;
  second_person: "حضرتك" | "إنت" | "إنتي" | "you";
  emoji: string;
  greeting_display: string;
  greeting_tts: string;
  reason: string;
}

interface TitleSpec {
  key: string;
  category: Exclude<TitleCategory, "none">;
  priority: number;
  standardArMale: string;
  standardArFemale: string;
  standardEn: string;
  standardEnFemale?: string;
  impliedGender: DetectedGender;
  needsMarkerWithFollowingName?: boolean;
  requiresAccompanyingName?: boolean;
}

interface HonorificSpec {
  standard: string;
  impliedGender: DetectedGender;
}

const ARABIC_DIACRITICS_RE = /[\u064B-\u065F\u0670\u06D6-\u06ED]/g;
const ARABIC_TATWEEL_RE = /\u0640/g;

export function normalizeTitleMatchToken(raw: string): string {
  const collapsed = raw
    .trim()
    .replace(ARABIC_DIACRITICS_RE, "")
    .replace(ARABIC_TATWEEL_RE, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/(.)\1{2,}/g, "$1")
    .toLowerCase();

  // Normalize trailing ة -> ه for Arabic tokens
  return collapsed.replace(/ة(?=$)/g, "ه").replace(/\.+$/g, "");
}

function stripLeadingAl(token: string): { stripped: string; hadAl: boolean } {
  if (token.startsWith("ال") && token.length > 3) {
    return { stripped: token.slice(2), hadAl: true };
  }
  return { stripped: token, hadAl: false };
}

const TITLE_SPECS: Record<string, TitleSpec> = {
  // Priority 7: Professor / Prof.
  بروفيسور: {
    key: "prof",
    category: "academic",
    priority: 7,
    standardArMale: "بروفيسور",
    standardArFemale: "بروفيسورة",
    standardEn: "Prof.",
    impliedGender: "male",
  },
  بروفسور: {
    key: "prof",
    category: "academic",
    priority: 7,
    standardArMale: "بروفيسور",
    standardArFemale: "بروفيسورة",
    standardEn: "Prof.",
    impliedGender: "male",
  },
  بروفسير: {
    key: "prof",
    category: "academic",
    priority: 7,
    standardArMale: "بروفيسور",
    standardArFemale: "بروفيسورة",
    standardEn: "Prof.",
    impliedGender: "male",
  },
  بروفيسوره: {
    key: "prof",
    category: "academic",
    priority: 7,
    standardArMale: "بروفيسور",
    standardArFemale: "بروفيسورة",
    standardEn: "Prof.",
    impliedGender: "female",
  },
  prof: {
    key: "prof",
    category: "academic",
    priority: 7,
    standardArMale: "بروفيسور",
    standardArFemale: "بروفيسورة",
    standardEn: "Prof.",
    impliedGender: "unknown",
  },
  professor: {
    key: "prof",
    category: "academic",
    priority: 7,
    standardArMale: "بروفيسور",
    standardArFemale: "بروفيسورة",
    standardEn: "Prof.",
    impliedGender: "unknown",
  },

  // Priority 6: Doctor / Physician / Pharmacist
  دكتور: {
    key: "dr",
    category: "academic",
    priority: 6,
    standardArMale: "دكتور",
    standardArFemale: "دكتورة",
    standardEn: "Dr.",
    impliedGender: "male",
  },
  دكتر: {
    key: "dr",
    category: "academic",
    priority: 6,
    standardArMale: "دكتور",
    standardArFemale: "دكتورة",
    standardEn: "Dr.",
    impliedGender: "male",
  },
  دكتوره: {
    key: "dr",
    category: "academic",
    priority: 6,
    standardArMale: "دكتور",
    standardArFemale: "دكتورة",
    standardEn: "Dr.",
    impliedGender: "female",
  },
  doctor: {
    key: "dr",
    category: "academic",
    priority: 6,
    standardArMale: "دكتور",
    standardArFemale: "دكتورة",
    standardEn: "Dr.",
    impliedGender: "unknown",
  },
  doktor: {
    key: "dr",
    category: "academic",
    priority: 6,
    standardArMale: "دكتور",
    standardArFemale: "دكتورة",
    standardEn: "Dr.",
    impliedGender: "unknown",
  },
  doctora: {
    key: "dr",
    category: "academic",
    priority: 6,
    standardArMale: "دكتور",
    standardArFemale: "دكتورة",
    standardEn: "Dr.",
    impliedGender: "female",
  },
  doktora: {
    key: "dr",
    category: "academic",
    priority: 6,
    standardArMale: "دكتور",
    standardArFemale: "دكتورة",
    standardEn: "Dr.",
    impliedGender: "female",
  },
  dr: {
    key: "dr",
    category: "academic",
    priority: 6,
    standardArMale: "دكتور",
    standardArFemale: "دكتورة",
    standardEn: "Dr.",
    impliedGender: "unknown",
  },
  طبيب: {
    key: "physician",
    category: "medical",
    priority: 6,
    standardArMale: "طبيب",
    standardArFemale: "طبيبة",
    standardEn: "Dr.",
    impliedGender: "male",
  },
  طبيبه: {
    key: "physician",
    category: "medical",
    priority: 6,
    standardArMale: "طبيب",
    standardArFemale: "طبيبة",
    standardEn: "Dr.",
    impliedGender: "female",
  },
  صيدلي: {
    key: "pharmacist",
    category: "medical",
    priority: 6,
    standardArMale: "صيدلي",
    standardArFemale: "صيدلانية",
    standardEn: "Pharm.",
    impliedGender: "male",
  },
  صيدلانيه: {
    key: "pharmacist",
    category: "medical",
    priority: 6,
    standardArMale: "صيدلي",
    standardArFemale: "صيدلانية",
    standardEn: "Pharm.",
    impliedGender: "female",
  },
  pharm: {
    key: "pharmacist",
    category: "medical",
    priority: 6,
    standardArMale: "صيدلي",
    standardArFemale: "صيدلانية",
    standardEn: "Pharm.",
    impliedGender: "unknown",
  },

  // Priority 5: Military & Police ranks
  لواء: {
    key: "rank",
    category: "military_police",
    priority: 5,
    standardArMale: "لواء",
    standardArFemale: "لواء",
    standardEn: "General",
    impliedGender: "male",
  },
  عميد: {
    key: "rank",
    category: "military_police",
    priority: 5,
    standardArMale: "عميد",
    standardArFemale: "عميد",
    standardEn: "Colonel",
    impliedGender: "male",
    needsMarkerWithFollowingName: true,
  },
  عقيد: {
    key: "rank",
    category: "military_police",
    priority: 5,
    standardArMale: "عقيد",
    standardArFemale: "عقيد",
    standardEn: "Colonel",
    impliedGender: "male",
  },
  مقدم: {
    key: "rank",
    category: "military_police",
    priority: 5,
    standardArMale: "مقدم",
    standardArFemale: "مقدم",
    standardEn: "Major",
    impliedGender: "male",
  },
  رائد: {
    key: "rank",
    category: "military_police",
    priority: 5,
    standardArMale: "رائد",
    standardArFemale: "رائد",
    standardEn: "Major",
    impliedGender: "male",
    needsMarkerWithFollowingName: true,
  },
  نقيب: {
    key: "rank",
    category: "military_police",
    priority: 5,
    standardArMale: "نقيب",
    standardArFemale: "نقيب",
    standardEn: "Captain",
    impliedGender: "male",
    needsMarkerWithFollowingName: true,
  },
  ملازم: {
    key: "rank",
    category: "military_police",
    priority: 5,
    standardArMale: "ملازم",
    standardArFemale: "ملازم",
    standardEn: "Lieutenant",
    impliedGender: "male",
  },
  ضابط: {
    key: "rank",
    category: "military_police",
    priority: 5,
    standardArMale: "ضابط",
    standardArFemale: "ضابطة",
    standardEn: "Officer",
    impliedGender: "male",
  },
  ضابطه: {
    key: "rank",
    category: "military_police",
    priority: 5,
    standardArMale: "ضابط",
    standardArFemale: "ضابطة",
    standardEn: "Officer",
    impliedGender: "female",
  },
  ظابط: {
    key: "rank",
    category: "military_police",
    priority: 5,
    standardArMale: "ضابط",
    standardArFemale: "ضابطة",
    standardEn: "Officer",
    impliedGender: "male",
  },
  ظابطه: {
    key: "rank",
    category: "military_police",
    priority: 5,
    standardArMale: "ضابط",
    standardArFemale: "ضابطة",
    standardEn: "Officer",
    impliedGender: "female",
  },
  general: {
    key: "rank",
    category: "military_police",
    priority: 5,
    standardArMale: "لواء",
    standardArFemale: "لواء",
    standardEn: "General",
    impliedGender: "unknown",
  },
  colonel: {
    key: "rank",
    category: "military_police",
    priority: 5,
    standardArMale: "عقيد",
    standardArFemale: "عقيد",
    standardEn: "Colonel",
    impliedGender: "unknown",
  },
  major: {
    key: "rank",
    category: "military_police",
    priority: 5,
    standardArMale: "رائد",
    standardArFemale: "رائد",
    standardEn: "Major",
    impliedGender: "unknown",
  },
  captain: {
    key: "rank",
    category: "military_police",
    priority: 5,
    standardArMale: "نقيب",
    standardArFemale: "نقيب",
    standardEn: "Captain",
    impliedGender: "unknown",
  },
  capt: {
    key: "rank",
    category: "military_police",
    priority: 5,
    standardArMale: "نقيب",
    standardArFemale: "نقيب",
    standardEn: "Captain",
    impliedGender: "unknown",
  },
  lieutenant: {
    key: "rank",
    category: "military_police",
    priority: 5,
    standardArMale: "ملازم",
    standardArFemale: "ملازم",
    standardEn: "Lieutenant",
    impliedGender: "unknown",
  },
  officer: {
    key: "rank",
    category: "military_police",
    priority: 5,
    standardArMale: "ضابط",
    standardArFemale: "ضابطة",
    standardEn: "Officer",
    impliedGender: "unknown",
  },

  // Priority 4: Engineering
  مهندس: {
    key: "eng",
    category: "engineering",
    priority: 4,
    standardArMale: "مهندس",
    standardArFemale: "مهندسة",
    standardEn: "Eng.",
    impliedGender: "male",
  },
  بشمهندس: {
    key: "eng",
    category: "engineering",
    priority: 4,
    standardArMale: "مهندس",
    standardArFemale: "مهندسة",
    standardEn: "Eng.",
    impliedGender: "male",
  },
  باشمهندس: {
    key: "eng",
    category: "engineering",
    priority: 4,
    standardArMale: "مهندس",
    standardArFemale: "مهندسة",
    standardEn: "Eng.",
    impliedGender: "male",
  },
  مهندسه: {
    key: "eng",
    category: "engineering",
    priority: 4,
    standardArMale: "مهندس",
    standardArFemale: "مهندسة",
    standardEn: "Eng.",
    impliedGender: "female",
  },
  بشمهندسه: {
    key: "eng",
    category: "engineering",
    priority: 4,
    standardArMale: "مهندس",
    standardArFemale: "مهندسة",
    standardEn: "Eng.",
    impliedGender: "female",
  },
  باشمهندسه: {
    key: "eng",
    category: "engineering",
    priority: 4,
    standardArMale: "مهندس",
    standardArFemale: "مهندسة",
    standardEn: "Eng.",
    impliedGender: "female",
  },
  eng: {
    key: "eng",
    category: "engineering",
    priority: 4,
    standardArMale: "مهندس",
    standardArFemale: "مهندسة",
    standardEn: "Eng.",
    impliedGender: "unknown",
  },
  engineer: {
    key: "eng",
    category: "engineering",
    priority: 4,
    standardArMale: "مهندس",
    standardArFemale: "مهندسة",
    standardEn: "Eng.",
    impliedGender: "unknown",
  },
  mohandes: {
    key: "eng",
    category: "engineering",
    priority: 4,
    standardArMale: "مهندس",
    standardArFemale: "مهندسة",
    standardEn: "Eng.",
    impliedGender: "male",
  },
  bashmohandes: {
    key: "eng",
    category: "engineering",
    priority: 4,
    standardArMale: "مهندس",
    standardArFemale: "مهندسة",
    standardEn: "Eng.",
    impliedGender: "male",
  },
  beshmohandes: {
    key: "eng",
    category: "engineering",
    priority: 4,
    standardArMale: "مهندس",
    standardArFemale: "مهندسة",
    standardEn: "Eng.",
    impliedGender: "male",
  },
  mohandesa: {
    key: "eng",
    category: "engineering",
    priority: 4,
    standardArMale: "مهندس",
    standardArFemale: "مهندسة",
    standardEn: "Eng.",
    impliedGender: "female",
  },
  bashmohandesa: {
    key: "eng",
    category: "engineering",
    priority: 4,
    standardArMale: "مهندس",
    standardArFemale: "مهندسة",
    standardEn: "Eng.",
    impliedGender: "female",
  },
  beshmohandesa: {
    key: "eng",
    category: "engineering",
    priority: 4,
    standardArMale: "مهندس",
    standardArFemale: "مهندسة",
    standardEn: "Eng.",
    impliedGender: "female",
  },

  // Priority 3: Judiciary
  مستشار: {
    key: "counselor",
    category: "judiciary",
    priority: 3,
    standardArMale: "مستشار",
    standardArFemale: "مستشارة",
    standardEn: "Counselor",
    impliedGender: "male",
  },
  مستشاره: {
    key: "counselor",
    category: "judiciary",
    priority: 3,
    standardArMale: "مستشار",
    standardArFemale: "مستشارة",
    standardEn: "Counselor",
    impliedGender: "female",
  },
  counselor: {
    key: "counselor",
    category: "judiciary",
    priority: 3,
    standardArMale: "مستشار",
    standardArFemale: "مستشارة",
    standardEn: "Counselor",
    impliedGender: "unknown",
  },
  counsellor: {
    key: "counselor",
    category: "judiciary",
    priority: 3,
    standardArMale: "مستشار",
    standardArFemale: "مستشارة",
    standardEn: "Counselor",
    impliedGender: "unknown",
  },
  قاضي: {
    key: "judge",
    category: "judiciary",
    priority: 3,
    standardArMale: "قاضي",
    standardArFemale: "قاضية",
    standardEn: "Judge",
    impliedGender: "male",
  },
  قاضيه: {
    key: "judge",
    category: "judiciary",
    priority: 3,
    standardArMale: "قاضي",
    standardArFemale: "قاضية",
    standardEn: "Judge",
    impliedGender: "female",
  },
  judge: {
    key: "judge",
    category: "judiciary",
    priority: 3,
    standardArMale: "قاضي",
    standardArFemale: "قاضية",
    standardEn: "Judge",
    impliedGender: "unknown",
  },

  // Priority 2: Religious roles
  شيخ: {
    key: "sheikh",
    category: "religious",
    priority: 2,
    standardArMale: "شيخ",
    standardArFemale: "شيخة",
    standardEn: "Sheikh",
    impliedGender: "male",
  },
  شيخه: {
    key: "sheikh",
    category: "religious",
    priority: 2,
    standardArMale: "شيخ",
    standardArFemale: "شيخة",
    standardEn: "Sheikh",
    impliedGender: "female",
  },
  sheikh: {
    key: "sheikh",
    category: "religious",
    priority: 2,
    standardArMale: "شيخ",
    standardArFemale: "شيخة",
    standardEn: "Sheikh",
    impliedGender: "male",
  },
  امام: {
    key: "imam",
    category: "religious",
    priority: 2,
    standardArMale: "إمام",
    standardArFemale: "إمام",
    standardEn: "Imam",
    impliedGender: "male",
  },
  imam: {
    key: "imam",
    category: "religious",
    priority: 2,
    standardArMale: "إمام",
    standardArFemale: "إمام",
    standardEn: "Imam",
    impliedGender: "male",
  },
  قس: {
    key: "father",
    category: "religious",
    priority: 2,
    standardArMale: "قس",
    standardArFemale: "قس",
    standardEn: "Father",
    impliedGender: "male",
  },
  قمص: {
    key: "father",
    category: "religious",
    priority: 2,
    standardArMale: "قمص",
    standardArFemale: "قمص",
    standardEn: "Father",
    impliedGender: "male",
  },
  ابونا: {
    key: "father",
    category: "religious",
    priority: 2,
    standardArMale: "أب",
    standardArFemale: "أب",
    standardEn: "Father",
    impliedGender: "male",
  },
  اب: {
    key: "father",
    category: "religious",
    priority: 2,
    standardArMale: "أب",
    standardArFemale: "أب",
    standardEn: "Father",
    impliedGender: "male",
    needsMarkerWithFollowingName: true,
  },
  father: {
    key: "father",
    category: "religious",
    priority: 2,
    standardArMale: "أب",
    standardArFemale: "أب",
    standardEn: "Father",
    impliedGender: "male",
  },
  انبا: {
    key: "anba",
    category: "religious",
    priority: 2,
    standardArMale: "أنبا",
    standardArFemale: "أنبا",
    standardEn: "Rev.",
    impliedGender: "male",
  },
  pastor: {
    key: "pastor",
    category: "religious",
    priority: 2,
    standardArMale: "قس",
    standardArFemale: "قس",
    standardEn: "Pastor",
    impliedGender: "unknown",
  },
  rev: {
    key: "rev",
    category: "religious",
    priority: 2,
    standardArMale: "قس",
    standardArFemale: "قس",
    standardEn: "Rev.",
    impliedGender: "unknown",
  },

  // Priority 1: Teaching & Law
  استاذ: {
    key: "ustaz",
    category: "teaching",
    priority: 1,
    standardArMale: "أستاذ",
    standardArFemale: "أستاذة",
    standardEn: "Ustaz",
    impliedGender: "male",
  },
  اوستاذ: {
    key: "ustaz",
    category: "teaching",
    priority: 1,
    standardArMale: "أستاذ",
    standardArFemale: "أستاذة",
    standardEn: "Ustaz",
    impliedGender: "male",
  },
  استاذه: {
    key: "ustaz",
    category: "teaching",
    priority: 1,
    standardArMale: "أستاذ",
    standardArFemale: "أستاذة",
    standardEn: "Ustaz",
    impliedGender: "female",
  },
  ustaz: {
    key: "ustaz",
    category: "teaching",
    priority: 1,
    standardArMale: "أستاذ",
    standardArFemale: "أستاذة",
    standardEn: "Ustaz",
    impliedGender: "male",
  },
  ostaz: {
    key: "ustaz",
    category: "teaching",
    priority: 1,
    standardArMale: "أستاذ",
    standardArFemale: "أستاذة",
    standardEn: "Ostaz",
    impliedGender: "male",
  },
  مدرس: {
    key: "teacher",
    category: "teaching",
    priority: 1,
    standardArMale: "مدرس",
    standardArFemale: "مدرسة",
    standardEn: "Teacher",
    impliedGender: "male",
  },
  مدرسه: {
    key: "teacher",
    category: "teaching",
    priority: 1,
    standardArMale: "مدرس",
    standardArFemale: "مدرسة",
    standardEn: "Teacher",
    impliedGender: "female",
  },
  teacher: {
    key: "teacher",
    category: "teaching",
    priority: 1,
    standardArMale: "مدرس",
    standardArFemale: "مدرسة",
    standardEn: "Teacher",
    impliedGender: "unknown",
  },
  مستر: {
    key: "mr",
    category: "teaching",
    priority: 1,
    standardArMale: "مستر",
    standardArFemale: "ميس",
    standardEn: "Mr.",
    impliedGender: "male",
  },
  mr: {
    key: "mr",
    category: "teaching",
    priority: 1,
    standardArMale: "مستر",
    standardArFemale: "ميس",
    standardEn: "Mr.",
    impliedGender: "male",
  },
  ميس: {
    key: "ms",
    category: "teaching",
    priority: 1,
    standardArMale: "مستر",
    standardArFemale: "ميس",
    standardEn: "Ms.",
    impliedGender: "female",
  },
  مس: {
    key: "ms",
    category: "teaching",
    priority: 1,
    standardArMale: "مستر",
    standardArFemale: "ميس",
    standardEn: "Ms.",
    impliedGender: "female",
  },
  mrs: {
    key: "ms",
    category: "teaching",
    priority: 1,
    standardArMale: "مستر",
    standardArFemale: "ميس",
    standardEn: "Mrs.",
    impliedGender: "female",
  },
  ms: {
    key: "ms",
    category: "teaching",
    priority: 1,
    standardArMale: "مستر",
    standardArFemale: "ميس",
    standardEn: "Ms.",
    impliedGender: "female",
  },
  miss: {
    key: "ms",
    category: "teaching",
    priority: 1,
    standardArMale: "مستر",
    standardArFemale: "ميس",
    standardEn: "Miss",
    impliedGender: "female",
  },
  محامي: {
    key: "lawyer",
    category: "legal",
    priority: 1,
    standardArMale: "محامي",
    standardArFemale: "محامية",
    standardEn: "Lawyer",
    impliedGender: "male",
  },
  محاميه: {
    key: "lawyer",
    category: "legal",
    priority: 1,
    standardArMale: "محامي",
    standardArFemale: "محامية",
    standardEn: "Lawyer",
    impliedGender: "female",
  },
  lawyer: {
    key: "lawyer",
    category: "legal",
    priority: 1,
    standardArMale: "محامي",
    standardArFemale: "محامية",
    standardEn: "Lawyer",
    impliedGender: "unknown",
  },
  attorney: {
    key: "lawyer",
    category: "legal",
    priority: 1,
    standardArMale: "محامي",
    standardArFemale: "محامية",
    standardEn: "Attorney",
    impliedGender: "unknown",
  },

  // Priority 3: Respect / Elder / Social Honorifics (keep first name alongside corrected title)
  حاج: {
    key: "hajj",
    category: "respect",
    priority: 3,
    standardArMale: "الحاج",
    standardArFemale: "الحاجة",
    standardEn: "Hajj",
    standardEnFemale: "Hajja",
    impliedGender: "male",
  },
  حاجه: {
    key: "hajj",
    category: "respect",
    priority: 3,
    standardArMale: "الحاج",
    standardArFemale: "الحاجة",
    standardEn: "Hajj",
    standardEnFemale: "Hajja",
    impliedGender: "female",
  },
  hajj: {
    key: "hajj",
    category: "respect",
    priority: 3,
    standardArMale: "الحاج",
    standardArFemale: "الحاجة",
    standardEn: "Hajj",
    standardEnFemale: "Hajja",
    impliedGender: "male",
  },
  haj: {
    key: "hajj",
    category: "respect",
    priority: 3,
    standardArMale: "الحاج",
    standardArFemale: "الحاجة",
    standardEn: "Hajj",
    standardEnFemale: "Hajja",
    impliedGender: "male",
  },
  hajja: {
    key: "hajj",
    category: "respect",
    priority: 3,
    standardArMale: "الحاج",
    standardArFemale: "الحاجة",
    standardEn: "Hajj",
    standardEnFemale: "Hajja",
    impliedGender: "female",
  },
  haga: {
    key: "hajj",
    category: "respect",
    priority: 3,
    standardArMale: "الحاج",
    standardArFemale: "الحاجة",
    standardEn: "Hajj",
    standardEnFemale: "Hajja",
    impliedGender: "female",
  },
  عم: {
    key: "amm",
    category: "respect",
    priority: 1,
    standardArMale: "عم",
    standardArFemale: "ست",
    standardEn: "Amm",
    standardEnFemale: "Sett",
    impliedGender: "male",
    requiresAccompanyingName: true,
  },
  عمو: {
    key: "amm",
    category: "respect",
    priority: 1,
    standardArMale: "عم",
    standardArFemale: "ست",
    standardEn: "Amm",
    standardEnFemale: "Sett",
    impliedGender: "male",
    requiresAccompanyingName: true,
  },
  ست: {
    key: "sett",
    category: "respect",
    priority: 1,
    standardArMale: "عم",
    standardArFemale: "ست",
    standardEn: "Amm",
    standardEnFemale: "Sett",
    impliedGender: "female",
    requiresAccompanyingName: true,
  },
  تيته: {
    key: "teta",
    category: "respect",
    priority: 1,
    standardArMale: "جدو",
    standardArFemale: "تيتة",
    standardEn: "Grandpa",
    standardEnFemale: "Teta",
    impliedGender: "female",
    requiresAccompanyingName: true,
  },
  معلم: {
    key: "moallem",
    category: "respect",
    priority: 1,
    standardArMale: "معلم",
    standardArFemale: "معلمة",
    standardEn: "Moallem",
    standardEnFemale: "Moallema",
    impliedGender: "male",
    requiresAccompanyingName: true,
  },
  معلمه: {
    key: "moallem",
    category: "respect",
    priority: 1,
    standardArMale: "معلم",
    standardArFemale: "معلمة",
    standardEn: "Moallem",
    standardEnFemale: "Moallema",
    impliedGender: "female",
    requiresAccompanyingName: true,
  },
  اسطي: {
    key: "usta",
    category: "respect",
    priority: 1,
    standardArMale: "أسطى",
    standardArFemale: "أسطى",
    standardEn: "Usta",
    impliedGender: "male",
    requiresAccompanyingName: true,
  },
  اسطا: {
    key: "usta",
    category: "respect",
    priority: 1,
    standardArMale: "أسطى",
    standardArFemale: "أسطى",
    standardEn: "Usta",
    impliedGender: "male",
    requiresAccompanyingName: true,
  },
  اسطه: {
    key: "usta",
    category: "respect",
    priority: 1,
    standardArMale: "أسطى",
    standardArFemale: "أسطى",
    standardEn: "Usta",
    impliedGender: "male",
    requiresAccompanyingName: true,
  },
  usta: {
    key: "usta",
    category: "respect",
    priority: 1,
    standardArMale: "أسطى",
    standardArFemale: "أسطى",
    standardEn: "Usta",
    impliedGender: "male",
    requiresAccompanyingName: true,
  },
  كابتن: {
    key: "captain",
    category: "respect",
    priority: 2,
    standardArMale: "كابتن",
    standardArFemale: "كابتن",
    standardEn: "Captain",
    impliedGender: "unknown",
    requiresAccompanyingName: true,
  },
};

const ABBREV_SPECS: Record<string, TitleSpec> = {
  م: {
    key: "eng",
    category: "engineering",
    priority: 4,
    standardArMale: "مهندس",
    standardArFemale: "مهندسة",
    standardEn: "Eng.",
    impliedGender: "unknown",
  },
  د: {
    key: "dr",
    category: "academic",
    priority: 6,
    standardArMale: "دكتور",
    standardArFemale: "دكتورة",
    standardEn: "Dr.",
    impliedGender: "unknown",
  },
  ا: {
    key: "ustaz",
    category: "teaching",
    priority: 1,
    standardArMale: "أستاذ",
    standardArFemale: "أستاذة",
    standardEn: "Ustaz",
    impliedGender: "unknown",
  },
};

const IGNORED_HONORIFICS: Record<string, HonorificSpec> = {
  باشا: { standard: "باشا", impliedGender: "male" },
  بيه: { standard: "بيه", impliedGender: "male" },
  بيك: { standard: "بيه", impliedGender: "male" },
  هانم: { standard: "هانم", impliedGender: "female" },
  ريس: { standard: "ريس", impliedGender: "male" },
  سيد: { standard: "سيد", impliedGender: "male" },
  سيدي: { standard: "سيدي", impliedGender: "male" },
  pasha: { standard: "Pasha", impliedGender: "male" },
  bey: { standard: "Bey", impliedGender: "male" },
  hanim: { standard: "Hanim", impliedGender: "female" },
  boss: { standard: "Boss", impliedGender: "male" },
};

const AMBIGUOUS_GENDER_NAMES = new Set<string>([
  "يسري",
  "نور",
  "رحمه",
  "علا",
  "ملك",
  "ندي",
  "اسلام",
  "رضا",
  "وسام",
  "جهاد",
  "شمس",
  "قمر",
  "احسان",
  "عصمت",
  "صفوت",
  "حكمت",
  "طلعت",
  "نعمت",
  "عزت",
  "بهجت",
  "نهاد",
  "yousry",
  "youssry",
  "yusry",
  "nour",
  "noor",
  "rahma",
  "ola",
  "malak",
  "nada",
  "islam",
  "reda",
  "wesam",
  "gihad",
  "jihad",
  "alex",
  "sam",
  "jordan",
  "taylor",
  "casey",
  "morgan",
  "riley",
  "robin",
]);

const CLEAR_FEMALE_AR_NAMES = new Set<string>([
  "جني",
  "جنا",
  "مني",
  "نهي",
  "ساره",
  "سارا",
  "سعاد",
  "مريم",
  "سلمي",
  "فاطمه",
  "اميره",
  "دينا",
  "دنيا",
  "ياسمين",
  "هنا",
  "حبيبه",
  "ليلي",
  "ايه",
  "يارا",
  "روان",
  "رنا",
  "منه",
  "ريم",
  "ميار",
  "مروه",
  "اسراء",
  "هدي",
  "شيماء",
  "فرح",
  "تسنيم",
  "حنين",
  "بسمله",
  "امنيه",
  "رانيا",
  "داليا",
  "ايمان",
  "سمر",
  "هبه",
  "غاده",
  "زينه",
  "فريده",
  "تاليه",
  "لينه",
  "كارما",
  "لارا",
  "سما",
  "خلود",
  "مي",
  "مايا",
  "نورهان",
  "نوران",
  "هاجر",
  "شهد",
  "يمني",
  "تقي",
  "ضحي",
  "ريهام",
  "سهيله",
  "سلوي",
  "سوزان",
  "نجلاء",
  "دعاء",
  "ولاء",
  "هناء",
  "اسماء",
  "صفاء",
  "سناء",
  "وفاء",
  "اماني",
  "تهاني",
  "بوسي",
  "شيرين",
  "نيفين",
  "نانسي",
  "سالي",
  "كنزي",
  "ليان",
  "حلا",
  "لوجين",
  "لجين",
  "ايتن",
  "نسمه",
  "سميه",
  "خديجه",
  "عائشه",
  "حفصه",
  "اروي",
  "الين",
  "ميرا",
  "تالا",
  "ريماس",
  "حور",
  "شروق",
  "غدير",
  "سندس",
  "كوثر",
  "اسيل",
  "ريتاج",
  "دارين",
  "سيرين",
  "بسنت",
  "ناديه",
  "سهير",
  "نجوي",
  "سحر",
  "عبير",
  "امل",
  "انجي",
  "رشا",
  "هاله",
  "نهله",
  "سها",
  "صفا",
]);

const CLEAR_MALE_AR_NAMES = new Set<string>([
  "عمر",
  "احمد",
  "محمد",
  "محمود",
  "عبدالرحمن",
  "عبدالله",
  "يوسف",
  "مصطفي",
  "كريم",
  "علي",
  "خالد",
  "طارق",
  "ابراهيم",
  "حسام",
  "ياسين",
  "سيف",
  "زياد",
  "مازن",
  "رامي",
  "رامز",
  "فادي",
  "شادي",
  "تامر",
  "هاني",
  "مروان",
  "ادهم",
  "اياد",
  "امير",
  "بلال",
  "حسن",
  "حسين",
  "عمرو",
  "اسر",
  "ادم",
  "انس",
  "باسم",
  "وليد",
  "معتز",
  "شريف",
  "اشرف",
  "هشام",
  "وائل",
  "حمزه",
  "اسامه",
  "علاء",
  "بهاء",
  "ضياء",
  "يحيي",
  "زكريا",
  "ماجد",
  "سالم",
  "فيصل",
  "نايف",
  "بدر",
  "جاسر",
  "ريان",
  "عز",
  "مالك",
  "مهند",
  "نادر",
  "حاتم",
  "ايمن",
  "سمير",
  "عادل",
  "سعيد",
  "صلاح",
  "مصعب",
  "عبده",
  "طلحه",
  "عطيه",
  "جمعه",
  "سلامه",
  "موسي",
  "عيسي",
  "معاذ",
  "يزن",
  "تيم",
  "سليمان",
  "داود",
  "شهاب",
  "باهر",
  "فارس",
  "رائد",
  "عميد",
  "نقيب",
  "مينا",
  "جرجس",
  "بيشوي",
]);

const CLEAR_FEMALE_EN_NAMES = new Set<string>([
  "jana",
  "janna",
  "gana",
  "ganna",
  "jenny",
  "sara",
  "sarah",
  "mona",
  "noha",
  "suad",
  "soaad",
  "mariam",
  "maryam",
  "salma",
  "fatma",
  "fatima",
  "amira",
  "dina",
  "donia",
  "dunya",
  "yasmin",
  "yasmine",
  "jasmine",
  "hana",
  "hanna",
  "hannah",
  "habiba",
  "layla",
  "laila",
  "aya",
  "yara",
  "rawan",
  "rana",
  "menna",
  "reem",
  "mayar",
  "marwa",
  "esraa",
  "israa",
  "hoda",
  "shaimaa",
  "farah",
  "tasneem",
  "haneen",
  "hanin",
  "basmala",
  "omnia",
  "rania",
  "dalia",
  "eman",
  "iman",
  "samar",
  "heba",
  "ghada",
  "zeina",
  "farida",
  "talia",
  "lina",
  "karma",
  "lara",
  "sama",
  "kholoud",
  "mai",
  "maya",
  "nourhan",
  "noran",
  "nouran",
  "hagar",
  "shahd",
  "yomna",
  "reham",
  "sohaila",
  "salwa",
  "nesma",
  "nadia",
  "emily",
  "emma",
  "sophia",
  "olivia",
  "chloe",
  "judy",
  "joudy",
  "kenzy",
  "bassant",
  "basant",
  "arwa",
  "aisha",
  "khadija",
  "hala",
  "maha",
  "suha",
  "doaa",
  "walaa",
  "asmaa",
  "safaa",
  "sanaa",
  "wafaa",
  "amany",
  "amani",
  "shereen",
  "sherin",
  "nancy",
  "sally",
  "neveen",
]);

const CLEAR_MALE_EN_NAMES = new Set<string>([
  "omar",
  "ahmed",
  "ahmad",
  "mohamed",
  "mohammed",
  "muhammad",
  "mahmoud",
  "abdelrahman",
  "abdulrahman",
  "abdullah",
  "youssef",
  "yusuf",
  "mostafa",
  "mustafa",
  "kareem",
  "karim",
  "ali",
  "khaled",
  "khalid",
  "tarek",
  "tariq",
  "ibrahim",
  "hossam",
  "yassin",
  "yaseen",
  "seif",
  "ziad",
  "mazen",
  "ramy",
  "rami",
  "ramez",
  "fady",
  "fadi",
  "shady",
  "tamer",
  "hany",
  "marwan",
  "adham",
  "eyad",
  "iyad",
  "amir",
  "ameer",
  "bilal",
  "hassan",
  "hussein",
  "amr",
  "asser",
  "adam",
  "anas",
  "bassem",
  "walid",
  "waleed",
  "moataz",
  "sherif",
  "ashraf",
  "hisham",
  "wael",
  "hamza",
  "osama",
  "alaa",
  "bahaa",
  "yahia",
  "yahya",
  "maged",
  "majed",
  "salem",
  "faisal",
  "badr",
  "gasser",
  "rayan",
  "malek",
  "mohanad",
  "nader",
  "hatem",
  "ayman",
  "sameer",
  "samir",
  "adel",
  "salah",
  "john",
  "michael",
  "david",
  "daniel",
  "james",
  "moaz",
  "yazan",
  "mina",
  "yousef",
  "yousif",
  "mustapha",
  "mahmod",
]);

const EN_TO_AR_TTS_NAME: Record<string, string> = {
  sara: "سارة",
  sarah: "سارة",
  mona: "منى",
  jana: "جني",
  janna: "جني",
  gana: "جني",
  omar: "عمر",
  ahmed: "أحمد",
  ahmad: "أحمد",
  mohamed: "محمد",
  mohammed: "محمد",
  muhammad: "محمد",
  mahmoud: "محمود",
  youssef: "يوسف",
  yusuf: "يوسف",
  karim: "كريم",
  kareem: "كريم",
  mariam: "مريم",
  maryam: "مريم",
  salma: "سلمى",
  noran: "نوران",
  nouran: "نوران",
  suad: "سعاد",
  soaad: "سعاد",
  heba: "هبة",
  yasmine: "ياسمين",
  yasmin: "ياسمين",
  nour: "نور",
  noor: "نور",
  rahma: "رحمة",
  ali: "علي",
  hassan: "حسن",
  hussein: "حسين",
  khaled: "خالد",
  tarek: "طارق",
  mostafa: "مصطفى",
  mustafa: "مصطفى",
  ibrahim: "إبراهيم",
};

const AR_TO_EN_NAME: Record<string, string> = {
  نوران: "Noran",
  نورهان: "Nourhan",
  محمد: "Mohamed",
  محمود: "Mahmoud",
  احمد: "Ahmed",
  عمر: "Omar",
  كريم: "Karim",
  يوسف: "Youssef",
  ساره: "Sara",
  سارا: "Sara",
  مني: "Mona",
  جني: "Jana",
  جنا: "Jana",
  مريم: "Mariam",
  سلمي: "Salma",
  سعاد: "Suad",
  هبه: "Heba",
  ياسمين: "Yasmine",
  نور: "Nour",
  رحمه: "Rahma",
  علاء: "Alaa",
  علي: "Ali",
  حسن: "Hassan",
  حسين: "Hussein",
  خالد: "Khaled",
  طارق: "Tarek",
  مصطفي: "Mostafa",
  ابراهيم: "Ibrahim",
  فاطمه: "Fatma",
  اميره: "Amira",
  هدي: "Hoda",
  ندي: "Nada",
  دينا: "Dina",
  دنيا: "Donia",
  ملك: "Malak",
  علا: "Ola",
  يسري: "Yousry",
  اسراء: "Esraa",
  شيماء: "Shaimaa",
  ايه: "Aya",
  حنان: "Hanan",
  ايمان: "Iman",
  رانيا: "Rania",
  سمر: "Samar",
  سمير: "Samir",
  عادل: "Adel",
  سعيد: "Saeed",
  صلاح: "Salah",
};

function transliterateArabicWordToLatin(word: string): string {
  const charMap: Record<string, string> = {
    ا: "a",
    أ: "a",
    إ: "e",
    آ: "a",
    ب: "b",
    ت: "t",
    ث: "th",
    ج: "g",
    ح: "h",
    خ: "kh",
    د: "d",
    ذ: "z",
    ر: "r",
    ز: "z",
    س: "s",
    ش: "sh",
    ص: "s",
    ض: "d",
    ط: "t",
    ظ: "z",
    ع: "a",
    غ: "gh",
    ف: "f",
    ق: "q",
    ك: "k",
    ل: "l",
    م: "m",
    ن: "n",
    ه: "h",
    ة: "a",
    و: "o",
    ي: "y",
    ى: "a",
    ئ: "e",
    ؤ: "o",
    ء: "",
  };
  let out = "";
  const cleaned = word.replace(ARABIC_DIACRITICS_RE, "").replace(ARABIC_TATWEEL_RE, "");
  for (const ch of cleaned) {
    out += charMap[ch] ?? ch;
  }
  const normalized = out.trim();
  if (!normalized) return word;
  return normalized.charAt(0).toUpperCase() + normalized.slice(1);
}

function localizePersonToken(token: string, targetLang: Language): string {
  if (!token) return token;
  if (targetLang === "ar") {
    if (/[\u0600-\u06FF]/.test(token)) return token;
    return EN_TO_AR_TTS_NAME[token.toLowerCase()] ?? token;
  }
  if (!/[\u0600-\u06FF]/.test(token)) {
    return token.charAt(0).toUpperCase() + token.slice(1);
  }
  const norm = normalizeTitleMatchToken(token);
  return AR_TO_EN_NAME[norm] ?? transliterateArabicWordToLatin(token);
}

interface RawToken {
  raw: string;
  clean: string;
  hadDotOrSlash: boolean;
  hadAl: boolean;
  normNoAl: string;
}

function tokenizeNameInput(rawName: string): RawToken[] {
  const spaced = rawName
    .trim()
    // Separate compound slash/dot abbreviations attached to names like "د/منى", "م.أحمد", "أ.د/أحمد"
    .replace(/([./\\-])(?=[\u0600-\u06FFa-zA-Z])/g, "$1 ")
    .replace(/\s+/g, " ");
  if (!spaced) return [];

  const parts = spaced.split(" ").filter(Boolean);
  const tokens: RawToken[] = [];
  for (const part of parts) {
    const hadDotOrSlash = /[./\\-]/.test(part);
    const cleanedPunct = part.replace(/^[./\\-]+|[./\\-]+$/g, "");
    const normalized = normalizeTitleMatchToken(cleanedPunct);
    if (!normalized) continue;
    const { stripped, hadAl } = stripLeadingAl(normalized);
    tokens.push({
      raw: part,
      clean: cleanedPunct,
      hadDotOrSlash,
      hadAl,
      normNoAl: stripped,
    });
  }
  return tokens;
}

function inferFirstNameGender(firstName: string): DetectedGender {
  const norm = normalizeTitleMatchToken(firstName);
  if (!norm) return "unknown";

  if (AMBIGUOUS_GENDER_NAMES.has(norm)) {
    return "unknown";
  }

  if (/[\u0600-\u06FF]/.test(norm)) {
    if (CLEAR_FEMALE_AR_NAMES.has(norm)) return "female";
    if (CLEAR_MALE_AR_NAMES.has(norm)) return "male";
    if (norm.startsWith("عبد")) return "male";
    return "unknown";
  }

  if (CLEAR_FEMALE_EN_NAMES.has(norm)) return "female";
  if (CLEAR_MALE_EN_NAMES.has(norm)) return "male";
  return "unknown";
}

function resolveCallFormAr(
  spec: TitleSpec,
  gender: DetectedGender,
  firstNameForRespect?: string | null
): string | null {
  switch (spec.key) {
    case "eng":
      if (gender === "female") return "يا بشمهندسة";
      if (gender === "male") return "يا بشمهندس";
      return "يا هندسة";
    case "prof":
    case "dr":
    case "physician":
    case "pharmacist":
      if (gender === "female") return "يا دكتورة";
      if (gender === "male") return "يا دكتور";
      return null;
    case "mr":
    case "ms":
      if (gender === "female") return "يا ميس";
      if (gender === "male") return "يا مستر";
      return null;
    case "ustaz":
    case "teacher":
    case "lawyer":
      if (gender === "female") return "يا أستاذة";
      if (gender === "male") return "يا أستاذ";
      return null;
    case "counselor":
      if (gender === "female") return "يا مستشارة";
      if (gender === "male") return "يا مستشار";
      return null;
    case "judge":
    case "rank":
      return "يا فندم";
    case "sheikh":
      return gender === "female" ? "يا شيخة" : "يا شيخ";
    case "imam":
      return "يا إمام";
    case "father":
    case "pastor":
      return "يا أبونا";
    case "anba":
      return "يا أنبا";
    case "rev":
      return null;
    case "hajj": {
      if (gender === "unknown") return null;
      const base = gender === "female" ? "يا حاجة" : "يا حاج";
      return firstNameForRespect ? `${base} ${firstNameForRespect}` : base;
    }
    case "captain": {
      const base = "يا كابتن";
      return firstNameForRespect ? `${base} ${firstNameForRespect}` : base;
    }
    case "usta": {
      const base = "يا أسطى";
      return firstNameForRespect ? `${base} ${firstNameForRespect}` : base;
    }
    case "moallem": {
      if (gender === "unknown") return null;
      const base = gender === "female" ? "يا معلمة" : "يا معلم";
      return firstNameForRespect ? `${base} ${firstNameForRespect}` : base;
    }
    case "amm": {
      if (gender === "female") {
        return firstNameForRespect ? `يا ست ${firstNameForRespect}` : "يا ست الكل";
      }
      if (gender === "male") {
        return firstNameForRespect ? `يا عم ${firstNameForRespect}` : "يا عمنا";
      }
      return null;
    }
    case "sett": {
      if (gender === "male") {
        return firstNameForRespect ? `يا عم ${firstNameForRespect}` : "يا عمنا";
      }
      if (gender === "female") {
        return firstNameForRespect ? `يا ست ${firstNameForRespect}` : "يا ست الكل";
      }
      return null;
    }
    case "teta": {
      if (gender === "male") {
        return firstNameForRespect ? `يا جدو ${firstNameForRespect}` : "يا جدو";
      }
      if (gender === "female") {
        return firstNameForRespect ? `يا تيتة ${firstNameForRespect}` : "يا تيتة";
      }
      return null;
    }
    default:
      return null;
  }
}

function resolveRoleEmoji(params: {
  hasTitle: boolean;
  spec: TitleSpec | null;
  addressAr: string | null;
  gender: DetectedGender;
}): string {
  if (!params.hasTitle || !params.spec) {
    return "😊";
  }
  if (params.gender === "unknown" && !params.addressAr) {
    return "🌿";
  }
  if (params.spec.key === "prof") {
    return "🎓";
  }
  switch (params.spec.category) {
    case "engineering":
      return "⚙️";
    case "academic":
    case "medical":
      return "🩺";
    case "teaching":
    case "legal":
      return "📚";
    case "judiciary":
      return "⚖️";
    case "military_police":
      return "🎖️";
    case "religious":
      return "🌿";
    default:
      return "🌿";
  }
}

export function prepareTtsTextForGender(
  text: string,
  gender: DetectedGender
): string {
  if (!text) {
    return text;
  }

  // Section 6: NEVER include emoji in tts_text
  let out = text
    .replace(/\p{Extended_Pictographic}|\uFE0F|\u200D/gu, "")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\s+\n/g, "\n")
    .trim();

  if (gender === "unknown" || !/[\u0600-\u06FF]/.test(out)) {
    return out;
  }

  const endVowel = gender === "female" ? "\u0650" : "\u064E"; // ِ or َ
  const BOUNDARY_AFTER = "(?=$|[\\s،.!؟:؛()\\[\\]«»\"'\\-])";
  const BOUNDARY_BEFORE = "(^|[\\s،.!؟:؛()\\[\\]«»\"'\\-])";

  // 1. Mark second-person Egyptian words ending in ك (without double-marking already diacritized ك)
  const SECOND_PERSON_KAF_WORDS = [
    "ازيك",
    "إزيك",
    "معاك",
    "ليك",
    "عليك",
    "بيك",
    "فيك",
    "منك",
    "عنك",
    "عندك",
    "قدامك",
    "وراك",
    "حواليك",
    "تحتك",
    "فوقك",
    "جنبك",
    "بينك",
    "ايدك",
    "إيدك",
    "نفسك",
    "روحك",
    "عمرك",
    "يومك",
    "حضرتك",
    "عادتك",
    "مهمتك",
    "خطوتك",
    "سلسلتك",
    "هدفك",
    "تركيزك",
    "وقتك",
    "دماغك",
    "صحتك",
    "مجهودك",
    "انجازك",
    "إنجازك",
    "حياتك",
    "راحتك",
    "طاقتك",
    "اخبارك",
    "أخبارك",
    "ظروفك",
    "شغلك",
    "بيتك",
    "كلامك",
    "سؤالك",
    "ردك",
    "طلبك",
    "قرارك",
    "اختيارك",
    "مكانك",
    "بالك",
    "قلبك",
    "عقلك",
    "جسمك",
    "نومك",
    "اكلك",
    "أكلك",
    "شربك",
    "تمرينك",
    "مذاكرتك",
    "قرايتك",
    "صيامك",
    "صلاتك",
    "مزاجك",
    "رغبتك",
    "تعبك",
    "فرحتك",
    "نجاحك",
    "تقدمك",
    "مستواك",
    "اسمك",
    "دلعك",
    "صاحبك",
    "زميلك",
    "مدربك",
    "اهلك",
    "أهلك",
    "اولادك",
    "أولادك",
    "صحابك",
    "عشانك",
    "علشانك",
    "بسببك",
    "بدالك",
    "غيرك",
    "هساعدك",
    "اساعدك",
    "أساعدك",
    "هفكرك",
    "هشجعك",
    "هقولك",
    "هاقولك",
    "اقولك",
    "أقولك",
    "بقولك",
    "عاجبك",
    "عجبك",
    "يهمك",
    "يلزمك",
    "ينفعك",
    "يفيدك",
    "يريحك",
    "يطمنك",
    "يسعدك",
    "يخليك",
    "يوفقك",
    "يديك",
    "يحفظك",
    "نفسيتك",
    "تجربتك",
    "حالتك",
    "مشكلتك",
    "خطتك",
    "طريقتك",
    "قدرتك",
    "نيتك",
    "بدايتك",
    "نهايتك",
    "فكرتك",
    "نظرتك",
    "قعدتك",
    "صحيتك",
    "نومتك",
    "شغلتك",
    "سعادتك",
    "سيادتك",
    "فخامتك",
    "قداستك",
    "فضيلتك",
  ];

  const exactKafRe = new RegExp(
    `${BOUNDARY_BEFORE}([وف]?)(${SECOND_PERSON_KAF_WORDS.join("|")})[\\u064E\\u0650]?${BOUNDARY_AFTER}`,
    "g"
  );
  out = out.replace(exactKafRe, `$1$2$3${endVowel}`);

  // Also catch possessive feminine -تك endings >= 5 chars (excluding loanwords ending in تيك/تيك)
  out = out.replace(
    new RegExp(
      `${BOUNDARY_BEFORE}([\\u0621-\\u064A]{2,}[^ي]تك)[\\u064E\\u0650]?${BOUNDARY_AFTER}`,
      "g"
    ),
    (full, prefix: string, word: string) => {
      if (/(?:ستيك|تيك|تك)$/.test(word) && /(?:بلاست|اتومات|تكت|رومانت|ستيك|اوتومات)/.test(word)) {
        return full;
      }
      return `${prefix}${word}${endVowel}`;
    }
  );

  // 2. Ambiguous pronouns & verbs
  if (gender === "female") {
    out = out
      .replace(new RegExp(`${BOUNDARY_BEFORE}([وف]?)(?:إنت|انت|أنت)[\\u064E\\u0650]?${BOUNDARY_AFTER}`, "g"), "$1$2إنتِ")
      .replace(new RegExp(`${BOUNDARY_BEFORE}([وف]?)كنت[\\u064E\\u0650]?${BOUNDARY_AFTER}`, "g"), "$1$2كنتِ")
      .replace(new RegExp(`${BOUNDARY_BEFORE}شغالة${BOUNDARY_AFTER}`, "g"), "$1شغّالة")
      .replace(new RegExp(`${BOUNDARY_BEFORE}حابة${BOUNDARY_AFTER}`, "g"), "$1حابّة")
      .replace(new RegExp(`${BOUNDARY_BEFORE}تحبي${BOUNDARY_AFTER}`, "g"), "$1تحبّي");
  } else {
    out = out
      .replace(new RegExp(`${BOUNDARY_BEFORE}([وف]?)(?:إنت|انت|أنت)[\\u064E\\u0650]?${BOUNDARY_AFTER}`, "g"), "$1$2إنتَ")
      .replace(new RegExp(`${BOUNDARY_BEFORE}([وف]?)كنت[\\u064E\\u0650]?${BOUNDARY_AFTER}`, "g"), "$1$2كنتَ")
      .replace(new RegExp(`${BOUNDARY_BEFORE}شغال${BOUNDARY_AFTER}`, "g"), "$1شغّال")
      .replace(new RegExp(`${BOUNDARY_BEFORE}حابب?${BOUNDARY_AFTER}`, "g"), "$1حابّ")
      .replace(new RegExp(`${BOUNDARY_BEFORE}تحب${BOUNDARY_AFTER}`, "g"), "$1تحبّ");
  }

  return out;
}

export function analyzeUserNameAndTitle(params: {
  userName: string;
  userGender?: UserGenderPreference | DetectedGender | null;
  replyLanguage?: Language;
  userProfileText?: string;
  learnedFacts?: string[];
}): UserNameAnalysis {
  const rawInput = (params.userName || "").trim();
  const hasArabicInName = /[\u0600-\u06FF]/.test(rawInput);
  const replyLang: Language =
    params.replyLanguage ?? (hasArabicInName || !rawInput ? "ar" : "en");

  const tokens = tokenizeNameInput(rawInput);

  interface FoundTitle {
    startIdx: number;
    endIdx: number;
    raw: string;
    spec: TitleSpec;
  }

  const foundTitles: FoundTitle[] = [];
  const consumedIndices = new Set<number>();
  let ignoredHonorific: HonorificSpec | null = null;

  // Pass 1: Compound multi-token academic titles: "أستاذ دكتور" / "أ. د" / "ا.د"
  for (let i = 0; i < tokens.length; i++) {
    if (consumedIndices.has(i)) continue;
    const t0 = tokens[i];
    const t1 = tokens[i + 1];

    // Check compact "أ.د" or "ا.د" inside single token raw (e.g. "أ.د" or "أ.د.")
    const compactNormalized = normalizeTitleMatchToken(
      t0.raw.replace(/[./\\]/g, "")
    );
    if (
      (compactNormalized === "اد" || compactNormalized === "ا.د") &&
      t0.hadDotOrSlash &&
      tokens.length > 1
    ) {
      foundTitles.push({
        startIdx: i,
        endIdx: i,
        raw: t0.raw,
        spec: {
          key: "prof",
          category: "academic",
          priority: 7,
          standardArMale: "أستاذ دكتور",
          standardArFemale: "أستاذة دكتورة",
          standardEn: "Prof. Dr.",
          impliedGender: "unknown",
        },
      });
      consumedIndices.add(i);
      continue;
    }

    if (
      t1 &&
      (t0.normNoAl === "استاذ" ||
        t0.normNoAl === "استاذه" ||
        (t0.clean === "أ" && t0.hadDotOrSlash) ||
        (t0.clean === "ا" && t0.hadDotOrSlash)) &&
      (t1.normNoAl === "دكتور" ||
        t1.normNoAl === "دكتوره" ||
        (t1.normNoAl === "د" && (t1.hadDotOrSlash || t0.hadDotOrSlash)))
    ) {
      const isFem =
        t0.normNoAl === "استاذه" || t1.normNoAl === "دكتوره";
      foundTitles.push({
        startIdx: i,
        endIdx: i + 1,
        raw: `${t0.raw} ${t1.raw}`,
        spec: {
          key: "prof",
          category: "academic",
          priority: 7,
          standardArMale: "أستاذ دكتور",
          standardArFemale: "أستاذة دكتورة",
          standardEn: "Prof. Dr.",
          impliedGender: isFem
            ? "female"
            : t0.normNoAl === "استاذ" || t1.normNoAl === "دكتور"
            ? "male"
            : "unknown",
        },
      });
      consumedIndices.add(i);
      consumedIndices.add(i + 1);
    }
  }

  // Pass 2: Single-token titles & abbreviations & ignored honorifics
  for (let i = 0; i < tokens.length; i++) {
    if (consumedIndices.has(i)) continue;
    const tok = tokens[i];
    const hasOtherTokens = tokens.length > 1;

    // Check Arabic abbreviations ("م." "د." "أ." "م/" "د/" "أ/")
    if (ABBREV_SPECS[tok.normNoAl]) {
      const isAbbrevWithMarker = tok.hadDotOrSlash && hasOtherTokens;
      if (isAbbrevWithMarker) {
        foundTitles.push({
          startIdx: i,
          endIdx: i,
          raw: tok.raw,
          spec: ABBREV_SPECS[tok.normNoAl],
        });
        consumedIndices.add(i);
      }
      continue;
    }

    // Check full title dictionary
    const spec = TITLE_SPECS[tok.normNoAl];
    if (spec) {
      if (spec.needsMarkerWithFollowingName) {
        const hasMarker = tok.hadAl || tok.hadDotOrSlash;
        const hasFollowingName = i < tokens.length - 1;
        if (hasMarker && hasFollowingName) {
          foundTitles.push({
            startIdx: i,
            endIdx: i,
            raw: tok.raw,
            spec,
          });
          consumedIndices.add(i);
        }
        continue;
      }

      // Respect/professional words like "عم"/"ست"/"كابتن"/"معلم"/"اسطى" require a companion name token
      if (
        (spec.requiresAccompanyingName ||
          ["father", "pastor", "captain", "general", "major"].includes(
            tok.normNoAl
          )) &&
        !hasOtherTokens
      ) {
        continue;
      }

      foundTitles.push({
        startIdx: i,
        endIdx: i,
        raw: tok.raw,
        spec,
      });
      consumedIndices.add(i);
      continue;
    }

    // Check Section 2b ignored honorifics / nicknames
    const hon = IGNORED_HONORIFICS[tok.normNoAl];
    if (hon && hasOtherTokens) {
      if (!ignoredHonorific) {
        ignoredHonorific = hon;
      }
      consumedIndices.add(i);
    }
  }

  // Remaining name tokens (after stripping counted titles and ignored honorifics)
  let nameTokens = tokens.filter((_, idx) => !consumedIndices.has(idx));
  // If user put a lone 1-letter initial before a full name (e.g., "م أحمد"), prefer the actual given name
  if (
    nameTokens.length >= 2 &&
    nameTokens[0].clean.length === 1 &&
    !nameTokens[0].hadDotOrSlash
  ) {
    nameTokens = nameTokens.slice(1);
  }
  const hasActualNameToken = nameTokens.length > 0;
  const firstName =
    nameTokens[0]?.clean || tokens[0]?.clean || (replyLang === "ar" ? "صديقي" : "friend");

  // Select highest-priority title
  let primaryTitle: FoundTitle | null = null;
  if (foundTitles.length > 0) {
    const sorted = [...foundTitles].sort(
      (a, b) => b.spec.priority - a.spec.priority
    );
    primaryTitle = sorted[0];
  }

  // Gender and title correction resolution (Section 4):
  // 1. Explicit user_gender ("male" | "female")
  // 2. First name after title is CLEARLY MALE -> male (corrects feminine title to masculine)
  // 3. First name after title is CLEARLY FEMALE -> female (corrects masculine title to feminine)
  // 4. First name is ambiguous or missing -> title form decides:
  //    feminine title -> female; masculine Arabic title / Mr. -> male; neutral title (Eng./Dr./د./م.) -> unknown
  // 5. No title -> clearly gendered first name (or ignored honorific / profile clue); else unknown
  // Ranks (لواء، عقيد…) and religious roles have no feminine correction: keep them as typed.
  let gender: DetectedGender = "unknown";
  let genderSource: UserNameAnalysis["gender_source"] = "none";
  let titleCorrected = false;

  const firstNameGender: DetectedGender = hasActualNameToken
    ? inferFirstNameGender(firstName)
    : "unknown";
  const isNoCorrectionRole =
    primaryTitle?.spec.category === "military_police" ||
    primaryTitle?.spec.category === "religious";

  if (params.userGender === "male" || params.userGender === "female") {
    gender = params.userGender;
    genderSource = "provided";
  } else if (primaryTitle) {
    if (firstNameGender === "male") {
      gender = "male";
      genderSource = "first_name";
    } else if (firstNameGender === "female") {
      gender = "female";
      genderSource = "first_name";
    } else if (primaryTitle.spec.impliedGender === "female") {
      gender = "female";
      genderSource = "title";
    } else if (primaryTitle.spec.impliedGender === "male") {
      gender = "male";
      genderSource = "title";
    } else {
      const genderedSecondary = foundTitles.find(
        (t) =>
          t.spec.impliedGender === "female" || t.spec.impliedGender === "male"
      );
      if (genderedSecondary) {
        gender = genderedSecondary.spec.impliedGender;
        genderSource = "title";
      } else {
        gender = "unknown";
        genderSource = "none";
      }
    }
  } else if (firstNameGender !== "unknown") {
    gender = firstNameGender;
    genderSource = "first_name";
  } else if (ignoredHonorific && ignoredHonorific.impliedGender !== "unknown") {
    gender = ignoredHonorific.impliedGender;
    genderSource = "title";
  } else {
    const contextText = [
      params.userProfileText ?? "",
      ...(params.learnedFacts ?? []),
    ]
      .join(" ")
      .trim();
    if (contextText) {
      const femaleClue =
        /(?:^|\s)(?:أنا|انا)\s+(?:بنت|سيدة|امرأة|انسة|آنسة|طالبة|مهندسة|دكتورة|طبيبة|محاسبة|مدرسة|معلمة|موظفة|أم|ماما|حامل|عايزة|محتاجة|تعبانة|مبسوطة)(?=$|[\s.,،!؟:؛])|(?:^|\s)(?:زوجي|جوزي|أختك)(?=$|[\s.,،!؟:؛])|\bi am a (?:woman|girl|female|mom|mother|sister)\b|\bshe\/her\b/i;
      const maleClue =
        /(?:^|\s)(?:أنا|انا)\s+(?:ولد|شاب|راجل|رجل|طالب|مهندس|دكتور|طبيب|محاسب|مدرس|معلم|موظف|أب|بابا|عايز|محتاج|تعبان|مبسوط)(?=$|[\s.,،!؟:؛])|(?:^|\s)(?:زوجتي|مراتي|أخوك)(?=$|[\s.,،!؟:؛])|\bi am a (?:man|guy|boy|male|dad|father|brother)\b|\bhe\/him\b/i;
      if (femaleClue.test(contextText) && !maleClue.test(contextText)) {
        gender = "female";
        genderSource = "provided";
      } else if (maleClue.test(contextText) && !femaleClue.test(contextText)) {
        gender = "male";
        genderSource = "provided";
      }
    }
  }

  if (
    primaryTitle &&
    !isNoCorrectionRole &&
    ((primaryTitle.spec.impliedGender === "male" && gender === "female") ||
      (primaryTitle.spec.impliedGender === "female" && gender === "male"))
  ) {
    titleCorrected = true;
  }

  const otherTitles: string[] = [];
  if (foundTitles.length > 1) {
    const sorted = [...foundTitles].sort(
      (a, b) => b.spec.priority - a.spec.priority
    );
    for (let i = 1; i < sorted.length; i++) {
      const tSpec = sorted[i].spec;
      const tNoCorrection =
        tSpec.category === "military_police" || tSpec.category === "religious";
      const label = tNoCorrection
        ? tSpec.impliedGender === "female"
          ? tSpec.standardArFemale
          : tSpec.standardArMale
        : gender === "female"
        ? tSpec.standardArFemale
        : gender === "male"
        ? tSpec.standardArMale
        : tSpec.impliedGender === "female"
        ? tSpec.standardArFemale
        : tSpec.standardArMale;
      if (!otherTitles.includes(label)) {
        otherTitles.push(label);
      }
    }
  }

  const hasTitle = primaryTitle !== null;
  const isRespectTitle = primaryTitle?.spec.category === "respect";
  const formality: "formal" | "casual" = hasTitle ? "formal" : "casual";
  const useNameInReply = !hasTitle || isRespectTitle;

  const titleNormalized = primaryTitle
    ? isNoCorrectionRole
      ? primaryTitle.spec.impliedGender === "female"
        ? primaryTitle.spec.standardArFemale
        : primaryTitle.spec.standardArMale
      : gender === "female"
      ? primaryTitle.spec.standardArFemale
      : primaryTitle.spec.standardArMale
    : null;

  const respectFirstNameAr =
    isRespectTitle && hasActualNameToken
      ? localizePersonToken(firstName, "ar")
      : null;
  const respectFirstNameEn =
    isRespectTitle && hasActualNameToken
      ? localizePersonToken(firstName, "en")
      : null;

  const addressAr = primaryTitle
    ? resolveCallFormAr(
        primaryTitle.spec,
        isNoCorrectionRole && primaryTitle.spec.category === "religious"
          ? primaryTitle.spec.impliedGender
          : gender,
        respectFirstNameAr
      )
    : null;

  let addressEn: string | null = null;
  if (primaryTitle) {
    if (isRespectTitle) {
      const titleEnBase =
        gender === "female" && primaryTitle.spec.standardEnFemale
          ? primaryTitle.spec.standardEnFemale
          : primaryTitle.spec.standardEn;
      addressEn = respectFirstNameEn
        ? `${titleEnBase} ${respectFirstNameEn}`
        : titleEnBase;
    } else if (
      !isNoCorrectionRole &&
      (primaryTitle.spec.key === "mr" || primaryTitle.spec.key === "ms")
    ) {
      addressEn =
        gender === "male"
          ? "Mr."
          : gender === "female"
          ? primaryTitle.spec.impliedGender === "female"
            ? primaryTitle.spec.standardEn
            : "Ms."
          : primaryTitle.spec.standardEn;
    } else {
      addressEn = primaryTitle.spec.standardEn;
    }
  }

  const emoji = resolveRoleEmoji({
    hasTitle,
    spec: primaryTitle?.spec ?? null,
    addressAr,
    gender,
  });

  const secondPerson: UserNameAnalysis["second_person"] =
    replyLang === "en"
      ? "you"
      : hasTitle || gender === "unknown"
      ? "حضرتك"
      : gender === "female"
      ? "إنتي"
      : "إنت";

  // Build greeting_display (with role/casual emoji) & greeting_tts (emoji-free)
  let greetingTextBase = "";
  let greetingTtsBase = "";

  if (hasTitle) {
    if (gender === "unknown") {
      greetingTextBase = addressAr
        ? `أهلاً بحضرتك ${addressAr}`
        : "أهلاً بحضرتك";
      greetingTtsBase = greetingTextBase;
    } else if (isRespectTitle && addressAr) {
      greetingTextBase = `أهلاً بحضرتك ${addressAr}`;
      greetingTtsBase = greetingTextBase;
    } else if (addressAr) {
      greetingTextBase = `ازيك ${addressAr}`;
      greetingTtsBase = greetingTextBase;
    } else {
      greetingTextBase = "أهلاً بحضرتك";
      greetingTtsBase = greetingTextBase;
    }
  } else {
    const ttsName =
      EN_TO_AR_TTS_NAME[firstName.toLowerCase()] ?? firstName;
    if (gender === "unknown") {
      greetingTextBase = `أهلاً بحضرتك يا ${firstName}`;
      greetingTtsBase = `أهلاً بحضرتك يا ${ttsName}`;
    } else {
      greetingTextBase = `ازيك يا ${firstName}`;
      greetingTtsBase = `ازيك يا ${ttsName}`;
    }
  }

  const greetingDisplay = `${greetingTextBase} ${emoji}`;
  const greetingTts = prepareTtsTextForGender(greetingTtsBase, gender);

  let reason = "";
  if (hasTitle && primaryTitle) {
    if (isRespectTitle) {
      reason = titleCorrected
        ? `Corrected typed ${primaryTitle.spec.impliedGender} respect title ("${primaryTitle.raw}") to "${titleNormalized}" to match ${gender} gender (${genderSource}); addressing respectfully with title + first name.`
        : `Detected respect title (${titleNormalized}) with ${gender} gender (${genderSource}); addressing respectfully with title + first name.`;
    } else {
      reason = titleCorrected
        ? `Corrected typed ${primaryTitle.spec.impliedGender} title ("${primaryTitle.raw}") to "${titleNormalized}" to match ${gender} gender (${genderSource}); addressing formally by title only.`
        : `Detected ${primaryTitle.spec.category} title (${titleNormalized}) with ${gender} gender (${genderSource}); addressing formally by title only.`;
    }
  } else if (ignoredHonorific) {
    reason = `Ignored honorific "${ignoredHonorific.standard}" and fell back to casual first-name address ("${firstName}").`;
  } else {
    reason = `No formal title detected; addressing casually by first name ("${firstName}") with ${gender} gender.`;
  }

  return {
    has_title: hasTitle,
    title_raw: primaryTitle?.raw ?? null,
    title_normalized: titleNormalized,
    title_corrected: titleCorrected,
    title_category: primaryTitle?.spec.category ?? "none",
    ignored_honorific: ignoredHonorific?.standard ?? null,
    other_titles: otherTitles,
    gender,
    gender_source: genderSource,
    first_name: firstName,
    formality,
    use_name_in_reply: useNameInReply,
    address_ar: addressAr,
    address_en: addressEn,
    second_person: secondPerson,
    emoji,
    greeting_display: greetingDisplay,
    greeting_tts: greetingTts,
    reason,
  };
}

export function formatGreetingRecipient(
  userName: string,
  lang: Language,
  userGender?: UserGenderPreference | DetectedGender | null
): string {
  const analysis = analyzeUserNameAndTitle({
    userName,
    userGender,
    replyLanguage: lang,
  });

  if (analysis.has_title) {
    if (lang === "ar") {
      return analysis.address_ar ?? "حضرتك";
    }
    return analysis.address_en ?? "";
  }

  return analysis.first_name;
}

/**
 * Formats the user's profile/sidebar display name so corrected & localized titles
 * (e.g. "الحاج نوران" -> "الحاجة نوران" in Arabic, "Hajja Noran" in English) match resolved gender and language.
 */
export function formatUserDisplayName(params: {
  userName: string;
  lang: Language;
  userGender?: UserGenderPreference | DetectedGender | null;
  userProfileText?: string;
  learnedFacts?: string[];
}): string {
  const raw = (params.userName || "").trim();
  if (!raw) return params.userName;

  const analysis = analyzeUserNameAndTitle({
    userName: raw,
    userGender: params.userGender,
    replyLanguage: params.lang,
    userProfileText: params.userProfileText,
    learnedFacts: params.learnedFacts,
  });

  if (!analysis.has_title) {
    return params.userName;
  }

  const tokens = tokenizeNameInput(raw);
  const nameTokens: string[] = [];
  for (const tok of tokens) {
    const compact = normalizeTitleMatchToken(tok.raw.replace(/[./\\]/g, ""));
    if (compact === "اد" && tok.hadDotOrSlash && tokens.length > 1) continue;
    if (ABBREV_SPECS[tok.normNoAl] && tok.hadDotOrSlash && tokens.length > 1) continue;
    const spec = TITLE_SPECS[tok.normNoAl];
    if (spec) {
      if (
        spec.needsMarkerWithFollowingName &&
        !(tok.hadAl || tok.hadDotOrSlash)
      ) {
        nameTokens.push(tok.clean);
      } else if (spec.requiresAccompanyingName && tokens.length <= 1) {
        nameTokens.push(tok.clean);
      }
      continue;
    }
    if (IGNORED_HONORIFICS[tok.normNoAl] && tokens.length > 1) continue;
    nameTokens.push(tok.clean);
  }

  const localizedNames = nameTokens.map((part) =>
    localizePersonToken(part, params.lang)
  );

  if (params.lang === "ar") {
    return [analysis.title_normalized, ...localizedNames]
      .filter(Boolean)
      .join(" ");
  }

  const enTitle =
    analysis.title_category === "respect"
      ? analysis.address_en?.split(" ")[0] ?? analysis.title_normalized
      : analysis.address_en;
  return [enTitle, ...localizedNames].filter(Boolean).join(" ");
}
