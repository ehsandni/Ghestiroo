import { ConceptHome } from "@/components/concept-home";
import { loadHomeSearchData } from "@/lib/home-service-search-data";
import { SearchSettingsPage } from "@/components/search-settings-page";

export const dynamic = "force-dynamic";
export default async function HomePage() {
  return <SearchSettingsPage surface="home"><ConceptHome preview={false} variant="luxury-minimal" serviceSearch={await loadHomeSearchData()} /></SearchSettingsPage>;
}
