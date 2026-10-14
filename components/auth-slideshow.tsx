"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import styles from "./auth-slideshow.module.css";

const slides = [
  { src: "/auth/istanbul-terrace.webp", place: "استانبول", caption: "ISTANBUL · SUNSET" },
  { src: "/auth/amalfi-terrace.webp", place: "ساحل آمالفی", caption: "AMALFI · BLUE HOUR" },
  { src: "/auth/swiss-lake-terrace.webp", place: "دریاچهٔ برینز", caption: "SWISS ALPS · SUNRISE" }
];

export function AuthSlideshow() {
  const [active, setActive] = useState(0);
  const [visible, setVisible] = useState(0);
  const [paused, setPaused] = useState(false);
  const [loaded, setLoaded] = useState<string[]>([]);
  const [failed, setFailed] = useState<string[]>([]);
  const ready = loaded.includes(slides[active].src) || failed.includes(slides[active].src);

  useEffect(() => {
    if (loaded.includes(slides[active].src)) setVisible(active);
  }, [active, loaded]);

  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setPaused(preference.matches);
    update();
    preference.addEventListener("change", update);
    return () => preference.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (!ready || paused) return;
    const timer = window.setTimeout(() => setActive((current) => (current + 1) % slides.length), 5000);
    return () => window.clearTimeout(timer);
  }, [active, ready, paused]);

  return (
    <aside className={styles.visual} aria-label="تصاویر سفر">
      {slides.map((slide, index) => (index === active || loaded.includes(slide.src)) && (
        <div className={styles.slide} data-active={index === visible} aria-hidden="true" key={slide.src}>
          <Image src={slide.src} alt="" fill unoptimized loading="lazy"
            onLoad={() => {
              setLoaded((current) => current.includes(slide.src) ? current : [...current, slide.src]);
              if (index === active) setVisible(index);
            }}
            onError={() => {
              // Skip a failed slide after the usual delay without hiding the last image.
              setFailed((current) => current.includes(slide.src) ? current : [...current, slide.src]);
            }}
            className={styles.photo} />
        </div>
      ))}
      <div className={styles.shade} />
      <div className={styles.copy}>
        <span>قسطی روو · همراه سفر شما</span>
        <h2>دورتر بروید،<br />آرام‌تر برنامه‌ریزی کنید.</h2>
        <p>مسیر سفر از انتخاب‌های روشن شروع می‌شود.</p>
      </div>
      <div className={styles.footer}>
        <div className={styles.index} dir="ltr"><span>{String(active + 1).padStart(2, "0")} / 03</span><span>{slides[active].caption}</span></div>
        <div className={styles.controls} role="group" aria-label="انتخاب تصویر سفر">
          <button className={styles.playback} type="button" aria-label={paused ? "ادامه اسلایدشو" : "توقف اسلایدشو"} onClick={() => setPaused((current) => !current)}>{paused ? "▶" : "Ⅱ"}</button>
          {slides.map((slide, index) => (
            <button type="button" key={slide.src} aria-label={`نمایش تصویر ${slide.place}`} aria-pressed={index === active} onClick={() => setActive(index)} />
          ))}
        </div>
      </div>
    </aside>
  );
}
