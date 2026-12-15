import { createHmac, randomBytes } from "node:crypto";

const local = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Amsterdam",
});
const date = (value) => local.format(new Date(value));
const key = (salt, code) =>
  createHmac("sha256", salt).update(code.trim().toUpperCase()).digest("hex");
export function season(now) {
  const d = date(now);
  return Number(d.slice(0, 4)) - (d.slice(5, 7) < "07" ? 1 : 0);
}

// A single writer owns this private object. Never persist rider names or chip codes.
export async function storage(config, now) {
  const { bucket, accessKeyId, secretAccessKey } = JSON.parse(config);
  if (!/^[a-z0-9-]{3,63}$/.test(bucket) || !accessKeyId || !secretAccessKey)
    throw Error("Invalid storage configuration");
  const { AwsClient } = await import("aws4fetch");
  const client = new AwsClient({
    accessKeyId,
    secretAccessKey,
    service: "s3",
    region: "ams3",
    retries: 0,
  });
  const url =
    "https://" +
    bucket +
    ".ams3.digitaloceanspaces.com/haarlem/" +
    season(now) +
    ".json";
  return {
    async read() {
      const response = await client.fetch(url, {
        signal: AbortSignal.timeout(12000),
      });
      if (response.status === 404) return null;
      if (!response.ok) throw Error("Could not read standings");
      const data = await response.json();
      if (data.year !== season(now) || !data.entries || !data.salt)
        throw Error("Invalid standings");
      return data;
    },
    async write(data) {
      const response = await client.fetch(url, {
        method: "PUT",
        body: JSON.stringify(data),
        headers: { "Content-Type": "application/json", "x-amz-acl": "private" },
        signal: AbortSignal.timeout(20000),
      });
      if (!response.ok) throw Error("Could not save standings");
    },
  };
}

export function initial(now) {
  const year = season(now);
  return {
    year,
    salt: randomBytes(32).toString("hex"),
    entries: {},
    scans: {},
    skipped: 0,
  };
}

// Refresh the newest page and walk older pages with overlap on successive runs.
// A rolling rescan also discovers sessions that moved between pages during sync.
export async function sync(state, now, get, budget = 120) {
  const current = Number(date(now).slice(0, 4));
  const start = state.year + "-07-01";
  if (state.year !== season(now)) throw Error("Wrong season");
  for (let year = current; year >= state.year; year--) {
    const scan = (state.scans[year] ??= { offset: 0, complete: false });
    const page = async (offset) => {
      const result = await get(
        "/locations/2822/activities?year=" +
          year +
          "&count=100&offset=" +
          offset +
          "&order=desc",
      );
      if (
        result.location?.id !== 2822 ||
        !Array.isArray(result.activities) ||
        !Number.isSafeInteger(result.activityCount)
      )
        throw Error("Invalid Haarlem page");
      let boundary = false;
      for (const a of result.activities) {
        const day = date(a.startTime);
        if (day < start) {
          if (a.endTime && date(a.endTime) < start) boundary = true;
          continue;
        }
        if (!Number.isSafeInteger(a.id)) throw Error("Invalid activity");
        if (!a.chipCode?.trim()) {
          state.skipped = true;
          continue;
        }
        const rider = key(state.salt, a.chipCode);
        const old = state.entries[a.id];
        const end = a.endTime || null;
        if (
          !old ||
          old.end !== end ||
          old.rider !== rider ||
          old.day !== day ||
          !end
        ) {
          state.entries[a.id] = {
            rider,
            day,
            end,
            laps: old?.rider === rider ? old.laps : null,
            pending: true,
          };
        }
      }
      const size = result.activities.length;
      return {
        total: result.activityCount,
        size,
        done: boundary || offset + size >= result.activityCount,
      };
    };
    const first = await page(0);
    const shift = Math.max(0, first.total - (scan.total ?? first.total));
    scan.total = first.total;
    let offset = scan.offset ? scan.offset + shift : 0;
    if (offset >= first.total || first.done) offset = 0;
    const batch = offset ? await page(offset) : first;
    if (batch.done) scan.complete = true;
    scan.offset = batch.done ? 0 : offset + Math.max(1, batch.size - 10);
  }
  const queue = Object.entries(state.entries)
    .filter(([, e]) => e.pending)
    .sort(
      ([, a], [, b]) =>
        (a.failures ?? 0) - (b.failures ?? 0) || b.day.localeCompare(a.day),
    );
  let failures = 0;
  for (const [id, e] of queue.slice(0, budget)) {
    try {
      const value = await get("/training/activities/" + id + "/sessions");
      const laps = value?.stats?.lapCount;
      if (!Number.isSafeInteger(laps) || laps < 0)
        throw Error("Missing lap count");
      e.laps = laps;
      e.pending = false;
      delete e.failures;
    } catch (error) {
      if (error.status === 503) throw error;
      e.failures = (e.failures ?? 0) + 1;
      if (++failures >= 3) break;
    }
  }
  state.updated = now.toISOString();
}

export function snapshot(state, now, code) {
  const mine = key(state.salt, code);
  const today = date(now);
  const riders = new Map();
  let pending = 0,
    processed = 0;
  for (const entry of Object.values(state.entries)) {
    if (entry.pending) pending++;
    if (entry.laps == null) continue;
    processed++;
    if (!entry.laps) continue;
    const id = entry.rider;
    const row = riders.get(id) ?? {
      name: "Rijder " + id.slice(0, 8).toUpperCase(),
      laps: 0,
      today: 0,
      mine: mine === id,
    };
    row.laps += entry.laps;
    if (entry.day === today) row.today += entry.laps;
    riders.set(id, row);
  }
  let rank = 0;
  const rows = [...riders.values()]
    .sort((a, b) => b.laps - a.laps || a.name.localeCompare(b.name))
    .map((row, i, list) => {
      if (row.laps !== list[i - 1]?.laps) rank = i + 1;
      return { ...row, rank };
    });
  const scanned =
    Object.keys(state.scans).length ===
      Number(today.slice(0, 4)) - state.year + 1 &&
    Object.values(state.scans).every((s) => s.complete);
  return {
    rows,
    processed,
    pending,
    partial: !scanned || !!pending || !!state.skipped,
    updated: state.updated,
  };
}
