import Link from "next/link";
import type { Metadata } from "next";
import { getCurrentUser } from "@/lib/auth";
import { getProfile } from "@/app/account/profile-repository";
import { getProfileCompletion } from "@/app/account/profile-model";
import { readTrains } from "../train-data";
import { filtersFrom, parseCounts, queryFor, offerForMonths } from "../train-model";
import { TrainPassengerForm } from "./passenger-form";
import s from "../trains.module.css";
export const metadata: Metadata = {
  title: "اطلاعات مسافران قطار",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";
export default async function TrainPassengers({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [params, catalog, user] = await Promise.all([
    searchParams,
    readTrains().catch(() => null),
    getCurrentUser(),
  ]);
  const query = Object.fromEntries(
    Object.entries(params).filter(
      (e): e is [string, string] => typeof e[1] === "string",
    ),
  );
  const ids = (query.legs || "").split(","),
    counts = parseCounts(query),
    filters = filtersFrom(query, catalog?.default_months ?? 6);
  const offers = ids.map((id) => catalog?.offers.find((o) => o.id === id));
  const back = `/trains?${queryFor(filters)}`;
  if (
    !catalog ||
    !counts ||
    !ids.length ||
    ids.length > 2 ||
    new Set(ids).size !== ids.length ||
    offers.some((o) => !o)
  )
    return (
      <div className={`${s.page} ${s.passengerPage}`}>
        <div className={s.container}>
          <h1>انتخاب سفر در دسترس نیست</h1>
          <p>برنامه یا ترکیب مسافران معتبر نیست. جست‌وجو را تازه کنید.</p>
          <Link href={back}>بازگشت به انتخاب قطار</Link>
        </div>
      </div>
    );
  let ready = false;
  if (user) {
    try {
      ready = getProfileCompletion(await getProfile(user.id)).isComplete;
    } catch {
      ready = false;
    }
  }
  return (
    <TrainPassengerForm
      key={JSON.stringify(query)}
      offers={offers.filter((o) => o !== undefined).map((o) => offerForMonths(o, filters.months))}
      counts={counts}
      privateCompartment={filters.private}
      months={filters.months}
      back={back}
      query={{ ...query, months: String(filters.months) }}
      today={catalog.today}
      ready={ready}
      signedIn={Boolean(user)}
    />
  );
}
