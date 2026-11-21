"use client";
import { useState } from "react";
import {filterValues,toggleFilter} from "@/lib/checkbox-filters";
import s from "./checkbox-filter.module.css";

export function CheckboxFilter({label,value,options,onChange,multiple=true,search=false}: {label:string;value:string;options:readonly (readonly [string,string])[];onChange:(value:string)=>void;multiple?:boolean;search?:boolean}) {
  const [query, setQuery] = useState("");
  const selected=filterValues(value), unique=[...new Map(options.filter(([id])=>!!id)).entries()];
  const visible = search ? unique.filter(([id]) => id.toLocaleLowerCase("fa").includes(query.trim().toLocaleLowerCase("fa"))) : unique;
  return <fieldset className={s.group}><legend>{label}</legend>
    {search && unique.length > 1 && <input type="search" value={query} onChange={event => setQuery(event.target.value)} aria-label={`جست‌وجوی ${label}`} />}
    <div className={s.options}>{visible.length ? visible.map(([id,title])=><label key={id} className={s.option}><input type="checkbox" checked={selected.includes(id)} onChange={()=>onChange(toggleFilter(value,id,multiple))}/><span>{title}</span></label>):<p className={s.empty}>گزینه‌ای در این بخش پیدا نشد.</p>}</div>
    {!!selected.length&&<button type="button" className={s.clear} onClick={()=>onChange("")}>پاک کردن انتخاب‌ها</button>}
  </fieldset>;
}
