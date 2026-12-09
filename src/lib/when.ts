import { hourOnly, loc, t } from "./i18n.svelte";
// An hour of the forecast, said the way a person would: "6 PM", or "6 PM tomorrow" once it is past
// midnight. At 8 PM, "Rain from 6 PM" alone reads like rain that already started and stopped.

const hourText = (d: Date) => hourOnly(d);

function dayOffset(d: Date, now = new Date()) {
  const a = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const b = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  return Math.round((b - a) / 86_400_000);
}

/** "6 PM", "6 PM tomorrow" or "6 PM Thu". */
export function hourWhen(at: number | string | Date, now = new Date()) {
  const d = new Date(at);
  const days = dayOffset(d, now);
  if (days <= 0) return hourText(d);
  if (days === 1) return t("{hour} tomorrow", { hour: hourText(d) });
  return `${hourText(d)} ${d.toLocaleDateString(loc(), { weekday: "short" })}`;
}

/** Short form for a small button: "6 PM", "Tmrw 6 PM" or "Thu 6 PM". */
export function hourWhenShort(at: number | string | Date, now = new Date()) {
  const d = new Date(at);
  const days = dayOffset(d, now);
  // "1 AM" stays together on a narrow button, so it never breaks as "Tmrw 1 / AM".
  const hour = hourText(d).replace(/ /g, "\u00a0");
  if (days <= 0) return hour;
  return days === 1 ? t("Tmrw {hour}", { hour }) : `${d.toLocaleDateString(loc(), { weekday: "short" })} ${hour}`;
}
