export type TourContentBlock = { title?: string; paragraphs: string[]; items: string[] };

// Imported descriptions remain plain text. Only explicit headings and list markers
// become structure; prices, dates and unmarked prose are never inferred or removed.
export function readableTourContent(text: string): TourContentBlock[] {
  const blocks: TourContentBlock[] = [];
  let current: TourContentBlock = { paragraphs: [], items: [] };
  const flush = () => {
    if (current.title || current.paragraphs.length || current.items.length) blocks.push(current);
    current = { paragraphs: [], items: [] };
  };
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (line.length <= 90 && /[:：]$/.test(line)) {
      flush();
      current.title = line.replace(/[:：]$/, "");
    } else if (/^[•●✓✔–—-]\s+\S/.test(line)) {
      current.items.push(line.replace(/^[•●✓✔–—-]\s+/, ""));
    } else {
      if (current.items.length) flush();
      current.paragraphs.push(line);
    }
  }
  flush();
  return blocks;
}

export function readableTourServices(services: string[]): string[] {
  return services.flatMap(service => service.split(/\r?\n|\s+[-–—]\s+/))
    .map(service => service.replace(/^\s*[•●✓✔–—-]\s+/, "").trim()).filter(Boolean);
}
