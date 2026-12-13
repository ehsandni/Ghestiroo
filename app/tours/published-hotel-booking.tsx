"use client";
import { PurchaseButton } from "@/app/account/purchase-button";
import {useState} from "react";
import { useSearchParams } from "next/navigation";
import { usePhoneLayout } from "@/components/use-phone-layout";
import { readTourRooms, encodeTourRooms } from "@/lib/tour-search-rooms";
import { RequestedTourRooms } from "./requested-tour-rooms";
import {maxTourTravelers} from "@/lib/avina-tour-application";
import { formattedTourPrice } from "./tour-price";
import {avinaMoney,avinaRateLabel,type AvinaTourOptions} from "./avina-tour-model";
import s from "./hotel-packages.module.css";

export function PublishedHotelBooking({hotel,applicationPath,status,capacity}:{hotel:AvinaTourOptions["hotels"][number];applicationPath?:string;status?:string;capacity:number}) {
  const phone = usePhoneLayout();
  const params = useSearchParams();
  const requested = Number(params.get("travelers"));
  const [count,setCount] = useState(() => phone && Number.isInteger(requested) && requested >= 1 && requested <= maxTourTravelers ? requested : 1);
  const rooms = phone ? readTourRooms(params.get("tour_rooms"), requested) : null;
  const query=new URLSearchParams({hotel:hotel.title,room:hotel.room,travelers:String(count)});
  if (rooms && count === requested) query.set("tour_rooms",encodeTourRooms(rooms));
  return <>
    <RequestedTourRooms rooms={rooms} selected={count} />
    <dl className={s.prices}>{hotel.publishedRates?.map(rate=><div key={rate.id}><dt>{avinaRateLabel(rate)}</dt><dd>{formattedTourPrice(rate.total, avinaMoney)}</dd></div>)}</dl>
    <p>پیش‌پرداخت و مبلغ هر قسط برای این هتل پس از استعلام مشخص می‌شود.</p>
    {applicationPath ? <><div className={s.counter}><span>تعداد مسافران</span><button type="button" aria-label="افزایش تعداد مسافران" disabled={count>=Math.min(maxTourTravelers,capacity)} onClick={()=>setCount(count+1)}>+</button><output>{count.toLocaleString("fa-IR")}</output><button type="button" aria-label="کاهش تعداد مسافران" disabled={count<=1} onClick={()=>setCount(count-1)}>−</button></div>
      {count > capacity ? <p role="alert">ظرفیت این نوبت {capacity.toLocaleString("fa-IR")} نفر است. تعداد مسافران را تغییر دهید.</p>
        : <PurchaseButton className={s.cta} href={`${applicationPath}?${query}`}>ادامهٔ درخواست خرید</PurchaseButton>}</> : <p role="status">{status}</p>}
  </>;
}
