import "server-only";
import { cache } from "react";
import { readPublicCatalog } from "./public-catalog";
import { emptyVisaSearch, type VisaSearchData } from "./visa-search";

export const loadVisaSearch = cache(async (): Promise<VisaSearchData> => {
  try {
    const [visas, countries] = await Promise.all([readPublicCatalog("visas"), readPublicCatalog("countries")]);
    const types = visas.fields.find(field => field.key === "visa_type")?.options;
    return { countries: countries.items.map(item => ({ value: item.id, label: item.title })), types: types?.length ? types.map(([value,label]) => ({value,label})) : emptyVisaSearch.types };
  } catch { return emptyVisaSearch; }
});
