// Flags are bundled only for destinations in the public directory. CMS artwork has priority.
const countryCodes: Record<string, string> = {
  "اسپانیا": "ES", "اسلوونی": "SI", "ایتالیا": "IT", "ایران": "IR", "پرتغال": "PT",
  "تایلند": "TH", "ترکیه": "TR", "چک": "CZ", "جمهوری چک": "CZ", "چین": "CN",
  "روسیه": "RU", "سنگاپور": "SG", "سوئیس": "CH", "عراق": "IQ", "عمان": "OM",
  "فرانسه": "FR", "گرجستان": "GE", "لهستان": "PL", "مالزی": "MY", "ویتنام": "VN", "یونان": "GR",
};

export function countryFlag(name: string, image?: string) {
  const code = countryCodes[name.trim()];
  return image || (code ? `/flags/${code}.svg` : "");
}
