"use client";

import Image from "next/image";
import { catalogImage } from "@/lib/catalog-image";
import { useState, type ReactNode } from "react";
import styles from "./company-logo.module.css";

export const companyLogoUrl = (image: unknown) =>
  typeof image === "string" && /^[a-zA-Z0-9-]{1,80}$/.test(image) ? `/api/catalog/media/${image}` : "";

export function CompanyLogo({ src, name, fallback, className = "" }: {
  src: string; name: string; fallback: ReactNode; className?: string;
}) {
  const [failedSrc, setFailedSrc] = useState("");
  return <span className={`${styles.frame} ${className}`}>
    {src && failedSrc !== src
      ? <Image loading="lazy" className={styles.image} src={catalogImage(src, 96)} alt={`لوگوی ${name}`} width={42} height={42} unoptimized onError={() => setFailedSrc(src)} />
      : <span aria-hidden="true">{fallback}</span>}
  </span>;
}
