# Home tour sample images

Generated with the built-in `imagegen` tool on 2026-10-01. These depict fictional properties, not hotel inventory. Each card visibly labels its image «تصویر نمونهٔ هتل». No hotel names or prices were generated.

## Final assets

| Destination | Local asset | Dimensions | Size |
| --- | --- | --- | --- |
| Istanbul | `public/home-tours/hotel-istanbul.webp` | 900 × 600 | 130,600 bytes |
| Antalya | `public/home-tours/hotel-antalya.webp` | 900 × 600 | 114,460 bytes |
| Kish | `public/home-tours/hotel-kish.webp` | 900 × 600 | 171,630 bytes |

Generated PNGs were resized without cropping and encoded as WebP at quality 82, preserving the originals. Rendering uses `next/image`, a 160px image region, and responsive optimization.

2026-10-14: the Next Image rendering quality was increased to 95. The existing
900 × 600 card sources remain unchanged. Destination photos used by the separate
hotel sample cards were re-encoded losslessly from their original PNGs.

## Final prompt set

Common prompt (replace `[scene]` with the destination scene below):

> Use case: photorealistic-natural. Asset type: landscape hotel thumbnail for a Persian travel website. Create one editorial architectural photograph of [scene]. The hotel is fictional and illustrative, not an identifiable real property. Wide landscape composition with hotel architecture clearly visible at small card size, understated luxury, natural materials, soft daylight, muted ivory, navy and warm neutral tones. No people, no signs, no text, no logos, no watermark. Opaque background.

- Istanbul: an unnamed boutique hotel in Istanbul, warm stone facade, elegant quiet courtyard and terrace, a subtle distant Bosphorus view
- Antalya: an unnamed Antalya coastal hotel, pale Mediterranean architecture, palm trees and an inviting pool with distant sea
- Kish: an unnamed hotel on Kish island in Iran, contemporary white facade, shaded palm courtyard and pool, warm Persian Gulf daylight

## Catalogue updates

The browser derives destinations and cards from the full tour catalogue, grouped by its explicit `scope`. Add a sample image mapping in `components/home-tour-browser.tsx` for new destinations. Until a dedicated sample exists, cards use the generic Istanbul sample image with an illustrative label; it does not represent a booked property.
