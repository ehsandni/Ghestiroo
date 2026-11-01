"use client";
import {filterValues,toggleFilter} from "@/lib/checkbox-filters";
import s from "./checkbox-filter.module.css";

export function CheckboxFilter({label,value,options,onChange,multiple=true}: {label:string;value:string;options:readonly (readonly [string,string])[];onChange:(value:string)=>void;multiple?:boolean}) {
  const selected=filterValues(value), unique=[...new Map(options.filter(([id])=>!!id)).entries()];
  return <fieldset className={s.group}><legend>{label}</legend>
    <div className={s.options}>{unique.length ? unique.map(([id,title])=><label key={id} className={s.option}><input type="checkbox" checked={selected.includes(id)} onChange={()=>onChange(toggleFilter(value,id,multiple))}/><span>{title}</span></label>):<p className={s.empty}>گزینه‌ای در این بخش ثبت نشده است.</p>}</div>
    {!!selected.length&&<button type="button" className={s.clear} onClick={()=>onChange("")}>پاک کردن انتخاب‌ها</button>}
  </fieldset>;
}
