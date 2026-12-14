import { normalize, type Hotel } from "./hotel-model";
import { displayValue } from "@/lib/display-value";

export const emptyFilters = { search:"", city:"", stars:"", location:"", board:"", category:"", amenities:[] as string[] };
export type Filters = typeof emptyFilters;
export type Field = keyof Filters;
const split = (value:string) => (value || "").split(/[،,؛;•|\n]+/).map(displayValue).filter(Boolean);
export function values(h:Hotel,key:Field):string[] {
  const extra = (keys:string[]) => (h.extra_fields || []).filter(f=>keys.includes(f.key)).flatMap(f=>split(String(f.value)));
  switch(key) {
    case "search": return [h.title,h.latin_title].filter(Boolean);
    case "city": return [displayValue(h.city)].filter(Boolean);
    case "stars": return h.stars ? [String(h.stars)] : [];
    case "location": return [displayValue(h.district)].filter(Boolean);
    case "board": return [...h.rooms.flatMap(r=>split(r.board)),...extra(["service","avina_meal_services"])];
    case "amenities": return split(h.amenities);
    case "category": {
      const explicit=extra(["hotel_category","category","hotel_type"]);
      if(explicit.length) return explicit;
      const title=h.title+" "+h.latin_title;
      if(/\bcruise\b|کروز/i.test(title)) return ["کروز"];
      if(/\bresort\b|ریزورت/i.test(title)) return ["ریزورت"];
      if(/\bhotel(s)?\b|هتل/i.test(title)) return ["هتل"];
      return [];
    }
  }
}
export function filterChoices(stays:Hotel[],key:Field){
  return [...new Map(stays.flatMap(h=>values(h,key)).map(v=>[normalize(v),v])).values()]
    .sort((a,b)=>key==="stars"?Number(b)-Number(a):a.localeCompare(b,"fa"));
}
export function matchesHotel(h:Hotel,f:Filters){
  return (Object.keys(f) as Field[]).every(k=>{
    const term=f[k];
    if(!term.length) return true;
    const options=values(h,k).map(normalize);
    if(Array.isArray(term)) return term.every(v=>options.includes(normalize(v)));
    return k==="search"?options.some(v=>v.includes(normalize(term))):options.includes(normalize(term));
  });
}
