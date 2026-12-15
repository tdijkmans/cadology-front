import { setTimeout as pause } from "node:timers/promises";
import { speedhive } from "./packages/default/Cadology-Serverless/index.js";
import {
  initial,
  storage,
  sync,
  snapshot,
} from "./packages/default/Cadology-Serverless/haarlem.js";

const now = new Date();
const store = await storage(process.env.HAARLEM_STORAGE, now);
const state = (await store.read()) ?? initial(now);
const deadline = AbortSignal.timeout(480000);
await sync(state, now, async (path) => {
  await pause(500, undefined, { signal: deadline });
  return speedhive(path, deadline);
});
await store.write(state);
const { processed, pending, partial } = snapshot(state, now, "");
console.log({ processed, pending, partial });
