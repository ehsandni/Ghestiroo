"use client";

import Image from "next/image";
import { catalogImage } from "@/lib/catalog-image";
import { useState } from "react";
import s from "./destination-photo.module.css";

/** Text is a real fallback, including failed/deleted uploads; never an unrelated photo. */
export function DestinationPhoto({ src, alt, wide = false }: { src?: string; alt: string; wide?: boolean }) {
  const [failed, setFailed] = useState(false);
  const sizes = wide ? "(max-width: 1280px) 100vw, 1280px" : "(max-width: 640px) 100vw, (max-width: 1000px) 48vw, 380px";
  return src && !failed ? <Image src={catalogImage(src, wide ? 1600 : 640)} alt={alt} fill sizes={sizes} loading="lazy" unoptimized onError={() => setFailed(true)} /> : <div className={s.placeholder} role="img" aria-label={alt}><span aria-hidden="true">◇</span><p>{alt}</p></div>;
}
