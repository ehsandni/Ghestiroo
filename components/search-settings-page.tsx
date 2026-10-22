import type { ReactNode } from "react";
import { loadSearchSettings } from "@/lib/search-box-settings";
import type { SearchSurface } from "@/lib/search-boxes";
import { SearchSettingsProvider } from "./managed-search";

export async function SearchSettingsPage({ surface, children }: { surface: SearchSurface; children: ReactNode }) {
  return <SearchSettingsProvider surface={surface} settings={await loadSearchSettings(surface)}>{children}</SearchSettingsProvider>;
}
