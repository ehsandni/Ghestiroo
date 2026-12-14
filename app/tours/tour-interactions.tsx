"use client";

import Image from "next/image";
import { catalogImage, isAvinaTourImage, phoneCatalogSources } from "@/lib/catalog-image";
import { HeroArtwork } from "@/components/hero-artwork";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import styles from "./tours.module.css";

export function TourPhoto({ src, alt, hero = false, thumbnail = false, eager = false }: {
  src: string; alt: string; hero?: boolean; thumbnail?: boolean | "result"; eager?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const Photo = hero ? HeroArtwork : Image;
  const result = thumbnail === "result";
  const source = hero ? src : catalogImage(src, thumbnail ? 96 : 640);
  const phoneSources = result ? phoneCatalogSources(src) : undefined;
  const sizes = result ? "(max-width: 639px) 92vw, 96px" : thumbnail ? "96px"
    : hero ? "100vw" : "(max-width: 639px) 100vw, (max-width: 1000px) 50vw, 33vw";
  const image = src && !failed && <Photo loading={hero || eager ? "eager" : "lazy"} quality={75}
    src={source} alt={alt} fill sizes={sizes} unoptimized={src.startsWith("/api/") && !isAvinaTourImage(src)}
    onError={() => setFailed(true)} />;
  // Only listing thumbnails expand on phones. Let the browser select the file before hydration.
  return <div className={hero ? styles.heroPhoto : styles.photo}>
    {image ? phoneSources ? <picture>
      <source media="(max-width: 639px)" sizes="92vw" srcSet={phoneSources} />
      {image}
    </picture> : image
      : <span className={styles.photoFallback}><svg viewBox="0 0 80 80" fill="none" aria-hidden="true"><path d="M6 65 27 29 42 48 53 34 74 65H6Z" stroke="currentColor" strokeWidth="1.5"/><circle cx="53" cy="18" r="7" stroke="currentColor" strokeWidth="1.5"/></svg><span>قسطی رو</span></span>}
  </div>;
}

export function SearchButton({ className = styles.primary }: { className?: string }) {
  const { pending } = useFormStatus();
  return <button aria-label="جست‌وجوی تور" type="submit" className={className} aria-busy={pending} disabled={pending}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 5 5" /></svg>{pending ? "در حال جست‌وجو…" : <><span className="desktop-only">جستجو</span><span className="phone-only">جست‌وجوی تور</span></>}</button>;
}

export function TourPreview({ title, id, children }: { title: string; id: string; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.current?.showModal();
    return () => { document.body.style.overflow = previous; };
  }, [open]);
  function close() { dialog.current?.close(); setOpen(false); trigger.current?.focus(); }
  return <>
    <button ref={trigger} type="button" className={styles.quickView} onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label={`مشاهده تور ${title}`}>نگاه سریع به تور</button>
    <dialog ref={dialog} className={styles.dialog} aria-labelledby={`tour-title-${id}`} onCancel={close} onClose={() => setOpen(false)} onClick={(event) => { if (event.target === event.currentTarget) close(); }}>
      {open && <div className={styles.dialogContent}>
        <header className={styles.dialogHeader}><div><span className={styles.eyebrow}>جزئیات سفر</span><h2 id={`tour-title-${id}`}>{title}</h2></div><button type="button" onClick={close} className={styles.close} aria-label="بستن جزئیات تور" autoFocus>×</button></header>
        {children}
      </div>}
    </dialog>
  </>;
}
