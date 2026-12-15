"use client";
import {useId,useState} from "react";
import {HomeTourSearch} from "@/components/home-tour-search";
import type { HomeTourSearchData } from "@/lib/home-stay-search";
import type {Scope} from "./tour-model";
import s from "./all-tour-search.module.css";
export function AllTourSearch({data}: {data: HomeTourSearchData}){
 const [scope,setScope]=useState<Scope>("international"),id=useId();
 return <section className={s.box} aria-label="جست‌وجوی سفر">
 <div className={s.scope} role="radiogroup" aria-label="نوع تور">{(["domestic","international"] as const).map((value)=><label key={value}><input type="radio" name={id} checked={scope===value} onChange={()=>setScope(value)}/>{value==="domestic"?"داخلی":"خارجی"}</label>)}</div>
 <HomeTourSearch scope={scope} data={data}/>
 </section>;
}
