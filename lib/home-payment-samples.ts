export type HomePaymentSampleData = {
  downPayment: number;
  monthly: number;
  months: 12;
};

// Illustrative design amounts requested by the owner, not bookable offers.
// No financing fees or provider terms are inferred from the reference website.
export const tourPaymentSamples: Record<string, HomePaymentSampleData> = {
  "antalya-beach-stay": { downPayment: 20_000_000, monthly: 5_000_000, months: 12 },
  "istanbul-city-shopping": { downPayment: 10_800_000, monthly: 4_000_000, months: 12 },
  "kish-seaside-rest": { downPayment: 6_000_000, monthly: 1_500_000, months: 12 }
};

export const hotelPaymentSamples: Record<string, HomePaymentSampleData> = {
  "Marmara Vista Hotel": { downPayment: 4_500_000, monthly: 1_200_000, months: 12 },
  "Lagoon Palm Resort": { downPayment: 7_200_000, monthly: 1_600_000, months: 12 },
  "Central Avenue Suites": { downPayment: 5_000_000, monthly: 1_400_000, months: 12 }
};
