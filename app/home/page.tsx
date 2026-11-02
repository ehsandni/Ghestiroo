import { publicPageMetadata } from "@/lib/seo";
export const metadata = publicPageMetadata("home");

import { HomeSocialBanners } from "@/components/home-social-banners";
import { loadHomeSocialBanners } from "@/lib/home-social-banners-data";
import { ConceptHome } from "@/components/concept-home";
import { SearchSettingsPage } from "@/components/search-settings-page";

export const dynamic = "force-dynamic";
export default async function HomePage() {
  const banners = await loadHomeSocialBanners();
  return <SearchSettingsPage surface="home"><ConceptHome preview={false} variant="luxury-minimal" lazySearch homeBanners={<HomeSocialBanners settings={banners} />} /></SearchSettingsPage>;
}
