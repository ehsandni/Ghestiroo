import type { Metadata } from "next";
import { TravelServicePage } from "@/components/travel-service-page";
export const metadata: Metadata = { title: "بلیط هواپیما" };
export const dynamic = "force-dynamic";
export default function FlightsPage() { return <TravelServicePage title="بلیط هواپیما" description="پروازهای داخلی و خارجی؛ مسیر، زمان حرکت، بار مجاز و مشخصات خدمت را مقایسه کنید." kind="tickets" transport="flight" />; }
