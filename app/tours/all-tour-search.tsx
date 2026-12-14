"use client";
import { LoadingPlaceholder } from "@/components/loading-placeholder";
import {useId,useState} from "react";
import {HomeTourSearch} from "@/components/home-tour-search";
import {useHomeSearchData} from "@/components/use-home-search-data";
import type {Scope} from "./tour-model";
import s from "./all-tour-search.module.css";
export function AllTourSearch(){
 const [scope,setScope]=useState<Scope>("international"),id=useId();
 const {data,error,pending,retry}=useHomeSearchData("tour",true);
 return <section className={s.box} aria-label="جست‌وجوی سفر" aria-busy={pending}>
 <div className={s.scope} role="radiogroup" aria-label="نوع تور">{(["domestic","international"] as const).map((value)=><label key={value}><input type="radio" name={id} checked={scope===value} onChange={()=>setScope(value)}/>{value==="domestic"?"داخلی":"خارجی"}</label>)}</div>
 {data.tour?<HomeTourSearch scope={scope} data={data.tour}/>:error?<div role="alert">{error}<button type="button" onClick={retry}>تلاش دوباره</button></div>:<LoadingPlaceholder layout="search" service="tour" label="در حال دریافت گزینه‌های تور…" />}
 </section>;
}