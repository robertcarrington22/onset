// A daily allowance, so a leaked app key can't run up the Claude bill. One
// counter for everyone and one per address, each holding a single number that
// deletes itself after the day ends. No words, audio or device id come near it.
import { DurableObject } from "cloudflare:workers";

// Rough relative cost of each call. A Practice session comes to about 50, and a
// turn in Talk to about 10.
export const COST = { "/api/transcribe": 2, "/api/speak": 1, "/api/chat": 4, "/api/coach": 8, "/api/lines": 8 };

export class Meter extends DurableObject {
  // Adds to today's count unless that would pass the limit.
  async spend(units, limit) {
    const day = new Date().toISOString().slice(0, 10);
    const now = (await this.ctx.storage.get("count")) ?? { day, used: 0 };
    const used = now.day === day ? now.used : 0;
    if (used + units > limit) return false;
    await this.ctx.storage.put("count", { day, used: used + units });
    if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(Date.now() + 26 * 3600 * 1000);
    return true;
  }

  async alarm() {
    const now = await this.ctx.storage.get("count");
    if (now?.day === new Date().toISOString().slice(0, 10)) await this.ctx.storage.setAlarm(Date.now() + 26 * 3600 * 1000);
    else await this.ctx.storage.deleteAll();
  }
}

// True when the call may go ahead. If the counter itself breaks, the call goes
// through: losing a meter for an hour beats losing someone's practice.
export async function allowed(env, path, address) {
  const units = COST[path];
  if (!env.METER || !units) return true;
  const ask = (name, limit) => env.METER.get(env.METER.idFromName(name)).spend(units, limit);
  try {
    if (!(await ask(`address:${address}`, Number(env.DAY_PER_ADDRESS) || 1500))) return false;
    if (await ask("everyone", Number(env.DAY_TOTAL) || 12000)) return true;
    console.error("[onset] the daily total is used up");
    return false;
  } catch (err) {
    console.error("[onset] meter", err);
    return true;
  }
}
