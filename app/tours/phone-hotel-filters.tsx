import { useRef, useState } from "react";
import { displayValue } from "@/lib/display-value";
import { normalizePersian } from "./tour-model";
import { TourSymbol } from "./tour-symbol";
import s from "./phone-hotel-filters.module.css";

type Stay = { stars:number; location:string; board:string; room:string; title:string; amenities?:string };
export const emptyFilters = { stars:"", location:"", board:"", room:"", search:"", amenities:[] as string[] };
type Filters = typeof emptyFilters;
type Field = keyof Filters;
const labels = { stars:"تعداد ستاره", location:"منطقهٔ هتل", board:"وعده‌های غذایی", room:"نوع اتاق", amenities:"امکانات هتل", search:"جست‌وجوی هتل" };
const features = (stay:Stay) => displayValue(stay.amenities).split(/[،,؛;•\n]+/).map(displayValue).filter(Boolean);
const fields = Object.keys(labels) as Field[];

export function filterChoices(stays:Stay[], key:Field) {
  const values = stays.flatMap(stay =>
    key==="amenities" ? features(stay) : key==="search" ? [] :
    [key==="stars" ? String(stay.stars || "") : displayValue(stay[key])]).filter(Boolean);
  const unique = new Map<string,string>();
  for (const value of values) {
    const normalized = normalizePersian(value);
    if (normalized && !unique.has(normalized)) unique.set(normalized,value);
  }
  return [...unique.values()]
    .sort((a,b)=>key==="stars" ? Number(b)-Number(a) : a.localeCompare(b,"fa"));
}

export function matchesStay(stay:Stay, f:Filters) {
  return (!f.stars || String(stay.stars) === f.stars)
    && (!f.location || normalizePersian(displayValue(stay.location)) === normalizePersian(f.location))
    && (!f.board || normalizePersian(displayValue(stay.board)) === normalizePersian(f.board))
    && (!f.room || normalizePersian(displayValue(stay.room)) === normalizePersian(f.room))
    && (!f.search || normalizePersian([stay.title,stay.room,stay.location].join(" ")).includes(normalizePersian(f.search)))
    && f.amenities.every(item => features(stay).some(value => normalizePersian(value) === normalizePersian(item)));
}

function Icon({field}:{field:Field}) {
  if (field==="board" || field==="amenities") return <TourSymbol name={field==="board"?"meal":"hotel"} size={16}/>;
  const paths = {
    stars:"m12 2 3 6.5 7 1-5 5 1 7-6-3.5-6 3.5 1-7-5-5 7-1Z",
    location:"M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
    room:"M3 19V5m0 11h18v3M3 12h18v4M7 12V8h13v4",
    search:"M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6"
  };
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true"><path d={paths[field]}/></svg>;
}

export function PhoneHotelFilters({stays, applied, apply}:{stays:Stay[]; applied:Filters; apply:(value:Filters)=>void}) {
  const [draft,setDraft] = useState(applied);
  const [field,setField] = useState<Field>("stars");
  const [checked,setChecked] = useState<string[]>([]);
  const [term,setTerm] = useState("");
  const sheet = useRef<HTMLDialogElement>(null);
  const label = (key:Field,value:string) => key==="stars" && value ? Number(value).toLocaleString("fa-IR")+" ستاره" : value;
  function choose(value:string|string[]) {
    setDraft({...draft,[field]:value});
    sheet.current?.close();
  }
  return <form className={s.grid} aria-label="فیلترهای تکمیلی هتل" onSubmit={event=>{
    event.preventDefault();
    if (sheet.current?.open) { if(field==="search") choose(term.trim()); return; }
    apply(draft);
  }}>
    {fields.map(key=>{
      if(key!=="search" && !filterChoices(stays,key).length) return null;
      const value = draft[key];
      return <button type="button" className={s.field} key={key} data-half={key==="stars" || key==="location"}
        aria-haspopup="dialog" aria-label={labels[key]+(value.length ? "، "+value : "")}
        onClick={()=>{setField(key);setChecked(draft.amenities);setTerm(draft.search);sheet.current?.showModal();}}>
        <Icon field={key}/><span>{value.length ? Array.isArray(value) ? value.join("، ") : label(key,value) : labels[key]}</span>
      </button>;
    })}
    <button className={s.apply}>اعمال فیلترها</button>
    {(fields.some(key=>draft[key].length || applied[key].length)) && <button type="button" className={s.reset} onClick={()=>{setDraft(emptyFilters);apply(emptyFilters);}}>پاک‌کردن فیلترها</button>}
    <dialog ref={sheet} className={s.sheet} aria-label={labels[field]} onClick={e=>{if(e.target===e.currentTarget) sheet.current?.close();}}>
      <div key={field}>
        <header><button type="button" aria-label="بستن" onClick={()=>sheet.current?.close()}>×</button>{labels[field]}</header>
        <div className={s.list}>
          {field==="search" ? <input type="search" aria-label="نام هتل یا اتاق" placeholder="نام هتل یا اتاق" value={term} onChange={e=>setTerm(e.target.value)}/> :
          field==="amenities" ? filterChoices(stays,field).map(item=><label key={item}><input type="checkbox" checked={checked.includes(item)} onChange={e=>setChecked(e.target.checked ? [...checked,item] : checked.filter(v=>v!==item))}/>{item}</label>) :
          ["",...filterChoices(stays,field)].map(item=><button type="button" key={item} aria-pressed={draft[field]===item} onClick={()=>choose(item)}>
            {label(field,item)||"همه"}{draft[field]===item && <span aria-hidden="true">✓</span>}
          </button>)}
        </div>
        {(field==="amenities" || field==="search") && <footer><button type="button" className={s.apply} onClick={()=>choose(field==="amenities"?checked:term.trim())}>{field==="amenities"?"تأیید امکانات":"تأیید جست‌وجو"}</button></footer>}
      </div>
    </dialog>
  </form>;
}
