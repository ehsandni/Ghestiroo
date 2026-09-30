import Link from "next/link";

export default function NotFound() {
  return <section className="page-section"><div className="container narrow page-heading"><span className="eyebrow">۴۰۴</span><h1>این صفحه پیدا نشد</h1><p>ممکن است آدرس جابه‌جا شده باشد یا دیگر وجود نداشته باشد.</p><Link className="primary-button" href="/home">بازگشت به خانه</Link></div></section>;
}
