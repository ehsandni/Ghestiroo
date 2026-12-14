import {useRef,useState} from "react";
import type {Hotel} from "./hotel-model";
import {emptyFilters,filterChoices,type Field,type Filters} from "./listing-filters";
import {TourSymbol} from "../tours/tour-symbol";
import s from "../tours/phone-hotel-filters.module.css";
const labels={search:"نام هتل",city:"شهر",stars:"تعداد ستاره",location:"منطقهٔ هتل",board:"وعده‌های غذایی",category:"دسته‌بندی هتل",amenities:"امکانات هتل"};
const fields=Object.keys(labels) as Field[];
function Icon({field}:{field:Field}) {
  if (field==="board" || field==="amenities") return <TourSymbol name={field==="board"?"meal":"hotel"} size={16}/>;
  const paths = {
    stars:"m12 2 3 6.5 7 1-5 5 1 7-6-3.5-6 3.5 1-7-5-5 7-1Z",
    location:"M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
    city:"M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
    category:"M2 5l5 6 5-8 5 8 5-6-3 13H5ZM5 21h14",
    search:"M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6"
  };
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true"><path d={paths[field]}/></svg>;
}

export function PhoneHotelFilters({stays, applied, apply}:{stays:Hotel[]; applied:Filters; apply:(value:Filters)=>void}) {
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
  return <details className={s.panel}><summary>فیلتر هتل‌ها{fields.some(k=>applied[k].length)?" • فعال":""}</summary><form className={s.grid} aria-label="فیلترهای تکمیلی هتل" onSubmit={event=>{
    event.preventDefault();
    if (sheet.current?.open) { if(field==="search") choose(term.trim()); return; }
    apply(draft);event.currentTarget.closest("details")?.removeAttribute("open");
  }}>
    {fields.map(key=>{

      const value = draft[key];
      return <button type="button" className={s.field} key={key} data-half={key==="stars" || key==="location"}
        aria-haspopup="dialog" aria-label={labels[key]+(value.length ? "، "+value : "")}
        onClick={()=>{setField(key);setChecked(draft.amenities);setTerm(draft.search);sheet.current?.showModal();if(key==="search") requestAnimationFrame(()=>sheet.current?.querySelector("input")?.focus());}}>
        <Icon field={key}/><span>{value.length ? Array.isArray(value) ? value.join("، ") : label(key,value) : labels[key]}</span>
      </button>;
    })}
    <button className={s.apply}>اعمال فیلترها</button>
    {(fields.some(key=>draft[key].length || applied[key].length)) && <button type="button" className={s.reset} onClick={()=>{setDraft(emptyFilters);apply(emptyFilters);}}>پاک‌کردن فیلترها</button>}
    <dialog ref={sheet} className={s.sheet} aria-label={labels[field]} onClick={e=>{if(e.target===e.currentTarget) sheet.current?.close();}}>
      <div key={field}>
        <header><button type="button" aria-label="بستن" onClick={()=>sheet.current?.close()}>×</button>{labels[field]}</header>
        <div className={s.list}>
          {field==="search" ? <input type="search" aria-label="نام هتل" placeholder="نام هتل" value={term} onChange={e=>setTerm(e.target.value)}/> :
          !filterChoices(stays,field).length ? <p role="status">اطلاعاتی برای این فیلتر ثبت نشده است.</p> :
          field==="amenities" ? filterChoices(stays,field).map(item=><label key={item}><input type="checkbox" checked={checked.includes(item)} onChange={e=>setChecked(e.target.checked ? [...checked,item] : checked.filter(v=>v!==item))}/>{item}</label>) :
          ["",...filterChoices(stays,field)].map(item=><button type="button" key={item} aria-pressed={draft[field]===item} onClick={()=>choose(item)}>
            {label(field,item)||"همه"}{draft[field]===item && <span aria-hidden="true">✓</span>}
          </button>)}
        </div>
        {(field==="amenities" || field==="search") && <footer><button type="button" className={s.apply} onClick={()=>choose(field==="amenities"?checked:term.trim())}>{field==="amenities"?"تأیید امکانات":"تأیید جست‌وجو"}</button></footer>}
      </div>
    </dialog>
  </form></details>;
}
