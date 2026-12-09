import type { HassEntities, HassEntity } from "home-assistant-js-websocket";

/** The layout's outdoor sensor, set by App so every view shows the same outdoor temperature. */
export const outdoor = $state({ entity: "", feelsFirst: false, weather: "", feelsLike: "" });

/** The outdoor sensor when it has a number, otherwise the weather entity's temperature. */
export function outdoorTemp(entities: HassEntities, weather: HassEntity | undefined) {
  const s = outdoor.entity ? entities[outdoor.entity] : undefined;
  const v = parseFloat(s?.state ?? "");
  if (!Number.isNaN(v)) return { value: v, unit: (s?.attributes.unit_of_measurement as string) ?? "°" };
  const t = weather?.attributes.temperature;
  return typeof t === "number" ? { value: t, unit: (weather?.attributes.temperature_unit as string) ?? "°" } : undefined;
}
