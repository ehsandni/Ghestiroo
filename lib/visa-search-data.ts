import "server-only";
import { cache } from "react";
import { loadVisaCatalog } from "./visa-catalog";
import { emptyVisaSearch, type VisaSearchData } from "./visa-search";

export const loadVisaSearch = cache(async (): Promise<VisaSearchData> => {
  try {
    const visas = await loadVisaCatalog();
    const types = visas.fields.find(field => field.key === "visa_type")?.options;
    return { countries: visas.countries.map(item => ({ value: item.id, label: item.name })), types: types?.length ? types.map(([value,label]) => ({value,label})) : emptyVisaSearch.types };
  } catch { return emptyVisaSearch; }
});
