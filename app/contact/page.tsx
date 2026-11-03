import type { Metadata } from "next";
import Link from "next/link";
import { contactDetails } from "./contact-details";
import { ContactIcon } from "./contact-icon";
import { CopyPhone } from "./copy-phone";
import { TrackedPhoneLink } from "@/components/tracked-phone-link";
import styles from "./contact.module.css";

export const metadata: Metadata = {
  title: "تماس با ما",
  description: "راه‌های ارتباط با دفتر قسطی روو؛ تلفن، ایمیل، ساعات کاری و نشانی دفتر در بلوار میرداماد تهران."
};

export default function ContactPage() {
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
            <h1 id="contact-title">هر سفر،<br />با یک <span>گفت‌وگو</span><br className={styles.mobileBreak} /> شروع می‌شود.</h1>
            <p>یک تماس، یک پیام یا دیداری از نزدیک.<br />راه‌های ارتباط با دفتر قسطی روو را اینجا پیدا کنید.</p>
            <Link className={styles.officeJump} href="/dashboard/requests#new-request"><span>ثبت درخواست سفر و پیگیری آنلاین</span><ContactIcon name="arrow-down" /></Link>
            <a className={styles.officeJump} href="#office">
              <span className={styles.smallIcon}><ContactIcon name="pin" /></span>
              <span>تهران، بلوار میرداماد<span className={styles.jumpCaption}>نشانی و موقعیت دفتر</span></span>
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
            <span className={styles.phoneFootnote}>دفتر قسطی روو</span>
          </div>
        </section>

        <section className={styles.channels} aria-labelledby="channels-title">
          <div className={styles.sectionHeading}>
            <div><span className={styles.kicker}>راه‌های ارتباطی</span><h2 id="channels-title">هرطور راحت‌ترید، در ارتباط باشیم.</h2></div>
            <p>راه ارتباط را شما انتخاب کنید.</p>
          </div>
          <div className={styles.channelGrid}>
            <div className={`${styles.channelCard} ${styles.staticChannel}`}>
              <div className={styles.channelTop}><span className={`${styles.channelIcon} ${styles.whatsappIcon}`}><ContactIcon name="whatsapp" /></span><ContactIcon name="external" /></div>
              <h3>گفت‌وگو در واتساپ</h3>
              <p>شمارهٔ واتساپ فعلاً ثبت نشده است.</p>
              <span className={styles.channelAction}>بدون لینک فعال</span>
            </div>
            <a className={styles.channelCard} href={`mailto:${contactDetails.email}`}>
              <div className={styles.channelTop}><span className={styles.channelIcon}><ContactIcon name="mail" /></span><ContactIcon name="external" /></div>
              <h3>از طریق ایمیل</h3>
              <p className={styles.email} dir="ltr">{contactDetails.email}</p>
              <span className={styles.channelAction}>نوشتن ایمیل<ContactIcon name="arrow" /></span>
            </a>
            <a className={styles.channelCard} href={contactDetails.instagram} target="_blank" rel="noopener noreferrer" aria-label="اینستاگرام قسطی روو (در پنجرهٔ جدید)">
              <div className={styles.channelTop}><span className={`${styles.channelIcon} ${styles.instagramIcon}`}><ContactIcon name="instagram" /></span><ContactIcon name="external" /></div>
              <h3>همراه ما در اینستاگرام</h3>
              <p className={styles.socialHandle} dir="ltr">@ghestiroo</p>
              <span className={styles.channelAction}>دیدن اینستاگرام<ContactIcon name="arrow" /></span>
            </a>
          </div>
        </section>

        <section className={styles.officeSection} id="office" aria-labelledby="office-title">
          <div className={styles.sectionHeading}>
            <div><span className={styles.kicker}>دیدار از نزدیک</span><h2 id="office-title">نشانی ما، برای قدم بعدی شما.</h2></div>
            <span className={styles.cityTag}><ContactIcon name="pin" />تهران، میرداماد</span>
          </div>
          <div className={styles.officePanel}>
            <div className={styles.officeDetails}>
              <span className={styles.officeIcon}><ContactIcon name="building" /></span>
              <h3>دفتر قسطی روو</h3>
              <address>{contactDetails.address}</address>
              <div className={styles.officeHours}>
                <ContactIcon name="clock" />
                <div><span>ساعات کاری دفتر</span><strong>{contactDetails.hours}</strong></div>
              </div>
              <a className={styles.directions} href={contactDetails.mapHref} target="_blank" rel="noopener noreferrer" aria-label="باز کردن نقشه و مسیریابی دفتر قسطی روو (در پنجرهٔ جدید)">
                <ContactIcon name="navigation" />باز کردن نقشه و مسیریابی<ContactIcon name="external" />
              </a>
            </div>
            <div className={styles.mapPanel}>
              <iframe className={styles.map} src={contactDetails.mapEmbed} title="موقعیت دفتر قسطی روو روی نقشه" loading="lazy" referrerPolicy="no-referrer-when-downgrade" allowFullScreen />
              <div className={styles.mapCaption}><ContactIcon name="pin" /><span>موقعیت دفتر قسطی روو</span><span dir="ltr">Google Maps</span></div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
