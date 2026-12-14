"use client";

import { createContext, startTransition, useContext, useOptimistic, type ReactNode } from "react";
import { usePhoneLayout } from "./use-phone-layout";
import { defaultSearchSettings, searchControlKey, searchControls, searchFieldVisible, type SearchService, type SearchSettings, type SearchSurface } from "@/lib/search-boxes";
import s from "./managed-search.module.css";
import { shown, cleanSearchQuery, cleanSearchHref } from "@/lib/search-box-filters";

type SearchContext = { surface: SearchSurface; settings: SearchSettings; editing?: boolean; activeService?: SearchService; selectService?: (service: SearchService) => void; toggle?: (key: string) => void };
const Context = createContext<SearchContext | null>(null);
export function SearchSettingsProvider({ children, ...value }: SearchContext & { children: ReactNode }) { return <Context.Provider value={value}>{children}</Context.Provider>; }
export function useManagedSearch(service: SearchService | "home") {
  const context = useContext(Context), surface = context?.surface || ({ tour: "tours", flight: "flights", train: "trains", bus: "buses", hotel: "hotels", visa: "visas", smart: "home", home: "home" } as const)[service];
  const settings = context?.settings || defaultSearchSettings;
  const policy = { surface, settings };
  const isShown = (field: string) => service === "home" ? searchFieldVisible(settings, surface, service, field) : shown(policy, service, field);
  return { ...context, surface, settings, managed: Boolean(context), isShown, visible: (field: string) => Boolean(context?.editing) || isShown(field), enabled: Boolean(context?.editing) || settings.enabled, key: (field: string) => searchControlKey(surface, service, field), cleanQuery: (query: Record<string, string | string[] | undefined>): Record<string, string> => service === "home" ? Object.fromEntries(Object.entries(query).filter((entry): entry is [string, string] => typeof entry[1] === "string")) : cleanSearchQuery(policy, service, query), cleanHref: (href: string) => service === "home" ? href : cleanSearchHref(policy, service, href) };
}
export function ManagedSearchBox({ service, children, className = "" }: { service: SearchService | "home"; children: ReactNode; className?: string }) {
  const config = useManagedSearch(service);
  const phone = usePhoneLayout();
  const [pending, setPending] = useOptimistic(false);
  if (!config.managed) return <>{children}</>;
  if (!config.enabled) return null;
  return <div className={`${s.box} ${className}`} data-managed-search={service}
    data-search-pending={pending || undefined} aria-busy={pending || undefined}
    onSubmitCapture={pending ? event => { event.preventDefault(); event.stopPropagation(); } : undefined}
    onSubmit={service === "home" || config.editing ? undefined : () => {
      // Join the navigation started by the form. Validation-only submissions settle immediately.
      startTransition(() => setPending(true));
    }}
    data-search-surface={config.surface} data-phone-ready={phone || undefined} data-search-editing={config.editing || undefined}>{children}</div>;
}
export function SearchItem({ service, field, children }: { service: SearchService | "home"; field: string; children: ReactNode }) {
  const config = useManagedSearch(service);
  if (!config.managed) return <>{children}</>;
  if (!config.visible(field)) return null;
  const key = config.key(field), control = searchControls(config.surface).find(control => control.id === key);
  if (!control) return <>{children}</>;
  return <div className={s.item} data-search-item={key} data-field-key={field} data-layout={control.kind} data-edit={config.editing || undefined} data-visible={config.isShown(field)}>
    {config.editing ? <><div className={s.editContent} inert={control.kind !== "group"}>{children}</div><button className={s.toggle} data-group={control.kind === "group" || undefined} type="button" aria-label={`${config.isShown(field) ? "عدم نمایش" : "نمایش"} ${control.label}`} aria-pressed={config.isShown(field)} onClick={event => { event.preventDefault(); event.stopPropagation(); config.toggle?.(key); }}><span aria-hidden="true">{config.isShown(field) ? "−" : "+"}</span><small>{config.isShown(field) ? "عدم نمایش" : "نمایش"}</small></button></> : children}
  </div>;
}
