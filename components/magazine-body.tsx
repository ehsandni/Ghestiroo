import Link from "next/link";

function internalHref(raw: string) {
  try {
    const url = new URL(raw, "https://ghestiroo.ir");
    if (url.origin !== "https://ghestiroo.ir" || url.username || url.password ||
        (!raw.startsWith("/") && !raw.startsWith("https://ghestiroo.ir/")) || raw.startsWith("//")) return null;
    return url.pathname + url.search + url.hash;
  } catch {
    return null;
  }
}

function inlineLinks(text: string) {
  const parts: React.ReactNode[] = [];
  let offset = 0;
  for (const match of text.matchAll(/\[([^\]\n]+)\]\(([^\s)]+)\)/g)) {
    parts.push(text.slice(offset, match.index));
    const href = internalHref(match[2]);
    parts.push(href ? <Link key={match.index} href={href}>{match[1]}</Link> : match[1]);
    offset = match.index + match[0].length;
  }
  parts.push(text.slice(offset));
  return parts;
}

export function MagazineBody({ body }: { body: string }) {
  return body.split(/\n\s*\n/).map((paragraph, index) =>
    paragraph.startsWith("## ")
      ? <h2 key={index}>{inlineLinks(paragraph.slice(3))}</h2>
      : <p key={index}>{inlineLinks(paragraph)}</p>
  );
}
