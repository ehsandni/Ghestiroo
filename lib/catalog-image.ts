/** Only managed public photos support server-generated, bounded WebP sizes. */
export function isAvinaTourImage(src: string) {
  return /^\/api\/v1\/erp\/tour-images\/[a-f0-9]{64}$/.test(src);
}

export function catalogImage(src: string, width: 96 | 320 | 640 | 960 | 1600 | 2400) {
  if (!/^\/api\/catalog\/media\/[a-f0-9]{32}$/.test(src)) return src;
  return `${src}?w=${width}`;
}

/** Match only catalog paths with the server's bounded variants. */
export function phoneCatalogSources(src: string) {
  const medium = catalogImage(src, 640);
  if (medium === src) return undefined;
  return `${medium} 640w, ${catalogImage(src, 960)} 960w`;
}
