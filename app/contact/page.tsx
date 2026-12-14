import { publicPageMetadata } from "@/lib/seo";
import Link from "next/link";
import { loadContactDetails } from "@/lib/contact-details-data";
import { ContactIcon } from "./contact-icon";
import { CopyPhone } from "./copy-phone";
import { TrackedPhoneLink } from "@/components/tracked-phone-link";
import styles from "./contact.module.css";

export const metadata = publicPageMetadata("contact");

export const dynamic = "force-dynamic";
export default async function ContactPage() {
  const contactDetails = await loadContactDetails();
  return (
    <div className={styles.page}>
      <div className={styles.container}>
        <nav className={styles.breadcrumb} aria-label="مسیر صفحه">
          <Link href="/">خانه</Link>
          <span aria-hidden="true">/</span>
          <span aria-current="page">تماس با ما</span>
        </nav>

        <section className={styles.hero} aria-labelledby="contact-title">
          <div className={styles.intro}>
            <span className={styles.eyebrow}><span aria-hidden="true" />تماس با ما</span>
            <h1 id="contact-title"><span className="phone-only">تماس با قسطی‌رو</span><span className="desktop-only">هر سفر، <br />با یک <span>گفت‌وگو</span><br className={styles.mobileBreak} /> شروع می‌شود.</span></h1>
            <p>یک تماس، یک پیام یا دیداری از نزدیک.<br />راه‌های ارتباط با دفتر قسطی روو را اینجا پیدا کنید.</p>
            <Link className={styles.officeJump} href="/dashboard/requests#new-request"><span className="phone-only"><ContactIcon name="external" /></span><span>ثبت درخواست سفر و پیگیری آنلاین</span><ContactIcon name="arrow-down" /></Link>
            <a className={styles.officeJump} href="#office">
              <span className={styles.smallIcon}><ContactIcon name="pin" /></span>
              <span>{contactDetails.locationLabel}<span className={styles.jumpCaption}>نشانی و موقعیت دفتر</span></span>
              <ContactIcon name="arrow-down" />
            </a>
          </div>

          <div className={styles.phoneCard}>
            <div className={styles.orbit} aria-hidden="true"><span /><span /><span /></div>
            <div className={styles.phoneHeader}>
              <span className={styles.phoneIcon}><ContactIcon name="phone" /></span>
              <span className={styles.cardLabel}>یک خط ارتباط، برای شروع سفر</span>
            </div>
            <h2>با ما تماس بگیرید</h2>
            <TrackedPhoneLink className={styles.phoneNumber} href={contactDetails.phoneHref} dir="ltr" aria-label={`تماس با ${contactDetails.phoneDisplay}`}>
              {contactDetails.phoneDisplay}
            </TrackedPhoneLink>
            <div className={styles.phoneHours}><ContactIcon name="clock" /><span>{contactDetails.hours}</span></div>
            <div className={styles.phoneActions}>
              <TrackedPhoneLink className={styles.callButton} href={contactDetails.phoneHref}>
                <ContactIcon name="phone" />تماس تلفنی با دفتر<ContactIcon name="arrow" />
              </TrackedPhoneLink>
              <CopyPhone value={contactDetails.phone} />
            </div>
            <p className={styles.callHint}>برای بازکردن شماره‌گیر، «تماس تلفنی با دفتر» را بزنید. کپی شماره، تماس را شروع نمی‌کند.</p>
            <span className={styles.phoneFootnote}>{contactDetails.officeName}</span>
          </div>
        </section>

        <section className={contactDetails.whatsappHref || contactDetails.emailHref || contactDetails.instagram ? styles.channels : styles.channels+" desktop-only"} aria-labelledby="channels-title">
          <div className={styles.sectionHeading}>
            <div><span className={styles.kicker}>راه‌های ارتباطی</span><h2 id="channels-title"><span className="phone-only">ارتباط آنلاین</span><span className="desktop-only">هرطور راحت‌ترید، در ارتباط باشیم.</span></h2></div>
            <p>راه ارتباط را شما انتخاب کنید.</p>
          </div>
          <div className={styles.channelGrid}>
            <ContactChannel icon="whatsapp" title="گفت‌وگو در واتساپ" href={contactDetails.whatsappHref} value={contactDetails.whatsapp} action="شروع گفت‌وگو" empty="شمارهٔ واتساپ فعلاً ثبت نشده است." />
            <ContactChannel icon="mail" title="از طریق ایمیل" href={contactDetails.emailHref} value={contactDetails.email} action="نوشتن ایمیل" empty="ایمیل فعلاً ثبت نشده است." />
            <ContactChannel icon="instagram" title="همراه ما در اینستاگرام" href={contactDetails.instagram} value={contactDetails.instagramDisplay} action="دیدن اینستاگرام" empty="اینستاگرام فعلاً ثبت نشده است." />
          </div>
        </section>

        <section className={styles.officeSection} id="office" aria-labelledby="office-title">
          <div className={styles.sectionHeading}>
            <div><span className={styles.kicker}>دیدار از نزدیک</span><h2 id="office-title"><span className="phone-only">نشانی دفتر</span><span className="desktop-only">نشانی ما، برای قدم بعدی شما.</span></h2></div>
            <span className={styles.cityTag}><ContactIcon name="pin" />{contactDetails.locationLabel}</span>
          </div>
          <div className={styles.officePanel}>
            <div className={styles.officeDetails}>
              <span className={styles.officeIcon}><ContactIcon name="building" /></span>
              <h3>{contactDetails.officeName}</h3>
              <address>{contactDetails.address}</address>
              <div className={styles.officeHours}>
                <ContactIcon name="clock" />
                <div><span>ساعات کاری دفتر</span><strong>{contactDetails.hours}</strong></div>
              </div>
              <a className={styles.directions} href={contactDetails.mapHref} target="_blank" rel="noopener noreferrer" aria-label="باز کردن نقشه و مسیریابی دفتر قسطی روو (در پنجرهٔ جدید)">
                <ContactIcon name="navigation" />باز کردن نقشه و مسیریابی<span className="desktop-only"><ContactIcon name="external" /></span><span className="phone-only"><ContactIcon name="arrow" /></span>
              </a>
            </div>
            <div className={styles.mapPanel}>
              <iframe className={styles.map} src={contactDetails.mapEmbed} title="موقعیت دفتر قسطی روو روی نقشه" loading="lazy" referrerPolicy="no-referrer-when-downgrade" allowFullScreen />
              <div className={styles.mapCaption}><ContactIcon name="pin" /><span>موقعیت {contactDetails.officeName}</span><span dir="ltr">Google Maps</span></div>
            </div>
          </div>
        </section>
        <a className={styles.partner} href="/contactus">فرم درخواست همکاری<span className="phone-only"><ContactIcon name="arrow" /></span></a>
      </div></div>);
}

function ContactChannel({ icon, title, href, value, action, empty }: { icon: "whatsapp" | "mail" | "instagram"; title: string; href: string; value: string; action: string; empty: string }) {
  const iconStyle = icon === "whatsapp" ? styles.whatsappIcon : icon === "instagram" ? styles.instagramIcon : "";
  const content = <>
    <div className={styles.channelTop}><span className={`${styles.channelIcon} ${iconStyle}`}><ContactIcon name={icon} /></span><ContactIcon name="external" /></div>
    <h3>{title}</h3>
    <p className={value ? styles.email : undefined} dir={value ? "ltr" : undefined}>{value || empty}</p>
    <span className={styles.channelAction}>{href ? <>{action}<ContactIcon name="arrow" /></> : "بدون لینک فعال"}</span>
  </>;
  return href ? <a className={styles.channelCard} href={href} target={icon === "mail" ? undefined : "_blank"} rel={icon === "mail" ? undefined : "noopener noreferrer"}>{content}</a>
    : <div className={`${styles.channelCard} ${styles.staticChannel} desktop-only`} aria-disabled="true">{content}</div>;
}
