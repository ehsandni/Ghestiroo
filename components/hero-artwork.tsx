import Image, { type ImageProps } from "next/image";
import { catalogImage, phoneCatalogSources } from "@/lib/catalog-image";
import type { Ref } from "react";

/** Use a deliberate phone crop for our panoramas, while CMS artwork keeps its source. */
export function HeroArtwork({ src, sizes = "100vw", ...props }: ImageProps & { ref?: Ref<HTMLImageElement> }) {
  const phoneSource = typeof src === "string" && /^\/images\/home-hero\/hero-[\w-]+\.webp$/.test(src)
    ? src.replace("/home-hero/", "/home-hero/mobile/")
    : undefined;

  const catalogSources = typeof src === "string" ? phoneCatalogSources(src) : undefined;
  return <picture style={{ position: "absolute", inset: 0 }}>
    {catalogSources && <source media="(max-width: 639px)" srcSet={catalogSources} sizes={sizes} />}
    {phoneSource && <source media="(max-width: 760px)" srcSet={phoneSource} type="image/webp" />}
    {/* These WebP masters are already encoded from the original pixels. Keep
        them lossless and let picture choose the smaller phone composition. */}
    <Image {...props} src={typeof src === "string" ? catalogImage(src, 1600) : src} sizes={sizes} quality={95} loading="lazy" unoptimized={Boolean(phoneSource) || props.unoptimized} />
  </picture>;
}
