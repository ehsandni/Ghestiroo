export type Clocks = Map<string, Intl.DateTimeFormat>;

// Public tickets use local wall clocks. Resolve them in the declared zone, independent
// of the server's own zone. Invalid zones, impossible dates and DST gaps are not offers.
export function localInstant(day: string, time: string, zone: string, clocks: Clocks) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) return null;
  const wall = Date.parse(day + "T" + time + ":00Z");
  if (!Number.isFinite(wall) || new Date(wall).toISOString().slice(0, 10) !== day) return null;
  try {
    let clock = clocks.get(zone);
    if (!clock) {
      clock = new Intl.DateTimeFormat("sv-SE", { timeZone: zone, year: "numeric", month: "2-digit",
        day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
      clocks.set(zone, clock);
    }
    let instant = wall;
    for (let attempt = 0; attempt < 3; attempt++) {
      const shown = clock.format(instant);
      if (shown === day + " " + time) return instant;
      instant += wall - Date.parse(shown.replace(" ", "T") + ":00Z");
    }
  } catch { return null; }
  return null;
}
