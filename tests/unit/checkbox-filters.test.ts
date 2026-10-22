import {describe,expect,it} from "vitest";
import {filterValues,matchesAnyFilter,matchesFilter,toggleFilter} from "@/lib/checkbox-filters";

describe("multi-select ticket filters",()=>{
  it("keeps old single-value links and safely encodes labels containing punctuation",()=>{
    expect(filterValues("company-1")).toEqual(["company-1"]);
    const selected=toggleFilter("company-1","نام، با | نشانه");
    expect(filterValues(selected)).toEqual(["company-1","نام، با | نشانه"]);
    expect(toggleFilter(selected,"company-1")).toBe("نام، با | نشانه");
    expect(toggleFilter("company-1","company-1")).toBe("");
  });
  it("ORs choices within a group and permits all when cleared",()=>{
    const selected=toggleFilter("0","3");
    expect(matchesFilter(selected,"0")).toBe(true);
    expect(matchesFilter(selected,"3")).toBe(true);
    expect(matchesFilter(selected,"1")).toBe(false);
    expect(matchesFilter("","any")).toBe(true);
    expect(matchesAnyFilter(selected,["1","3"])).toBe(true);
    expect(matchesAnyFilter(selected,["1","2"])).toBe(false);
  });
  it("supports a single optional checkbox group for a minimum threshold",()=>{
    expect(toggleFilter("15","20",false)).toBe("20");
    expect(toggleFilter("20","20",false)).toBe("");
    expect(filterValues('["a","a","b"]')).toEqual(["a","b"]);
    expect(filterValues('null')).toEqual(["null"]);
  });
});
