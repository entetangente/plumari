import { run, type RunIn } from "./lib";

/** Runs patterns away from the page, so a pattern that never finishes can be stopped. */
self.onmessage = (e: MessageEvent<RunIn & { id: number }>) => {
  const { id, ...input } = e.data;
  self.postMessage({ id, started: true });
  self.postMessage({ id, ...run(input) });
};
