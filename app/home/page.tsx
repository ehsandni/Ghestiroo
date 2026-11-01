import { HomeSocialBanners } from "@/components/home-social-banners";
import { loadHomeSocialBanners } from "@/lib/home-social-banners-data";
import { ConceptHome } from "@/components/concept-home";
import { loadHomeSearchData } from "@/lib/home-service-search-data";
import { SearchSettingsPage } from "@/components/search-settings-page";

export const dynamic = "force-dynamic";
export default async function HomePage() {
  const [serviceSearch, banners] = await Promise.all([loadHomeSearchData(), loadHomeSocialBanners()]);
  return <SearchSettingsPage surface="home"><ConceptHome preview={false} variant="luxury-minimal" serviceSearch={serviceSearch} homeBanners={<HomeSocialBanners settings={banners} />} /></SearchSettingsPage>;
}
