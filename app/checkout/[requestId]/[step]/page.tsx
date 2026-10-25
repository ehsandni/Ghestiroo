import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { JourneyCheckout } from "../journey";
export const dynamic="force-dynamic";
export const metadata={title:"تکمیل خرید سفر",robots:{index:false,follow:false}};
export default async function Page({params}:{params:Promise<{requestId:string;step:string}>}){
  const {requestId,step}=await params;
  if(!/^[a-f0-9]{32}$/.test(requestId)||!["payment","guarantee","documents"].includes(step))notFound();
  if(!await getCurrentUser())redirect(`/login?next=${encodeURIComponent(`/checkout/${requestId}/${step}`)}`);
  return <JourneyCheckout requestId={requestId} pageStep={step as "payment"|"guarantee"|"documents"}/>;
}
