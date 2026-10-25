import { describe, expect, it, vi, beforeEach } from "vitest";
import { datedConfigurationSchema, datedQuoteSchema, mixedMoney, partySchema } from "@/lib/dated-tour";
import { parseTourRequest } from "@/lib/tour-configuration";
import { purchaseDetails } from "@/lib/purchase-details";
vi.mock("server-only",()=>({}));
import { readTourPublicResponse } from "@/app/tours/tour-configuration-data";

const party={double:1,single:0,extra:0,child_bed:1,child_no_bed:0,infant:0};
const components=[{amount:"1250",currency:"EUR"},{amount:"18000000",currency:"IRT"}];
const departure={id:"d1",date:"2030-01-01",return_date:"2030-01-08",availability:"on_request",capacity:null};
const hotel={id:"rate1",departure_id:"d1",hotel_id:"hotel1",title:"هتل",image:"",stars:4,room:"Standard",board:"UALL",location:"LARA",categories:[{group:"double",label:"دوتخته",components}]};
const configuration={id:"tour1",title:"تور",version:1,mode:"dated",scope:"international",default_months:12,months:[3,4,6,9,12],price_basis:"کل اقامت",visa:{mode:"included",amount:0},departures:[departure],hotels:[hotel]};
const quote={tour_id:"tour1",version:1,mode:"dated",departure,hotel,party,travelers:2,installment_months:12,deposit_percent:30,components,
  lines:[{group:"double",label:"دوتخته",count:1,per_person:components,total:components},{group:"child_bed",label:"کودک با تخت",count:1,per_person:components,total:components}],exchange_rates:{EUR:{currency:"EUR",rate:100000,updated_at:"2030-01-01T00:00:00Z",revision:"r1"}},missing_rates:[],settlement:{cash:143000000,down_payment:42900000,monthly_installment:14000000,total:210900000,months:12,currency:"IRT"},fingerprint:"a".repeat(64)};
describe("dated tour contract",()=>{
  it("preserves every combined stay and one shared tariff through parsing and purchase summaries",()=>{
    const stays=[{...hotel,hotel_id:"kul",title:"Kuala Hotel",destination_id:"kul-city",destination:"کوالالامپور",nights:3},{...hotel,hotel_id:"sing",title:"Singapore Hotel",destination_id:"sing-city",destination:"سنگاپور",nights:4}];
    const combined={...hotel,title:"Kuala Hotel + Singapore Hotel",stays};
    const parsed=datedConfigurationSchema.parse({...configuration,hotels:[combined]});
    expect(parsed.hotels).toHaveLength(1);
    expect(parsed.hotels[0].stays).toHaveLength(2);
    expect(parsed.hotels[0].categories).toEqual(hotel.categories);
    const rows=purchaseDetails({tour:datedQuoteSchema.parse({...quote,hotel:combined})});
    expect(rows.find(r=>r.label==="اقامت ۱ پکیج")?.value).toContain("Kuala Hotel");
    expect(rows.find(r=>r.label==="اقامت ۲ پکیج")?.value).toContain("۴ شب");
    expect(datedConfigurationSchema.safeParse({...configuration,hotels:[{...combined,stays:[stays[0]]}]}).success).toBe(false);
  });
  beforeEach(()=>{vi.restoreAllMocks();process.env.ADMIN_API_ORIGIN="http://admin-api:8040";});
  it("accepts explicit tariffs and retains mixed amounts as strings",()=>{
    expect(datedConfigurationSchema.safeParse(configuration).success).toBe(true);
    expect(datedQuoteSchema.safeParse(quote).success).toBe(true);
    expect(mixedMoney(components as Parameters<typeof mixedMoney>[0])).toBe("€۱٬۲۵۰ + ۱۸٬۰۰۰٬۰۰۰ تومان");
    expect(mixedMoney([{amount:"42000000",currency:"IRT"},{amount:"402",currency:"USD"}])).toBe("$۴۰۲ + ۴۲٬۰۰۰٬۰۰۰ تومان");
    expect(partySchema.safeParse({...party,double:10}).success).toBe(false);
    expect(partySchema.safeParse({...party,double:0}).success).toBe(false);
    expect(datedQuoteSchema.safeParse({...quote,travelers:3}).success).toBe(false);
  });
  it("does not silently drop the passenger mixture from a purchase",()=>{
    const data=parseTourRequest({tour_id:"tour1",departure_id:"d1",transport_id:"priced-flight",hotel_option_id:"rate1",travelers:2,installment_months:12,accepted_fingerprint:"a".repeat(64),submission_key:"test-submission-key-123",party});
    expect(data?.party).toEqual(party);
  });
  it("validates and forwards the dated quote through the public proxy",async()=>{
    const fetcher=vi.spyOn(globalThis,"fetch").mockResolvedValue(Response.json(quote));
    const search=new URLSearchParams({departure:"d1",transport:"priced-flight",hotel:"rate1",months:"12",travelers:"2",party:JSON.stringify(party)});
    const response=await readTourPublicResponse("tour1","quote",search);
    expect(response.status).toBe(200);
    expect((await response.json()).party).toEqual(party);
    expect(new URL(String(fetcher.mock.calls[0][0])).searchParams.get("party")).toBe(JSON.stringify(party));
    search.append("party","{}");
    expect((await readTourPublicResponse("tour1","quote",search)).status).toBe(400);
  });
  it("shows frozen source prices and FX in customer purchase details",()=>{
    const rows=purchaseDetails({tour:quote});
    expect(rows.some(r=>r.label==="قیمت اصلی پکیج"&&r.value.includes(" + "))).toBe(true);
    expect(rows.some(r=>r.label==="نرخ هر EUR به تومان")).toBe(true);
  });
  it("keeps the operator's fixed round trip and accepts more than 200 hotel tariffs",async()=>{
    const transport={id:"priced-flight",title:"رفت‌وبرگشت ثابت",transport:"flight",carrier:"Company",return_carrier:"Company",carrier_image:"/admin/files/logo",return_carrier_image:"/admin/files/logo",origin:"تهران",destination:"کوش آداسی",origin_airport:"IKA",destination_airport:"ADB",outbound_number:"TEST101",return_number:"TEST102",outbound_time:"04:45",outbound_arrival_time:"07:45",return_time:"08:45",return_arrival_time:"11:45",travel_class:"اکونومی",luggage:30,capacity:null};
    const payload={...configuration,departures:[{...departure,transport},{...departure,id:"closed",availability:"sold_out"}],hotels:Array.from({length:250},(_,i)=>({...hotel,id:`rate${i}`}))};
    vi.spyOn(globalThis,"fetch").mockResolvedValue(Response.json(payload));
    const response=await readTourPublicResponse("tour1","configuration");
    expect(response.status).toBe(200);
    const result=await response.json();
    expect(result.hotels).toHaveLength(250);
    expect(result.departures[0].transport).toEqual(transport);
    expect(result.departures[1].availability).toBe("sold_out");
  });
});
