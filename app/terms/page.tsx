import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { TermsNavigation } from "./terms-navigation";
import styles from "./terms.module.css";

export const metadata: Metadata = {
  title: "شرایط استفاده",
  description: "شرایط استفاده از قسطی روو؛ راهنمای شفاف اطلاعات سفر، قیمت و اقساط، رزرو، لغو، مدارک و حقوق کاربران در نسخهٔ فعلی سایت."
};

type IconName = "document" | "wallet" | "compass" | "arrow" | "check" | "info";

function Icon({ name, className }: { name: IconName; className?: string }) {
  const paths: Record<IconName, ReactNode> = {
    document: <><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" /><path d="M14 3v6h6M8 13h8M8 17h5" /></>,
    wallet: <><path d="M20 8V5a2 2 0 0 0-2-2H6a3 3 0 0 0 0 6h14v11H6a3 3 0 0 1-3-3V6" /><path d="M20 12h-5v5h5M16 14.5h.01" /></>,
    compass: <><circle cx="12" cy="12" r="9" /><path d="m16 8-2.5 5.5L8 16l2.5-5.5z" /></>,
    arrow: <path d="M19 12H5m6-6-6 6 6 6" />,
    check: <path d="m5 12 4 4L19 6" />,
    info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7h.01" /></>
  };
  return <svg aria-hidden="true" className={className} width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>;
}

const sections: { id: string; headingId?: string; title: string; content: ReactNode }[] = [
  {
    id: "scope", title: "دربارهٔ این شرایط",
    content: <>
      <p>قسطی روو برای کشف و مقایسهٔ خدمات سفر و آشنایی با روش‌های پرداخت طراحی شده است. این صفحه چارچوب استفاده از سایت و نکاتی را توضیح می‌دهد که برای انتخاب آگاهانهٔ سفر باید بدانید.</p>
      <p>منظور از «کاربر»، بازدیدکننده یا دارندهٔ حساب در سایت و منظور از «تأمین‌کننده»، ارائه‌دهندهٔ مشخص خدماتی مانند پرواز، هتل، تور یا خدمات مالی است. نقش و مشخصات هر ارائه‌دهنده باید در پیشنهاد واقعی همان خدمت روشن باشد.</p>
      <p>این شرایط عمومی، قرارداد خرید یک سفر مشخص نیست. صرف بازدید از سایت، ساخت حساب یا استفاده از ابزارهای برآورد، به‌معنای قبول یک قرارداد مالی یا ایجاد تعهد پرداخت نیست.</p>
    </>
  },
  {
    id: "current-services", title: "وضعیت فعلی خدمات",
    content: <>
      <p>نسخهٔ فعلی قسطی روو برای آشنایی با خدمات و تجربهٔ انتخاب سفر ارائه شده است. کاتالوگ تور، هتل، پرواز، قیمت‌ها و برنامه‌های پرداخت، نمونه‌اند و به موجودی زندهٔ خدمات سفر متصل نیستند.</p>
      <ul>
        <li>رزرو قطعی، صدور بلیت یا واچر و دریافت وجه بابت سفر در این نسخه فعال نیست.</li>
        <li>نتیجهٔ جست‌وجو، ظرفیت، مبلغ یا وضعیت نمایشی در حساب کاربری، سند رزرو یا پرداخت نیست.</li>
        <li>انتخاب پکیج، ثبت اطلاعات یا استفاده از محاسبه‌گر، ظرفیت نگه نمی‌دارد و اعتبار مالی ایجاد نمی‌کند.</li>
      </ul>
      <div className={styles.note}><Icon name="info" /><p>تا زمان فعال‌شدن خرید واقعی و اعلام شرایط آن، بر اساس مبالغ یا اطلاعات نمونهٔ سایت وجهی واریز نکنید.</p></div>
    </>
  },
  {
    id: "travel-details", title: "اطلاعات سفر و خدمات",
    content: <>
      <p>تصاویر و توضیحات فعلی برای معرفی مقصد و ساختار پکیج هستند؛ نمایش آن‌ها، تأیید موجودی یا تضمین ارائهٔ همان اتاق، پرواز یا برنامه نیست. در پیشنهاد واقعی، خدمات مشمول و موارد خارج از قیمت باید جداگانه مشخص شوند.</p>
      <ul>
        <li><strong>تور:</strong> مبدأ و مقصد، تاریخ و مدت سفر، برنامهٔ گشت، ترانسفر، راهنما و خدمات اختیاری.</li>
        <li><strong>پرواز:</strong> شرکت هواپیمایی، مسیر و توقف‌ها، کلاس و نوع بلیت، بار مجاز و ضوابط تغییر.</li>
        <li><strong>اقامت:</strong> نام هتل، نوع اتاق و تخت، تعداد مهمان، وعده‌های غذایی و زمان ورود و خروج.</li>
        <li><strong>خدمات تکمیلی:</strong> شمول یا عدم شمول ویزا، بیمه، عوارض، هزینه‌های محلی و خدمات ویژه.</li>
      </ul>
      <p>نیازهایی مانند دسترس‌پذیری، تخت کودک، رژیم غذایی یا اتاق خاص باید پیش از خرید اعلام و امکان ارائهٔ آن‌ها تأیید شود.</p>
    </>
  },
  {
    id: "pricing", title: "قیمت و هزینهٔ نهایی",
    content: <>
      <p>مبالغ فعلی، قیمت فروش قطعی نیستند. قیمت واقعی به تاریخ سفر، تعداد و سن مسافران، نوع اتاق، موجودی پرواز، خدمات انتخابی و شرایط پیشنهاد وابسته است.</p>
      <p>پیش از هر پرداخت واقعی باید قیمت کل، واحد پول، هزینه‌های مشمول و جداگانه، مدت اعتبار پیشنهاد و مشخصات تأمین‌کننده معلوم باشد. در مبلغ ارزی، مبنای تبدیل و زمان محاسبه نیز باید روشن شود. تومان و ریال را یکسان در نظر نگیرید.</p>
      <p>اگر مبلغ یا شرح خدمات مبهم یا ناسازگار بود، پیش از پرداخت توضیح و پیشنهاد اصلاح‌شده بگیرید. نمایش یک مبلغ یا عبارت «از» به‌تنهایی، قیمت نهایی سفر شما را تعیین نمی‌کند.</p>
    </>
  },
  {
    id: "installments", title: "پرداخت اقساطی و تعهد مالی",
    content: <>
      <p>پرداخت اقساطی یکی از روش‌های پرداخت هزینهٔ سفر است. طرح‌ها و محاسبات فعلی صرفاً نمونه‌اند؛ تأیید اعتبار، اعطای تسهیلات یا پیشنهاد مالی قطعی محسوب نمی‌شوند.</p>
      <p>برای بررسی یک طرح واقعی، این اطلاعات را به‌ترتیب و در کنار هم بخوانید:</p>
      <ol className={styles.paymentOrder}>
        {["قیمت کل سفر", "پیش‌پرداخت", "مبلغ باقی‌مانده", "تعداد پرداخت‌ها", "مبلغ هر قسط", "کل مبلغ قابل پرداخت"].map((label, index) => <li key={label}><span aria-hidden="true">{new Intl.NumberFormat("fa-IR").format(index + 1)}</span>{label}</li>)}
      </ol>
      <p>تاریخ سررسیدها، کارمزد یا هزینهٔ تأمین مالی، شرایط اعتبارسنجی، مدارک یا تضمین‌ها، تسویهٔ زودتر از موعد و پیامد تأخیر نیز باید پیش از توافق مشخص شوند. هیچ نرخ ثابت، تضمین پذیرش یا شرط «بدون ضامن» برای همهٔ کاربران از این صفحه قابل برداشت نیست.</p>
      <div className={styles.pullQuote}>مبلغ ماهانه، تمام هزینهٔ سفر نیست؛ مجموع پیش‌پرداخت، اقساط و هزینه‌های اعلام‌شده را بررسی کنید.</div>
    </>
  },
  {
    id: "booking", headingId: "reservation-payment", title: "درخواست و تأیید رزرو",
    content: <>
      <p>در نسخهٔ فعلی، دنبال‌کردن مسیرهای سایت یا ایجاد حساب، سفارش سفر ایجاد نمی‌کند. در صورت راه‌اندازی فروش، باید تفاوت میان درخواست اولیه، بررسی موجودی و رزرو تأییدشده به‌روشنی اعلام شود.</p>
      <p>پیش از نهایی‌شدن خرید، مشخصات مسافران، شرح خدمات، قیمت و شرایط پرداخت و لغو باید قابل بررسی باشند. تأییدیهٔ معتبر رزرو نیز باید شامل شناسهٔ سفارش، خدمات تأییدشده و مشخصات ارائه‌دهنده باشد؛ رسید پرداخت به‌تنهایی جای بلیت، واچر یا تأیید خدمات را نمی‌گیرد.</p>
      <p>فقط از روش پرداختی استفاده کنید که برای همان سفارش به‌صورت رسمی اعلام شده و به دریافت رسید قابل پیگیری منتهی می‌شود.</p>
    </>
  },
  {
    id: "cancellation", title: "تغییر، لغو و بازپرداخت",
    content: <>
      <p>اکنون رزرو و دریافت وجه سفر فعال نیست؛ بنابراین فرایند عملیاتی لغو و بازپرداخت نیز در سایت وجود ندارد. برای خرید واقعی، شرایط همان بلیت، هتل، تور و طرح پرداخت، همراه با حقوق قانونی کاربر باید بررسی شود.</p>
      <ul>
        <li>امکان و هزینهٔ تغییر تاریخ، نام مسافر، مسیر یا نوع اتاق باید پیش از خرید معلوم باشد.</li>
        <li>جدول هزینهٔ لغو، مهلت درخواست، وضعیت عدم حضور و خدمات غیرقابل‌استرداد باید صریح اعلام شوند.</li>
        <li>مبلغ قابل بازگشت، کسورات مستند، روش و زمان بازپرداخت باید برای درخواست مشخص روشن شوند.</li>
        <li>در سفر اقساطی، اثر لغو بر پیش‌پرداخت، اقساط پرداخت‌شده و تعهدهای باقی‌مانده باید جداگانه تعیین شود؛ توقف خودکار اقساط را فرض نکنید.</li>
      </ul>
      <p>یک درصد جریمه یا مهلت ثابت را نمی‌توان به همهٔ خدمات تعمیم داد. شرایط اختصاصی نیز نباید حقوق قانونی قابل‌اعمال مصرف‌کننده را سلب کنند.</p>
    </>
  },
  {
    id: "documents", title: "مدارک، ویزا و الزامات سفر",
    content: <>
      <p>نام و مشخصات هر مسافر باید با مدرک معتبر او یکسان باشد. اعتبار گذرنامه، شرایط ویزا و ترانزیت، مجوزهای لازم برای همراهان و ضوابط ورود به مقصد را متناسب با تابعیت و مسیر سفر، از مراجع رسمی مربوط بررسی کنید.</p>
      <p>نمایش تور یا خدمات ویزا، تضمین صدور ویزا یا اجازهٔ ورود نیست؛ تصمیم نهایی با مراجع صلاحیت‌دار است. در صورت ارائهٔ خدمات ویزا، دامنهٔ خدمت، مدارک، هزینه‌ها و شرایط عدم صدور باید در پیشنهاد آن مشخص شود.</p>
      <p>سقف و استثناهای بیمه، پوشش درمانی و روش استفاده از آن را از متن بیمه‌نامه بررسی کنید. ضوابط سفر ممکن است تغییر کنند؛ اطلاعات لازم را نزدیک به زمان حرکت نیز دوباره بررسی کنید.</p>
    </>
  },
  {
    id: "account-privacy", title: "حساب کاربری و حریم خصوصی",
    content: <>
      <p>اطلاعات حساب را صحیح وارد کنید و دسترسی به رمز و کدهای ورود را در اختیار دیگران نگذارید. اگر برای شخص دیگری اقدام می‌کنید، باید اجازهٔ او را داشته باشید و مشخصاتش را با دقت بررسی کنید.</p>
      <p>رمز، کد ورود، اطلاعات کامل کارت بانکی یا تصویر مدارک هویتی را در بخش‌های عمومی و فرم‌های نامرتبط وارد نکنید. در نسخهٔ فعلی، برای مرور و مقایسهٔ نمونه‌های سفر نیازی به ارسال مدارک سفر نیست.</p>
      <p>شرح هدف جمع‌آوری داده، مدت نگهداری، دریافت‌کنندگان و روش پیگیری حقوق مرتبط با داده باید در سیاست حریم خصوصی و هنگام دریافت اطلاعات روشن باشد. صفحهٔ فعلی <Link href="/privacy">حریم خصوصی</Link> هنوز توضیحات مقدماتی دارد؛ پیش از ارائهٔ اطلاعات حساس، از روشن‌بودن شرایط پردازش آن مطمئن شوید.</p>
    </>
  },
  {
    id: "responsible-use", title: "استفادهٔ مجاز و حقوق محتوا",
    content: <>
      <p>از سایت در چارچوب امکانات اعلام‌شده و با رعایت حقوق دیگران استفاده کنید. دسترسی بدون اجازه به حساب یا اطلاعات دیگران، ایجاد اختلال، ارسال فایل مخرب، جعل هویت و استفادهٔ متقلبانه از خدمات مجاز نیست.</p>
      <p>حقوق نام و نشان قسطی روو و محتوای متعلق به آن محفوظ است؛ محتوای متعلق به اشخاص دیگر نیز تابع حقوق صاحبان آن است. استفادهٔ تجاری یا بازنشر محتوا باید با رعایت مجوز مربوط انجام شود. قیمت‌ها و تصاویر نمونه را به‌عنوان پیشنهاد فروش تأییدشده بازنشر نکنید.</p>
    </>
  },
  {
    id: "responsibilities", title: "مسئولیت‌ها و پیگیری اختلاف",
    content: <>
      <p>در هر خرید واقعی، هویت طرف قرارداد و مسئولیت ارائه‌دهندگان سفر و خدمات مالی باید مشخص باشد. مسئولیت کاربر در ارائهٔ اطلاعات صحیح، مسئولیت قانونی ارائه‌دهنده نسبت به خدمت یا تقصیر خود را از بین نمی‌برد.</p>
      <p>اختلال فنی سایت، تغییر برنامهٔ پرواز یا رویدادهای خارج از کنترل باید بر اساس وضعیت واقعی، قرارداد مربوط و قوانین قابل‌اعمال بررسی شوند. این صفحه معافیت کلی از مسئولیت یا صرف‌نظرکردن کاربر از حقوق قانونی‌اش ایجاد نمی‌کند.</p>
      <p>برای پیگیری یک خرید واقعی، شرح مسئله، شناسهٔ سفارش، تاریخ و رسیدهای مرتبط را نگه دارید و از راه ارتباطی رسمیِ اعلام‌شده در قرارداد اقدام کنید. شمارهٔ فعلی صفحهٔ تماس نمونه است و مسیر عملیاتی ثبت شکایت خرید محسوب نمی‌شود. پیگیری از ارائه‌دهنده، مانع مراجعه به مراجع قانونی صالح نیست.</p>
    </>
  },
  {
    id: "updates", title: "نسخه و به‌روزرسانی شرایط",
    content: <>
      <p>تاریخ درج‌شده در ابتدای صفحه، زمان آخرین بازبینی این متن است. با تغییر امکانات یا آغاز ارائهٔ خدمات واقعی، شرایط مرتبط باید متناسب با همان خدمات منتشر شوند.</p>
      <p>پیش از استفاده از قابلیت تازه یا خرید، نسخهٔ مرتبط را مطالعه و شرایط و تأییدیه‌های سفارش را نگهداری کنید. ویرایش این صفحه به‌تنهایی به‌معنای تغییر شرایط یک قرارداد قبلاً منعقدشده نیست.</p>
      <p>این متن برای وضعیت فعلی سایت تنظیم شده است. شرایط فروش عملیاتی، مشخصات حقوقی ارائه‌دهنده و سیاست‌های اختصاصی هر خدمت باید پیش از شروع فروش تکمیل و تأیید شوند.</p>
    </>
  }
];

const questions = [
  { question: "آیا با انتخاب تور یا ساخت حساب، رزرو انجام می‌شود؟", answer: "خیر. رزرو واقعی در نسخهٔ فعلی فعال نیست. مشاهدهٔ پکیج، ساخت حساب و وضعیت‌های نمایشی، ظرفیت نگه نمی‌دارند و سند خرید محسوب نمی‌شوند." },
  { question: "آیا مبلغ محاسبه‌گر اقساط قطعی است؟", answer: "خیر. خروجی محاسبه‌گر نمونه است و تعهد مالی ایجاد نمی‌کند. در طرح واقعی، قیمت کل، پیش‌پرداخت، تعداد و مبلغ اقساط، سررسیدها، هزینه‌های اضافی و مجموع پرداخت باید مشخص باشند." },
  { question: "هزینهٔ لغو سفر و زمان بازپرداخت چقدر است؟", answer: "نرخ یا مهلت عمومی تأییدشده‌ای برای همهٔ خدمات وجود ندارد. این موارد باید پیش از خرید واقعی و برای همان خدمت، با رعایت حقوق قانونی کاربر اعلام شوند. در نسخهٔ فعلی پرداخت سفر انجام نمی‌شود." },
  { question: "آیا وجود یک تور به‌معنای تضمین ویزاست؟", answer: "خیر. معرفی تور یا خدمات ویزا، تضمین صدور ویزا یا اجازهٔ ورود نیست. شرایط مدارک و ورود را از مراجع رسمی مقصد و کشورهای ترانزیت بررسی کنید." }
];

export default function TermsPage() {
  return (
    <div className={styles.page} id="terms-top">
      <div className={styles.container}>
        <nav className={styles.breadcrumb} aria-label="مسیر صفحه">
          <Link href="/home">خانه</Link><span aria-hidden="true">/</span><span aria-current="page">شرایط استفاده</span>
        </nav>
        <header className={styles.hero}>
          <div className={styles.heroCopy}>
            <span className={styles.eyebrow}><span />همراهِ یک انتخاب آگاهانه</span>
            <h1>شرایط استفاده<br />از <span>قسطی روو</span></h1>
            <p className={styles.heroLead}>سفر خوب، از شفافیت شروع می‌شود.</p>
            <p className={styles.heroDescription}>هر آنچه دربارهٔ استفاده از سایت، هزینه‌های سفر و شرایط پرداخت باید بدانید؛ روشن، دسته‌بندی‌شده و در دسترس شما.</p>
            <div className={styles.heroActions}>
              <a className={styles.primaryLink} href="#terms-content">مطالعهٔ شرایط<Icon name="arrow" /></a>
              <span className={styles.updated}>آخرین بازبینی<time dateTime="2026-10-03">۱۱ مهر ۱۴۰۵</time></span>
            </div>
          </div>
          <div className={styles.heroVisual}>
            <div className={styles.orbit} aria-hidden="true" />
            <div className={styles.documentCard}>
              <div className={styles.documentTop}><span className={styles.documentIcon}><Icon name="document" /></span><span lang="en" dir="ltr">BEFORE YOU GO</span></div>
              <p className={styles.documentKicker}>پیش از هر تصمیم</p>
              <h2>با آگاهی،<br />راهی سفر شوید.</h2>
              <ul className={styles.documentChecklist}>
                <li><span><Icon name="check" /></span>جزئیات خدمات را بخوانید.</li>
                <li><span><Icon name="check" /></span>کل هزینه را بررسی کنید.</li>
                <li><span><Icon name="check" /></span>شرایط تغییر را بدانید.</li>
              </ul>
              <div className={styles.documentFooter}><span>قسطی روو</span><span>انتخاب آگاهانه، سفر آسوده‌تر</span></div>
            </div>
            <div className={styles.visualCaption}><Icon name="compass" /><span>شفافیت، در تمام مسیر.</span></div>
          </div>
        </header>
        <aside className={styles.statusNote} aria-labelledby="status-title">
          <span className={styles.statusIcon}><Icon name="info" /></span>
          <div><h2 id="status-title">دربارهٔ نسخهٔ فعلی قسطی روو</h2><p>اطلاعات سفر و مبالغ سایت نمونه‌اند. رزرو و پرداخت واقعی هنوز فعال نیست؛ مرور سایت یا ایجاد حساب، تعهد خرید یا پرداخت ایجاد نمی‌کند.</p></div>
          <a href="#current-services">جزئیات بیشتر<Icon name="arrow" /></a>
        </aside>
        <section className={styles.summary} aria-labelledby="summary-title">
          <div className={styles.summaryHeading}><h2 id="summary-title">شرایط، در یک نگاه</h2><span>سه نکته پیش از ادامه</span></div>
          <div className={styles.summaryGrid}>
            <a href="#pricing"><span className={styles.summaryIcon}><Icon name="wallet" /></span><h3>هزینهٔ کامل، نه فقط قسط</h3><p>قیمت سفر، پیش‌پرداخت و مجموع پرداخت‌ها را کنار هم بررسی کنید.</p><span className={styles.cardLink}>قیمت و پرداخت<Icon name="arrow" /></span></a>
            <a href="#booking"><span className={styles.summaryIcon}><Icon name="document" /></span><h3>انتخاب، با تأیید رزرو فرق دارد</h3><p>نمایش یک پکیج یا ساخت حساب، به‌معنای رزرو قطعی سفر نیست.</p><span className={styles.cardLink}>شرایط رزرو<Icon name="arrow" /></span></a>
            <a href="#cancellation"><span className={styles.summaryIcon}><Icon name="compass" /></span><h3>هر سفر، شرایط خودش را دارد</h3><p>شرایط تغییر و لغو باید پیش از خرید همان خدمت روشن باشد.</p><span className={styles.cardLink}>تغییر و بازپرداخت<Icon name="arrow" /></span></a>
          </div>
        </section>
        <div className={styles.readingLayout} id="terms-content" tabIndex={-1}>
          <TermsNavigation items={sections.map(({ id, title }) => ({ id, title }))} />
          <article className={styles.article} aria-labelledby="full-terms-title">
            <div className={styles.articleHeading}><div><span className={styles.eyebrow}>راهنمای استفاده از سایت</span><h2 id="full-terms-title">متن کامل شرایط</h2></div><span className={styles.sectionCount}>۱۲ بخش</span></div>
            <p className={styles.articleIntro}>از فهرست موضوع‌ها به بخش موردنظرتان بروید، یا شرایط را به‌ترتیب بخوانید. خلاصهٔ بالا برای مرور سریع است؛ جزئیات هر موضوع در ادامه آمده است.</p>
            {sections.map((section, index) => <section className={styles.termSection} id={section.id} key={section.id} aria-labelledby={section.headingId ?? `${section.id}-title`} tabIndex={-1}>
              <div className={styles.sectionHeading}><span aria-hidden="true">{new Intl.NumberFormat("fa-IR", { minimumIntegerDigits: 2 }).format(index + 1)}</span><h3 id={section.headingId ?? `${section.id}-title`} tabIndex={section.headingId ? -1 : undefined}>{section.title}</h3></div>
              <div className={styles.sectionCopy}>{section.content}</div>
            </section>)}
            <div className={styles.sourceNote}><Icon name="document" /><p>برای آشنایی با اصول اطلاع‌رسانی و حقوق مصرف‌کننده در معاملات الکترونیکی، <a href="https://www.wipo.int/wipolex/en/legislation/details/7711" target="_blank" rel="noreferrer">متن قانون تجارت الکترونیکی در WIPO Lex (انگلیسی، پنجرهٔ جدید)</a> را ببینید. شرایط هر خدمت باید با قوانین قابل‌اعمال آن سازگار باشد.</p></div>
          </article>
        </div>
        <section className={styles.faq} aria-labelledby="questions-title">
          <div className={styles.faqHeading}><span className={styles.eyebrow}>پاسخ‌های کوتاه و روشن</span><h2 id="questions-title">شاید سؤال شما هم باشد</h2><p>چند نکتهٔ پرتکرار دربارهٔ شرایط استفاده و انتخاب سفر.</p></div>
          <div className={styles.faqList}>{questions.map(({ question, answer }) => <details key={question}><summary>{question}<span aria-hidden="true" className={styles.plus} /></summary><p>{answer}</p></details>)}</div>
        </section>
        <section className={styles.closing} aria-labelledby="closing-title"><span className={styles.closingIcon}><Icon name="compass" /></span><div><h2 id="closing-title">آگاهی بیشتر، انتخاب مطمئن‌تر</h2><p>پیش از تصمیم برای سفر، مسیر انتخاب خدمات و روش‌های پرداخت را بشناسید.</p></div><Link href="/guide" className={styles.guideLink}>راهنمای انتخاب سفر<Icon name="arrow" /></Link></section>
        <div className={styles.endNote}><span>شرایط استفاده از قسطی روو · بازبینی ۱۱ مهر ۱۴۰۵</span><a href="#terms-top">بازگشت به بالای صفحه <span aria-hidden="true">↑</span></a></div>
      </div>
    </div>
  );
}
