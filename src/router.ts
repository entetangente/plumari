import { useSyncExternalStore } from "react";

/** A small router. Addresses look like on the website (/de/rechnen/…), because the tools read them. */
type Place = { path: string; search: string; n: number };
let place: Place = { path: location.pathname, search: location.search, n: 0 };
const subs = new Set<() => void>();
const update = () => {
  place = { path: location.pathname, search: location.search, n: place.n + 1 };
  subs.forEach((f) => f());
};
window.addEventListener("popstate", update);

/** n goes up with every step, so new content for the tool that is already open starts it afresh. */
export function push(href: string) {
  history.pushState(null, "", href);
  update();
  document.getElementById("main")?.scrollTo(0, 0);
}
export function replace(href: string) {
  history.replaceState(null, "", href);
  update();
}
export const usePlace = () => useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => place);
