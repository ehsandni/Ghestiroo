export type VisaSearchData = { countries: { value: string; label: string }[]; types: { value: string; label: string }[] };
export const visaTypeNames = { tourist: "توریستی", business: "تجاری", other: "سایر" };
export const emptyVisaSearch: VisaSearchData = { countries: [], types: Object.entries(visaTypeNames).map(([value, label]) => ({ value, label })) };
const normalize = (value: string) => value.replace(/ي/g,"ی").replace(/ك/g,"ک").replace(/\s+/g," ").trim().toLocaleLowerCase();
export function matchVisa(record: { title: string; countryName?: string; details: Record<string, unknown> }, query: { country?: string; visa_type?: string; query?: string }) {
  return (!query.country || record.details.country === query.country)
    && (!query.visa_type || record.details.visa_type === query.visa_type)
    && (!query.query || normalize(record.title + " " + (record.countryName || "")).includes(normalize(query.query)));
}
