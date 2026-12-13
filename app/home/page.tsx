import { publicPageMetadata } from "@/lib/seo";
export const metadata = publicPageMetadata("home");

import { ConceptHome } from "@/components/concept-home";
import { SearchSettingsPage } from "@/components/search-settings-page";

export const dynamic = "force-dynamic";
export default function HomePage() {
  return <SearchSettingsPage surface="home"><ConceptHome preview={false} variant="luxury-minimal" lazySearch /></SearchSettingsPage>;
}
