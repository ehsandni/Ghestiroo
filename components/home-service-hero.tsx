"use client";

import { HeroArtwork } from "./hero-artwork";
import { useEffect, useRef, useState } from "react";
import layout from "./concept-home.module.css";
import styles from "./home-service-hero.module.css";

type Product = "tour" | "flight" | "train" | "bus" | "hotel" | "visa" | "smart";
type HeroKey = Exclude<Product, "tour"> | "tour-international" | "tour-domestic";
type Frame = { current: HeroKey; previous: HeroKey | null };

// Tiny copy of the supplied international-tour artwork, available even if a request fails.
const initialFallback = "data:image/webp;base64,UklGRowAAABXRUJQVlA4IIAAAABQBACdASoYAAgAPt1apkyopSOiMAgBEBuJYgC7AYvq33q38n82GEX3UeUAAP7xz4t4FEfttUS16CtDfGqjCCPYuqC/rTows0jRprapcL2pMJM64H6qqgAVupTrU+3DaEB/8G4JhqqQGYqfuwldUTrz8DeMcMge94YCHXr4hxAAAA==";

export function HomeServiceHero({ product, scope }: { product: Product; scope: "international" | "domestic" }) {
  const selected: HeroKey = product === "tour" ? `tour-${scope}` : product;
  // These are image presentation states only. Selection belongs to ConceptSearch.
  const [frame, setFrame] = useState<Frame>({ current: selected, previous: null });
  const images = useRef(new Map<HeroKey, HTMLImageElement>());
  const decoded = useRef(new WeakSet<HTMLImageElement>());
  const [loadVersion, setLoadVersion] = useState(0);
  const [failed, setFailed] = useState<ReadonlySet<HeroKey>>(new Set());

  useEffect(() => {
    // Ignore detached/stale image loads, and finish a fade before starting another.
    // A newly selected image can load while the current fade is running.
    const image = images.current.get(selected);
    if (frame.previous || frame.current === selected || !image?.isConnected || !image.complete || !image.naturalWidth || !decoded.current.has(image)) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setFrame({ current: selected, previous: null });
      return;
    }
    // Cached images may decode before their first paint. Paint the transparent
    // incoming layer once so its transition also runs on repeat selections.
    let reveal = 0;
    const paint = window.requestAnimationFrame(() => {
      reveal = window.requestAnimationFrame(() => {
        setFrame({ current: selected, previous: frame.current });
      });
    });
    return () => {
      window.cancelAnimationFrame(paint);
      window.cancelAnimationFrame(reveal);
    };
  }, [frame, loadVersion, selected]);

  useEffect(() => {
    if (!frame.previous) return;
    // Also completes when transitions are disabled or the browser is backgrounded.
    const timeout = window.setTimeout(() => {
      setFrame((value) => value.current === frame.current ? { ...value, previous: null } : value);
    }, window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 350);
    return () => window.clearTimeout(timeout);
  }, [frame]);

  const layers = [...new Set([frame.previous, frame.current, selected].filter((key): key is HeroKey => key !== null))];

  return <section
    aria-hidden="true"
    className={`${layout.hero} ${styles.hero}`}
    data-home-hero
    data-page-hero="home"
    data-selected-hero={selected}
    data-visible-hero={frame.current}
    data-hero-loading={selected !== frame.current && !failed.has(selected)}
    data-hero-error={failed.has(selected)}
    style={{ backgroundColor: "#f4eee6", backgroundImage: `url(${initialFallback})`, backgroundSize: "100% auto", backgroundPosition: "top center", backgroundRepeat: "no-repeat" }}
  >
    {layers.map((key) => <HeroArtwork
      alt=""
      className={styles.image}
      data-hero-image={key}
      data-layer={key === frame.current ? "current" : key === frame.previous ? "previous" : "pending"}
      data-failed={failed.has(key)}
      draggable={false}
      fill
      key={key}
      ref={(image) => {
        if (image) images.current.set(key, image);
        else images.current.delete(key);
      }}
      onLoad={(event) => {
        // Next may call onLoad after a rejected decode; never mark a broken image ready.
        if (!event.currentTarget.complete || !event.currentTarget.naturalWidth) return;
        decoded.current.add(event.currentTarget);
        setFailed((value) => {
          if (!value.has(key)) return value;
          const next = new Set(value);
          next.delete(key);
          return next;
        });
        setLoadVersion((value) => value + 1);
      }}
      onError={(event) => {
        decoded.current.delete(event.currentTarget);
        setFailed((value) => new Set(value).add(key));
      }}
      onTransitionEnd={(event) => {
        if (event.propertyName === "opacity" && key === frame.current) {
          setFrame((value) => value.current === key ? { ...value, previous: null } : value);
        }
      }}
      loading="lazy"
      sizes="(max-width: 760px) calc(100vw - 32px), (max-width: 1168px) calc(100vw - 48px), 1120px"
      src={`/images/home-hero/hero-${key}.webp`}
    />)}
  </section>;
}
