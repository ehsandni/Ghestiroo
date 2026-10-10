import { describe, expect, it } from "vitest";
import { comparisonCurrency, filterOffers, initialFilters, localDay, matchesPlace, normalize, placeOptions, validDate, type BusOffer } from "@/app/buses/model";
function service(id="one", change:Partial<BusOffer>={}):BusOffer {
  return { id, revision:"v1",title:id,scope:"domestic",company:{id:"company",title:"آزمون"},vehicle:null,origin:{id:"west",title:"غرب",city_id:"tehran",city:"تهران",address:"آزمایشی",timezone:"Asia/Tehran",country:"IR"},destination:{id:"kaveh",title:"کاوه",city_id:"isfahan",city:"اصفهان",address:"آزمایشی",timezone:"Asia/Tehran",country:"IR"},boarding:null,alighting:null,departure:"2030-01-10T20:00:00Z",departure_date:"2030-01-10",arrival:"2030-01-11T02:00:00Z",arrival_approximate:true,duration_minutes:360,availability:"on_request",capacity:null,inventory_mode:"manual",inventory_updated:null,inventory_until:null,layout:null,seat_states:[],max_passengers:6,policy:null,currency:"IRT",unit_quote:null,extras:[],amenities:["تهویه"],terms:{},stops:[],...change };
}
describe("bus routes and filters",()=>{
  it("keeps city and terminal identities separate and covers multiple terminals",()=>{
    const one=service(),two=service("two",{origin:{...one.origin,id:"south",title:"جنوب"}});
    expect(placeOptions([one,two],"origin")).toHaveLength(3);
    expect(filterOffers([one,two],initialFilters({origin:"city:tehran"}))).toHaveLength(2);
    expect(filterOffers([one,two],initialFilters({origin:"terminal:west"}))).toHaveLength(1);
    expect(matchesPlace(one.origin,"تهران")).toBe(false);
  });
  it("normalizes Persian/Arabic characters and validates calendar dates",()=>{
    expect(normalize("پايانه‌ كاوه")).toBe(normalize("پایانه کاوه"));
    expect(validDate("2030-02-30")).toBe(false);expect(validDate("2030-01-10")).toBe(true);
  });
  it("distinguishes missing service, sold out and unknown capacity",()=>{
    const one=service(),full=service("full",{availability:"sold_out",capacity:0});
    expect(filterOffers([one,full],initialFilters({date:"2030-01-11"}))).toEqual([]);
    expect(filterOffers([one,full],initialFilters({availability:"sold_out"}))).toEqual([full]);
    expect(one.capacity).toBeNull();
  });
  it("does not compare foreign currencies and puts unknown durations last",()=>{
    const usd=service("usd",{currency:"USD",duration_minutes:null}),eur=service("eur",{currency:"EUR",duration_minutes:100});
    expect(comparisonCurrency([usd,eur])).toBeNull();
    expect(filterOffers([usd,eur],initialFilters({sort:"duration"})).map(o=>o.id)).toEqual(["eur","usd"]);
    expect(filterOffers([usd,eur],initialFilters({budget:"1"}))).toHaveLength(2);
  });
  it("uses local date at midnight and preserves incoming passenger count",()=>{
    expect(localDay("2030-01-10T21:00:00Z","Asia/Tehran")).toBe("2030-01-11");
    expect(initialFilters({travelers:"4"}).travelers).toBe("4");
  });
});
