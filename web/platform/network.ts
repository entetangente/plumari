"use client";
/**
 * Network guard: counts every request this page makes that could carry data (fetch or XHR with a
 * body, beacons, WebSockets, any request to another site), so the "nothing sent" badge is measured,
 * not claimed. With the lock on, such requests fail here and in the service worker.
 * Encrypted settings sync (/api/sync) is counted on its own line, so the badge stays honest.
 */
export type NetStats = { sent: number; bytes: number; sync: number; syncBytes: number; blocked: number; loaded: number; locked: boolean; controlled: boolean };

let stats: NetStats = { sent: 0, bytes: 0, sync: 0, syncBytes: 0, blocked: 0, loaded: 0, locked: false, controlled: false };
const subs = new Set<() => void>();
const emit = (p: Partial<NetStats>) => {
  stats = { ...stats, ...p };
  subs.forEach((f) => f());
};
export const subscribeNet = (f: () => void) => {
  subs.add(f);
  return () => subs.delete(f);
};
export const getNet = () => stats;
const SERVER: NetStats = stats;
export const getNetServer = () => SERVER;

const LOCK = "plumari:netlock";
const isSync = (u: string) => {
  try {
    const url = new URL(u, location.href);
    return url.origin === location.origin && url.pathname.startsWith("/api/sync");
  } catch {
    return false;
  }
};
const sameOrigin = (u: string) => {
  try {
    return new URL(u, location.href).origin === location.origin;
  } catch {
    return false;
  }
};
function size(body: unknown): number {
  if (body == null) return 0;
  if (typeof body === "string") return new TextEncoder().encode(body).length;
  if (body instanceof Blob) return body.size;
  if (body instanceof ArrayBuffer) return body.byteLength;
  if (ArrayBuffer.isView(body)) return body.byteLength;
  if (body instanceof URLSearchParams) return new TextEncoder().encode(body.toString()).length;
  if (body instanceof FormData) {
    let n = 0;
    body.forEach((v) => (n += typeof v === "string" ? v.length : v.size));
    return n;
  }
  return 0;
}
/** Does this request carry data? Bodies always; plain page and code downloads from plumari itself do not. */
function carries(url: string, body: unknown) {
  // The development server's own traffic (hot reload, error overlay) is not user data.
  if (process.env.NODE_ENV !== "production" && sameOrigin(url) && /\/(__nextjs|_next\/)/.test(url)) return false;
  return body != null || !sameOrigin(url);
}
function count(url: string, body: unknown) {
  const b = size(body);
  if (isSync(url)) emit({ sync: stats.sync + 1, syncBytes: stats.syncBytes + b });
  else emit({ sent: stats.sent + 1, bytes: stats.bytes + b });
}
const blocks = (url: string) => stats.locked && !isSync(url);

let installed = false;
export function installNetworkGuard() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  stats = { ...stats, locked: localStorage.getItem(LOCK) === "1", controlled: !!navigator.serviceWorker?.controller };

  const f = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : String(input);
    const body = init?.body ?? (input instanceof Request && input.method !== "GET" && input.method !== "HEAD" ? "" : null);
    if (carries(url, body)) {
      if (blocks(url) && (body != null || !sameOrigin(url))) {
        emit({ blocked: stats.blocked + 1 });
        return Promise.reject(new TypeError("plumari: network locked"));
      }
      count(url, body);
    }
    return f(input, init);
  };

  const open = XMLHttpRequest.prototype.open;
  const send = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (this: XMLHttpRequest & { _u?: string }, method: string, url: string | URL, ...rest: unknown[]) {
    this._u = String(url);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (open as any).call(this, method, url, ...rest);
  };
  XMLHttpRequest.prototype.send = function (this: XMLHttpRequest & { _u?: string }, body?: Document | XMLHttpRequestBodyInit | null) {
    const url = this._u ?? "";
    if (carries(url, body ?? null)) {
      if (blocks(url)) {
        emit({ blocked: stats.blocked + 1 });
        throw new TypeError("plumari: network locked");
      }
      count(url, body);
    }
    return send.call(this, body);
  };

  if (navigator.sendBeacon) {
    const beacon = navigator.sendBeacon.bind(navigator);
    navigator.sendBeacon = (url: string | URL, data?: BodyInit | null) => {
      if (blocks(String(url))) {
        emit({ blocked: stats.blocked + 1 });
        return false;
      }
      count(String(url), data ?? "");
      return beacon(url, data);
    };
  }

  const WS = window.WebSocket;
  window.WebSocket = class extends WS {
    constructor(url: string | URL, protocols?: string | string[]) {
      if (process.env.NODE_ENV !== "production" && /\/_next\//.test(String(url))) {
        super(url, protocols);
        return;
      }
      if (stats.locked) {
        emit({ blocked: stats.blocked + 1 });
        throw new TypeError("plumari: network locked");
      }
      count(String(url), "");
      super(url, protocols);
    }
  } as typeof WebSocket;

  // Requests the page made before the guard ran or outside these APIs (images, scripts from elsewhere).
  try {
    const seen = (e: PerformanceEntry) => {
      const r = e as PerformanceResourceTiming;
      if (!sameOrigin(r.name) && !r.name.startsWith("data:") && !r.name.startsWith("blob:")) count(r.name, null);
      else emit({ loaded: stats.loaded + 1 });
    };
    performance.getEntriesByType("resource").forEach(seen);
    new PerformanceObserver((l) => l.getEntries().forEach((e) => (e as PerformanceResourceTiming).initiatorType !== "fetch" && (e as PerformanceResourceTiming).initiatorType !== "xmlhttprequest" && seen(e))).observe({ type: "resource" });
  } catch {}

  navigator.serviceWorker?.addEventListener("controllerchange", () => {
    emit({ controlled: !!navigator.serviceWorker.controller });
    tellWorker();
  });
  tellWorker();
}

function tellWorker() {
  navigator.serviceWorker?.controller?.postMessage({ type: "plumari:lock", on: stats.locked });
}

export function setNetworkLock(on: boolean) {
  localStorage.setItem(LOCK, on ? "1" : "0");
  emit({ locked: on });
  tellWorker();
}
