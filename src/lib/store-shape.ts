import { UNITS, unitById } from "../data/units.ts";
import { createSession, summarize, type Session } from "./session.ts";

export type Counters = {
  attempted: number;
  correctOnFirstSubmit: number;
  revealed: number;
  skipped: number;
};

export type UnitRecord = {
  session: Session | null;
  lifetime: Counters;
};

export type Route =
  | { name: "outline" }
  | { name: "path" }
  | { name: "stats" }
  | { name: "practice"; unitId: string };

export type Store = {
  version: 1;
  lastUnitId: string | null;
  route: Route;
  units: Record<string, UnitRecord>;
};

export const EMPTY_COUNTERS: Counters = {
  attempted: 0,
  correctOnFirstSubmit: 0,
  revealed: 0,
  skipped: 0,
};

export function emptyRecord(): UnitRecord {
  return { session: null, lifetime: { ...EMPTY_COUNTERS } };
}

export function freshStore(): Store {
  return { version: 1, lastUnitId: null, route: { name: "outline" }, units: {} };
}

export function addCounters(left: Counters, right: Counters): Counters {
  return {
    attempted: left.attempted + right.attempted,
    correctOnFirstSubmit: left.correctOnFirstSubmit + right.correctOnFirstSubmit,
    revealed: left.revealed + right.revealed,
    skipped: left.skipped + right.skipped,
  };
}

export function countersFrom(session: Session): Counters {
  const sum = summarize(session);
  return {
    attempted: sum.attempted,
    correctOnFirstSubmit: sum.correctOnFirstSubmit,
    revealed: sum.revealed,
    skipped: sum.skipped,
  };
}

function readCounters(value: unknown): Counters {
  const record = value && typeof value === "object" ? (value as Partial<Counters>) : {};
  const num = (input: unknown) =>
    typeof input === "number" && Number.isFinite(input) && input >= 0 ? Math.floor(input) : 0;
  return {
    attempted: num(record.attempted),
    correctOnFirstSubmit: num(record.correctOnFirstSubmit),
    revealed: num(record.revealed),
    skipped: num(record.skipped),
  };
}

function sessionMatches(session: Session, unitId: string): boolean {
  const unit = UNITS.find((entry) => entry.id === unitId);
  if (!unit || session.unitId !== unit.id) return false;
  if (session.phase !== "main" && session.phase !== "retest" && session.phase !== "done") return false;
  if (!session.items) return false;
  for (const entry of unit.items) {
    const runtime = session.items[entry.id];
    if (!runtime) return false;
    if (!Array.isArray(runtime.input) || runtime.input.length !== entry.words.length) return false;
    if (!Array.isArray(runtime.wrong) || runtime.wrong.length !== entry.words.length) return false;
  }
  if (session.phase === "retest" && !Array.isArray(session.retestIds)) return false;
  return true;
}

function readRoute(value: unknown): Route {
  if (!value || typeof value !== "object") return { name: "outline" };
  const route = value as { name?: string; unitId?: string };
  if (route.name === "outline" || route.name === "path" || route.name === "stats") {
    return { name: route.name };
  }
  if (route.name === "practice" && route.unitId && UNITS.some((unit) => unit.id === route.unitId)) {
    return { name: "practice", unitId: route.unitId };
  }
  return { name: "outline" };
}

export function parseStore(value: unknown): Store {
  if (!value || typeof value !== "object") return freshStore();
  const parsed = value as Partial<Store>;
  const store = freshStore();
  store.route = readRoute(parsed.route);
  store.lastUnitId =
    typeof parsed.lastUnitId === "string" && UNITS.some((unit) => unit.id === parsed.lastUnitId)
      ? parsed.lastUnitId
      : null;
  const units = parsed.units && typeof parsed.units === "object" ? parsed.units : {};
  for (const unit of UNITS) {
    const record = (units as Record<string, UnitRecord>)[unit.id];
    if (!record) continue;
    const lifetime = readCounters(record.lifetime);
    const session = record.session && sessionMatches(record.session, unit.id) ? record.session : null;
    if (!session && lifetime.attempted + lifetime.revealed + lifetime.skipped + lifetime.correctOnFirstSubmit === 0) {
      continue;
    }
    store.units[unit.id] = { session, lifetime };
  }
  if (store.route.name === "practice") {
    const unit = unitById(store.route.unitId);
    const record = store.units[unit.id] ?? emptyRecord();
    if (!record.session) {
      store.units[unit.id] = { ...record, session: createSession(unit) };
    }
  }
  return store;
}
