import { hotelSamples } from "./travel-content";
import { hotelPaymentSamples, type HomePaymentSampleData } from "./home-payment-samples";

export type HomeHotelSample = {
  id: string;
  name: string;
  scope: "international" | "domestic";
  destination: string;
  country: string;
  stars: number;
  feature: string;
  image: string;
  payment?: HomePaymentSampleData;
};

const sampleMetadata: Record<string, { id: string; image: string }> = {
  "Marmara Vista Hotel": { id: "marmara-vista-hotel", image: "/concepts/destination-istanbul.webp" },
  "Lagoon Palm Resort": { id: "lagoon-palm-resort", image: "/concepts/destination-phuket.webp" },
  "Central Avenue Suites": { id: "central-avenue-suites", image: "/concepts/destination-dubai.webp" }
};

// Existing design fixtures only. Real availability, prices and detail routes are connected later.
export const homeHotelSamples: HomeHotelSample[] = hotelSamples.flatMap((hotel) => {
  const metadata = sampleMetadata[hotel.name];
  if (!metadata) return [];
  return [{
    ...metadata,
    name: hotel.name,
    scope: "international" as const,
    destination: hotel.city,
    country: hotel.country,
    stars: hotel.stars,
    feature: hotel.feature,
    payment: hotelPaymentSamples[hotel.name]
  }];
});
