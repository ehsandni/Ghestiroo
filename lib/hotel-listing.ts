import type { Hotel, HotelCatalog } from "@/app/hotels/hotel-model";

/** Only fields consumed by the listing, filters and payment summaries cross the RSC boundary.
 * Full profiles and linked tour rates remain available on the selected hotel's detail page. */
export function hotelListing(catalog: HotelCatalog): HotelCatalog {
  return { ...catalog, items: catalog.items.map((hotel): Hotel => ({
    id: hotel.id, version: hotel.version, title: hotel.title, latin_title: hotel.latin_title,
    scope: hotel.scope, country: hotel.country, province: hotel.province, city: hotel.city,
    district: hotel.district, address: hotel.address, stars: hotel.stars, summary: hotel.summary,
    image: hotel.image, discovery_image: hotel.discovery_image, alt: hotel.alt, featured: hotel.featured,
    rooms: hotel.rooms,
    body: "", rules: "", refund_rules: "", amenities: hotel.amenities, extra_fields: hotel.extra_fields?.filter(f=>["service","avina_meal_services","hotel_category","category","hotel_type","rating","review_score","guest_rating","review_count","reviews_count"].includes(f.key)), gallery: [],
    check_in: "", check_out: "", local_charges: "", entry_requirements: "",
    passport_notes: "", reception_documents: "",
  })) };
}
