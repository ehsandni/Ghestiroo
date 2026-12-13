export type TravelerParty = { adults: number; children: number; infants: number };

export const travelerAgeGroups = [
  { key: "adults", label: "بزرگسال", age: "۱۲ سال و بیشتر" },
  { key: "children", label: "کودک", age: "از ۲ تا کمتر از ۱۲ سال" },
  { key: "infants", label: "نوزاد", age: "کمتر از ۲ سال" },
] as const;

export function travelerTotal({ adults, children, infants }: TravelerParty) {
  return adults + children + infants;
}

export function readTravelerParty(total: number, query: Partial<Record<keyof TravelerParty, string>>): TravelerParty {
  const party = { adults: Number(query.adults), children: Number(query.children), infants: Number(query.infants) };
  return travelerAgeGroups.every(({ key }) => /^\d+$/.test(query[key] ?? ""))
    && party.adults >= 1 && travelerTotal(party) === total
    ? party
    : { adults: total, children: 0, infants: 0 };
}

export function travelerPartyParams(party: TravelerParty) {
  return { adults: String(party.adults), children: String(party.children), infants: String(party.infants) };
}
