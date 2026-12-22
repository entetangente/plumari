import { push, replace, usePlace } from "~/router";

const router = { push, replace, back: () => history.back(), forward: () => history.forward(), refresh: () => {}, prefetch: () => {} };
export const useRouter = () => router;
export const usePathname = () => usePlace().path;
export const useSearchParams = () => new URLSearchParams(usePlace().search);
