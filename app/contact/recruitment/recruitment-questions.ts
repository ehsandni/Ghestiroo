export type Question = {
  key: string;
  label: string;
  options?: readonly string[];
  type?: "number" | "tel" | "textarea";
  max?: number;
};

const yesNo = ["بله", "خیر"];
const levels = ["ضعیف", "متوسط", "خوب", "عالی"];
export const computerSkills = ["Windows", "Word", "Excel", "Access", "Internet", "PowerPoint", "تایپ سریع"];

export const personal: Question[] = [
  { key: "father", label: "نام پدر" },
  { key: "birthCertificate", label: "شماره شناسنامه" },
  { key: "birthDate", label: "تاریخ تولد" },
  { key: "nationalId", label: "کد ملی" },
  { key: "birthplace", label: "محل تولد" },
  { key: "issuePlace", label: "محل صدور شناسنامه" },
  { key: "religion", label: "دین و مذهب" },
  { key: "marital", label: "وضعیت تأهل", options: ["مجرد", "متأهل"] },
  { key: "children", label: "تعداد فرزندان", type: "number", max: 99 },
  { key: "landline", label: "شماره تماس ثابت", type: "tel" },
  { key: "address", label: "آدرس محل سکونت", type: "textarea" },
];

export const military: Question[] = [
  { key: "military", label: "وضعیت خدمت نظام وظیفه (آقایان)", options: ["انجام داده", "معاف از خدمت", "سایر"] },
  { key: "exemption", label: "نوع و علت معافیت" },
];

const questions = (fields: Record<string, string>): Question[] =>
  Object.entries(fields).map(([key, label]) => ({ key, label }));

export const history = {
  education: questions({ degree: "مدرک تحصیلی", major: "رشته تحصیلی", grade: "معدل کل", start: "تاریخ شروع", end: "تاریخ پایان", institute: "نام مؤسسه آموزشی", location: "شهر و کشور" }),
  employment: questions({ employer: "نام شرکت یا سازمان", role: "سمت یا شغل", duration: "مدت سابقه", start: "تاریخ شروع", end: "تاریخ پایان", pay: "آخرین حقوق و مزایا (ریال)", departure: "علت ترک کار" }),
  training: questions({ course: "نام دوره آموزشی", institute: "نام مؤسسه آموزشی", duration: "مدت دوره", start: "تاریخ شروع", end: "تاریخ پایان", notes: "توضیحات" }),
};

const proficiency = questions({ reading: "خواندن", writing: "نوشتن", speaking: "مکالمه" }).map(field => ({ ...field, options: levels }));
export const languages = {
  english: proficiency,
  otherLanguage: [{ key: "language", label: "نام زبان" }, ...proficiency],
};

export const selfScores = questions({
  organization: "نظم در انجام وظایف", speed: "سرعت انجام وظایف", perseverance: "تلاش و پشتکار",
  negotiation: "قدرت مذاکره", patience: "صبر و شکیبایی", planning: "برنامه‌ریزی امور",
  creativity: "خلاقیت", punctuality: "وقت‌شناسی", teamwork: "کار گروهی و تیمی", precision: "دقت و ریزبینی",
}).map(field => ({ ...field, type: "number", max: 100 }) satisfies Question);

export const abilities: Question[] = [
  { key: "abilities", label: "مهارت‌ها و توانایی‌ها", type: "textarea" },
  { key: "interests", label: "علایق شغلی", type: "textarea" },
];

export const cooperation: Question[] = [
  { key: "workMode", label: "نحوه همکاری", options: ["تمام‌وقت", "پاره‌وقت", "همکاری خارج از مرکز (کارگاه)"] },
  { key: "partTimeHours", label: "روزها و ساعات همکاری پاره‌وقت" },
  { key: "insured", label: "سابقه پرداخت حق بیمه دارید؟", options: yesNo },
  { key: "insuranceYears", label: "تعداد سال‌های سابقه بیمه", type: "number", max: 99 },
  { key: "working", label: "آیا اکنون مشغول به کار هستید؟", options: yesNo },
  { key: "currentEmployer", label: "نام شرکت محل کار فعلی" },
  { key: "guarantee", label: "امکان ارائه ضمانت معتبر در زمان قرارداد را دارید؟", options: yesNo },
  { key: "guaranteeType", label: "نوع ضمانت", options: ["سفته", "چک"] },
  { key: "expectedPay", label: "حداقل حقوق و مزایای ماهانه مورد انتظار (ریال)" },
];

const historyLabels: Record<string, string> = { education: "تحصیلات", employment: "سابقه شغلی", training: "دوره آموزشی" };

export const questionnaireLabels = Object.fromEntries<string>([
  ...[...personal, ...military, ...selfScores, ...abilities, ...cooperation].map(field => [field.key, field.label] as const),
  ["computerOther", "سایر مهارت‌های کامپیوتری"], ["computerSkills", "آشنایی با کامپیوتر"],
  ["insuranceNumber", "شماره بیمه"],
  ["smoking", "آیا سیگار می‌کشید؟"],
  ["criminalHistory", "آیا سابقه کیفری دارید؟"],
  ["criminalNotes", "توضیح سابقه کیفری"],
  ["declaration", "تأیید صحت اطلاعات"], ["signedDate", "تاریخ تأیید"], ["relocation", "آمادگی انتقال یا مأموریت"], ["guarantor", "نام و نسبت ضامن"],
  ...Object.entries(languages).flatMap(([group, fields]) => fields.map((field): [string, string] => [
    `${group}.${field.key}`, `${group === "english" ? "انگلیسی" : "زبان دیگر"} · ${field.label}`,
  ])),
  ...Object.entries(history).flatMap(([group, fields]) =>
    Array.from({ length: group === "training" ? 4 : 5 }, (_, row) => fields.map((field): [string, string] => [
      `${group}.${row}.${field.key}`, `${historyLabels[group]} ${row + 1} · ${field.label}`,
    ])).flat(),
  ),
]);
