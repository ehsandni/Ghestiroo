import type { DatedConfiguration, FareGroup, Party } from "@/lib/dated-tour";

export function hotelParty(party: Party, hotel: DatedConfiguration["hotels"][number]): Party {
  const next = { ...party };
  const available = (group: FareGroup) => hotel.categories.some(rate => rate.group === group);
  for (const group of Object.keys(next) as FareGroup[]) {
    if (!available(group)) next[group] = 0;
  }
  if (next.double % 2) {
    next.double--;
    if (available("single")) next.single++;
    else if (Object.values(next).reduce((sum, count) => sum + count, 0) <= 7) next.double += 2;
  }
  if (!next.double && !next.single && !next.extra) {
    if (available("single")) next.single = 1;
    else if (available("extra")) next.extra = 1;
    else if (available("double") && Object.values(next).reduce((sum,count) => sum + count, 0) <= 7) next.double = 2;
  }
  return next;
}
