import {test,expect} from "vitest";
import {emptyFilters,matchesHotel,filterChoices} from "@/app/hotels/listing-filters";
import type {Hotel} from "@/app/hotels/hotel-model";
const hotels = [
 {title:"Amanda Cruise",latin_title:"Amanda",city:"هانوی",district:"مرکز",stars:4,rooms:[{board:"BB"}],amenities:"استخر، باشگاه"},
 {title:"Beach Resort",city:"دانانگ",district:"ساحل",stars:5,rooms:[],extra_fields:[{key:"service",value:"HB"}],amenities:"استخر"}
] as unknown as Hotel[];
for(const [field,value] of Object.entries({search:"AMANDA",city:"هانوی",location:"مرکز",stars:"4",board:"BB",category:"کروز",amenities:["استخر","باشگاه"]})){
 test(field,()=>expect(hotels.filter(h=>matchesHotel(h,{...emptyFilters,[field]:value}))).toEqual([hotels[0]]));
}
test("combined filters, unavailable combinations and reset",()=>{
 expect(filterChoices(hotels,"board")).toContain("HB");
 expect(hotels.filter(h=>matchesHotel(h,{...emptyFilters,board:"HB",city:"دانانگ"}))).toEqual([hotels[1]]);
 expect(hotels.filter(h=>matchesHotel(h,{...emptyFilters,stars:"4",city:"دانانگ"}))).toHaveLength(0);
 expect(hotels.filter(h=>matchesHotel(h,emptyFilters))).toHaveLength(2);
});
