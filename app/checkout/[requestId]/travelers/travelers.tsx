"use client";
import { JourneyCheckout } from "../journey";
export function TravelersCheckout({requestId}:{requestId:string}){
  return <JourneyCheckout requestId={requestId} pageStep="travelers"/>;
}
