import { describe, expect, it } from "vitest";
import { emptyFilters, filterChoices, matchesStay } from "@/app/tours/phone-hotel-filters";

const stays = [
  { title:"Plaza", stars:4, location:"کیش", board:"BB", room:"Standard", amenities:"استخر، پارکینگ؛ باشگاه" },
  { title:"Beach", stars:5, location:"لارا", board:"ALL", room:"Suite", amenities:"پارکینگ\nاستخر کودک" },
  { title:"Central", stars:0, location:"", board:"", room:"", amenities:undefined },
];
const results = (filters:Partial<typeof emptyFilters>) =>
  stays.filter(stay=>matchesStay(stay,{...emptyFilters,...filters})).map(stay=>stay.title);

describe("mobile tour hotel filters",()=>{
  it.each<[string,Partial<typeof emptyFilters>,string[]]>([
    ["no filters",{},["Plaza","Beach","Central"]],
    ["stars",{stars:"5"},["Beach"]],
    ["location",{location:"کیش"},["Plaza"]],
    ["meal",{board:"ALL"},["Beach"]],
    ["room",{room:"Standard"},["Plaza"]],
    ["exact amenity",{amenities:["استخر"]},["Plaza"]],
    ["shared amenity",{amenities:["پارکینگ"]},["Plaza","Beach"]],
    ["all selected amenities",{amenities:["پارکینگ","استخر کودک"]},["Beach"]],
    ["no shared match",{amenities:["باشگاه","استخر کودک"]},[]],
    ["case and spaces",{search:"  pLAz "},["Plaza"]],
    ["Arabic variants",{search:"كيش"},["Plaza"]],
    ["room search",{search:"sui"},["Beach"]],
    ["unknown name",{search:"Madrid"},[]],
    ["all filters",{stars:"4",location:"کیش",room:"Standard",board:"BB",amenities:["پارکینگ","باشگاه"],search:"plaza"},["Plaza"]],
    ["incompatible filters",{stars:"4",board:"ALL"},[]],
  ])("%s",(_,filter,expected)=>expect(results(filter)).toEqual(expected));
});

it("merges spelling variants without merging distinct amenities",()=>{
  const rows = ["وای فای رایگان","وای‌فای رایگان","واي  فاي رايگان","وای‌فای پولی"].map(amenities=>({...stays[0],amenities}));
  expect(filterChoices(rows,"amenities")).toHaveLength(2);
  expect(rows.map(row=>matchesStay(row,{...emptyFilters,amenities:["وای‌فای رایگان"]}))).toEqual([true,true,true,false]);
});

it("uses the same comparison for displayed options and matches",()=>{
  const rows = [stays[0],{...stays[0],room:"STANDARD",board:"bb",location:"كيش"}];
  for(const key of ["room","board","location"] as const) {
    const choices = filterChoices(rows,key);
    expect(choices).toHaveLength(1);
    expect(rows.every(row=>matchesStay(row,{...emptyFilters,[key]:choices[0]}))).toBe(true);
  }
});
