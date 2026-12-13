export const hotelSamples = [
  { name: "Marmara Vista Hotel", city: "استانبول", country: "ترکیه", stars: 5, rating: "۸٫۹", feature: "نزدیک ساحل و مرکز شهر", price: "از ۱۸٬۹۰۰٬۰۰۰ تومان" },
  { name: "Lagoon Palm Resort", city: "پوکت", country: "تایلند", stars: 5, rating: "۹٫۱", feature: "اقامت ساحلی با صبحانه", price: "از ۲۶٬۴۰۰٬۰۰۰ تومان" },
  { name: "Central Avenue Suites", city: "دبی", country: "امارات", stars: 4, rating: "۸٫۷", feature: "دسترسی سریع به مترو", price: "از ۲۱٬۸۰۰٬۰۰۰ تومان" },
  { name: "Bosporus Urban Stay", city: "استانبول", country: "ترکیه", stars: 4, rating: "۸٫۵", feature: "مناسب سفرهای شهری", price: "از ۱۵٬۶۰۰٬۰۰۰ تومان" }
] as const;

export const travelServices = [
  { icon: "✈", title: "پرواز بین‌المللی", description: "مقایسه مسیر، زمان و بار مجاز پیش از انتخاب.", href: "/flights" },
  { icon: "▣", title: "رزرو هتل", description: "فیلتر بر اساس مقصد، ستاره و امتیاز مهمان‌ها.", href: "/hotels" },
  { icon: "◈", title: "ویزای گردشگری", description: "چک‌لیست مدارک و پیگیری مرحله‌به‌مرحله درخواست.", href: "/services?type=visa" },
  { icon: "⌁", title: "ترانسفر و بیمه", description: "خدمات تکمیلی سفر در یک خلاصهٔ روشن.", href: "/services?type=travel" }
] as const;

export const travelArticles = [
  { category: "راهنمای انتخاب", title: "چطور یک پکیج سفر کامل را مقایسه کنیم؟", readTime: "۶ دقیقه", href: "/guide" },
  { category: "مدیریت هزینه", title: "بودجهٔ واقعی سفر فقط قیمت تور نیست", readTime: "۵ دقیقه", href: "/installments" },
  { category: "پیش از سفر", title: "چک‌لیست مدارک و کارهای ضروری", readTime: "۸ دقیقه", href: "/guide" }
] as const;

export const flightSamples = [
  { from: "تهران", to: "استانبول", code: "IKA → IST", duration: "۳ ساعت و ۲۰ دقیقه", baggage: "۳۰ کیلوگرم", price: "از ۲۴٬۸۰۰٬۰۰۰ تومان" },
  { from: "تهران", to: "دبی", code: "IKA → DXB", duration: "۲ ساعت و ۱۰ دقیقه", baggage: "۲۵ کیلوگرم", price: "از ۱۸٬۹۰۰٬۰۰۰ تومان" },
  { from: "تهران", to: "بانکوک", code: "IKA → BKK", duration: "با یک توقف", baggage: "۳۰ کیلوگرم", price: "از ۴۹٬۷۰۰٬۰۰۰ تومان" }
] as const;
