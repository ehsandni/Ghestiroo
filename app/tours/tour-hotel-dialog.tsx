"use client";
import { useEffect, useRef, useState } from "react";
import type { DatedConfiguration } from "@/lib/dated-tour";
import { recordPath } from "@/lib/readable-record-path";
import { z } from "zod";
import { TourPhoto } from "./tour-interactions";
import { media } from "./tour-model";
import s from "./dated-tour.module.css";

const text = z.string().max(50000);
const profileSchema = z.object({ id:text,title:text,latin_title:text,stars:z.number().min(0).max(5),image:text,alt:text,gallery:z.union([z.array(text).max(100),z.literal("")]),country:text,province:text,city:text,district:text,address:text,body:text,summary:text,amenities:text,rules:text,refund_rules:text,check_in:text,check_out:text,local_charges:text,reception_documents:text,passport_notes:text,entry_requirements:text,extra_fields:z.array(z.object({key:text,label:text,value:z.union([text,z.number()])})).optional() });
type Profile = z.infer<typeof profileSchema>;
export function TourHotelDialog({ id, title, preview, onClose }: { id: string; title: string; preview?: DatedConfiguration["hotels"][number]; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  function close(){ref.current?.close();onClose();}
  const [hotel,setHotel]=useState<Profile|null>(null),[error,setError]=useState(""),[retry,setRetry]=useState(0),[photo,setPhoto]=useState("");
  useEffect(()=>{const previous=document.body.style.overflow;document.body.style.overflow="hidden";ref.current?.showModal();return()=>{document.body.style.overflow=previous;};},[]);
  useEffect(()=>{const controller=new AbortController();setHotel(null);setError("");fetch(`/api/hotels/${encodeURIComponent(id)}/details`,{signal:controller.signal,cache:"no-store"}).then(async r=>{const data=await r.json();if(!r.ok)throw new Error(data.detail||"دریافت اطلاعات انجام نشد.");const parsed=profileSchema.safeParse(data);if(!parsed.success||parsed.data.id!==id)throw new Error("اطلاعات هتل کامل دریافت نشد.");if(!controller.signal.aborted){setHotel(parsed.data);setPhoto(parsed.data.image);}}).catch(e=>{if(!controller.signal.aborted)setError(e.message);});return()=>controller.abort();},[id,retry]);
  const fallback: Profile|null=preview?{id,title,latin_title:"",stars:preview.stars,image:preview.image,alt:title,gallery:preview.gallery||[],country:"",province:"",city:preview.location,district:"",address:"",body:"",summary:preview.summary||"",amenities:preview.amenities||"",rules:preview.rules||"",refund_rules:"",check_in:"",check_out:"",local_charges:"",reception_documents:"",passport_notes:"",entry_requirements:""}:null;
  const displayed=hotel||fallback;
  const gallery=displayed?[...new Set([displayed.image,...(Array.isArray(displayed.gallery)?displayed.gallery:[])].filter(Boolean))]:[];
  return <dialog ref={ref} className={s.dialog} aria-labelledby="tour-hotel-dialog-title" onCancel={e=>{e.preventDefault();close();}} onClose={onClose} onClick={e=>{if(e.target===e.currentTarget)close();}}><header><div><small>اطلاعات هتل</small><h2 id="tour-hotel-dialog-title"><bdi>{hotel?.title||title}</bdi></h2>{hotel?.latin_title&&hotel.latin_title!==hotel.title&&<small dir="ltr">{hotel.latin_title}</small>}</div><button type="button" autoFocus onClick={close} aria-label="بستن اطلاعات هتل">×</button></header><div className={s.dialogBody}>
    {error&&<div className={s.detailsNotice} role="status"><p>اطلاعات تکمیلی هتل فعلاً دریافت نشد{displayed?"؛ اطلاعات موجود در تور نمایش داده می‌شود.":"."}</p><button type="button" onClick={()=>setRetry(v=>v+1)}>دریافت دوباره اطلاعات کامل</button></div>}
    {!hotel&&!error&&<p className="load-label" role="status">در حال دریافت اطلاعات تکمیلی هتل…</p>}
    {displayed&&<>
      <div className={s.dialogPhoto}><TourPhoto key={photo} src={media(photo||displayed.image)} alt={displayed.alt||displayed.title}/></div>{gallery.length>1&&<div className={s.thumbnails}>{gallery.map((image,index)=><button type="button" key={image} aria-pressed={photo===image} aria-label={`تصویر ${(index+1).toLocaleString("fa-IR")} هتل`} onClick={()=>setPhoto(image)}><TourPhoto src={media(image)} alt="" thumbnail/></button>)}</div>}
      <div className={s.hotelFacts}><span><small>درجه هتل</small><b>{displayed.stars?`${displayed.stars.toLocaleString("fa-IR")} ستاره` : "اعلام نشده"}</b></span><span><small>موقعیت</small><b>{[displayed.country,displayed.province,displayed.city,displayed.district].filter(Boolean).join(" · ")||"اعلام نشده"}</b></span><span><small>تحویل / تخلیه اتاق</small><bdi>{displayed.check_in||"—"} / {displayed.check_out||"—"}</bdi></span></div>
      <nav className={s.hotelNav} aria-label="بخش‌های اطلاعات هتل"><a href="#tour-hotel-about">درباره هتل</a><a href="#tour-hotel-amenities">امکانات</a><a href="#tour-hotel-rules">قوانین اقامت</a></nav>
      <section id="tour-hotel-about"><h3>دربارهٔ {displayed.title}</h3><p className={s.multiline}>{displayed.body||displayed.summary||"معرفی تکمیلی ثبت نشده است."}</p>{displayed.address&&<p>آدرس: {displayed.address}</p>}{!!displayed.extra_fields?.length&&<dl className={s.hotelFacts}>{displayed.extra_fields.map(f=><div key={f.key}><dt>{f.label}</dt><dd>{f.value}</dd></div>)}</dl>}</section>
      <section id="tour-hotel-amenities"><h3>امکانات هتل</h3><ul className={s.amenities}>{displayed.amenities.split(/\r?\n/).filter(Boolean).map((a,i)=><li key={i}><span aria-hidden="true">✓</span>{a}</li>)}</ul>{!displayed.amenities&&<p>امکانات تکمیلی ثبت نشده است.</p>}</section>
      <section id="tour-hotel-rules"><h3>قوانین و شرایط اقامت</h3><p className={s.multiline}>{displayed.rules||"قوانین تکمیلی پیش از تأیید رزرو اعلام می‌شود."}</p>{displayed.refund_rules&&<><h4>لغو و استرداد</h4><p className={s.multiline}>{displayed.refund_rules}</p></>}{[displayed.local_charges,displayed.reception_documents,displayed.passport_notes,displayed.entry_requirements].filter(Boolean).map((t,i)=><p className={s.multiline} key={i}>{t}</p>)}</section><a href={recordPath("hotels", id, displayed.title, hotel?.latin_title)} target="_blank" rel="noopener noreferrer">صفحه کامل هتل ↗</a>
    </>}
  </div></dialog>;
}
