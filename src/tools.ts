import { lazy, type ComponentType } from "react";

type App = ComponentType<{ mode?: string }>;
const load = import.meta.glob<{ default: App }>("../web/apps/*/app.tsx");
/** One lazy component per app folder. The catalog says which tool opens which app in which mode. */
export const APP_VIEWS: Record<string, App> = Object.fromEntries(Object.entries(load).map(([path, f]) => [path.split("/").at(-2)!, lazy(f)]));
