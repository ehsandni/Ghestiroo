"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { parseSearchSettings, searchNames, type SearchService, type SearchSettings, type SearchSurface } from "@/lib/search-boxes";
import type { HomeServiceSearchData } from "@/lib/home-service-search";
import { SearchSettingsProvider } from "./managed-search";
import { VisaSearch } from "./visa-search";
import { ConceptSearch } from "./concept-interactions";
import { TourSearch } from "@/app/tours/tour-search";
import { filtersFrom as tourFilters } from "@/app/tours/tour-model";
import { FlightSearchPanel } from "@/app/flights/flight-search-panel";
import type { FlightSearchValues } from "@/app/flights/flight-search-form";
import { defaultPassengers } from "@/lib/flight-passengers";
import { TrainSearchForm } from "@/app/trains/train-search";
import { filtersFrom as trainFilters } from "@/app/trains/train-model";
import { BusSearchPanel } from "./buses/search-panel";
import { initialFilters as busFilters } from "@/app/buses/model";
import { HotelSearchForm } from "@/app/hotels/hotel-search-form";
import { initialHotelFilters } from "@/app/hotels/hotel-model";
import trainStyles from "@/app/trains/trains.module.css";
import s from "./search-box-preview.module.css";

export function SearchBoxPreview({ surface, channel, editing, data, initial }: { surface: SearchSurface; channel: string; editing: boolean; data: HomeServiceSearchData; initial: SearchSettings }) {
  const [settings, setSettings] = useState(initial), [activeService, setActiveService] = useState<SearchService>("tour");
  const ref = useRef<HTMLDivElement>(null);
  const [flight, setFlight] = useState<FlightSearchValues>({ scope: "international", origin: "", destination: "", departure: "", returnDate: "", tripType: "round-trip", months: data.flight.defaultMonths, passengers: defaultPassengers() });
  const [train, setTrain] = useState(() => trainFilters({ trip: "round" }));
  const [bus, setBus] = useState(() => busFilters({ scope: "domestic", trip: "round" }));
  const [hotel, setHotel] = useState(() => initialHotelFilters({ scope: "international" }));
  const [stay, setStay] = useState(data.hotel.stay);
  const post = (message: Record<string, unknown>) => { if (window.parent !== window && channel) window.parent.postMessage({ source: "ghestiroo-search-preview", surface, channel, ...message }, location.origin); };
  useEffect(() => {
    function receive(event: MessageEvent) {
      if (window.parent === window || event.source !== window.parent || event.origin !== location.origin || event.data?.source !== "ghestiroo-search-admin" || event.data.channel !== channel || event.data.surface !== surface || event.data.type !== "settings") return;
      setSettings(parseSearchSettings(surface, event.data.settings));
      if (Object.hasOwn(searchNames, event.data.activeService)) setActiveService(event.data.activeService);
    }
    window.addEventListener("message", receive); post({ type: "ready" });
    const observer = new ResizeObserver(() => post({ type: "height", height: ref.current?.getBoundingClientRect().height || 300 }));
    if (ref.current) observer.observe(ref.current);
    return () => { window.removeEventListener("message", receive); observer.disconnect(); };
    // The iframe identity is immutable for the lifetime of this component.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channel, surface]);
  const noop = () => {};
  function blockSubmit(event: FormEvent) { event.preventDefault(); event.stopPropagation(); }
  return <div ref={ref} className={s.preview} data-search-box-preview onSubmitCapture={blockSubmit} onClickCapture={event => { if ((event.target as HTMLElement).closest("a")) event.preventDefault(); }}>
    <SearchSettingsProvider surface={surface} settings={settings} editing={editing} activeService={activeService} selectService={service => post({ type: "service", service })} toggle={key => post({ type: "toggle", key })}>
      {!settings.enabled && !editing ? <p className={s.empty}>سرچ‌باکس در این صفحه نمایش داده نمی‌شود.</p> : surface === "home" ? <ConceptSearch variant="luxury-minimal" withHero previewOnly showScopeSelector serviceSearch={data} />
        : surface === "tours" ? <TourSearch filters={tourFilters({ type: "international" })} title="سفر بعدی‌ات را پیدا کن" today={data.tour.today} options={data.tour.optionsByScope.international} />
          : surface === "flights" ? <FlightSearchPanel value={flight} routes={data.flight.routes} today={data.flight.today} onChange={setFlight} onScopeChange={scope => setFlight(current => ({ ...current, scope }))} onSubmit={noop} />
            : surface === "trains" ? <section className={trainStyles.searchPanel}><TrainSearchForm catalog={data.train.catalog} filters={train} onChange={patch => setTrain(current => ({ ...current, ...patch }))} onError={noop} onSubmit={noop} /></section>
              : surface === "buses" ? <BusSearchPanel catalog={data.bus.catalog} filters={bus} today={data.bus.today} error="" onChange={setBus} onError={noop} onSubmit={noop} onScopeChange={scope => setBus(current => ({ ...current, scope }))} />
                : surface === "hotels" ? <HotelSearchForm filters={hotel} stay={stay} options={data.hotel.optionsByScope[hotel.scope]} today={data.hotel.today} onDestinationChange={destination => setHotel(current => ({ ...current, destination }))} onApply={setStay} onScopeChange={scope => setHotel(current => ({ ...current, scope }))} /> : <VisaSearch data={data.visa} />}
    </SearchSettingsProvider>
  </div>;
}
