import { TravelServicePage } from "@/components/travel-service-page";
export const dynamic = "force-dynamic";
export default function BusesPage() { return <TravelServicePage title="بلیط اتوبوس" description="مسیر، پایانه، زمان حرکت و نوع اتوبوس را بررسی کنید." kind="tickets" transport="bus" />; }
