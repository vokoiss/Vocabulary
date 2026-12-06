import { useSyncExternalStore } from "react";
import { UNITS, unitById } from "../data/units.ts";
import { createSession, reduce, summarize, type Action, type Session } from "./session.ts";

const KEY = "vocabulary-desk-v1";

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

const EMPTY_COUNTERS: Counters = {
  attempted: 0,
  correctOnFirstSubmit: 0,
  revealed: 0,
  skipped: 0,
};

function emptyRecord(): UnitRecord {
  return { session: null, lifetime: { ...EMPTY_COUNTERS } };
}

function freshStore(): Store {
  return { version: 1, lastUnitId: null, route: { name: "outline" }, units: {} };
}

function addCounters(left: Counters, right: Counters): Counters {
  return {
    attempted: left.attempted + right.attempted,
    correctOnFirstSubmit: left.correctOnFirstSubmit + right.correctOnFirstSubmit,
    revealed: left.revealed + right.revealed,
    skipped: left.skipped + right.skipped,
  };
}

function countersFrom(session: Session): Counters {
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

function load(): Store {
  if (typeof localStorage === "undefined") return freshStore();
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return freshStore();
    const parsed = JSON.parse(raw) as Partial<Store>;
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
      const session =
        record.session && sessionMatches(record.session, unit.id) ? record.session : null;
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
  } catch {
    return freshStore();
  }
}

let state: Store = load();
const listeners = new Set<() => void>();

function persist() {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // The desk still works for this visit if storage is full.
  }
}

function emit() {
  persist();
  for (const listener of listeners) listener();
}

export function getState(): Store {
  return state;
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useStore(): Store {
  return useSyncExternalStore(subscribe, getState, getState);
}

function update(recipe: (store: Store) => Store) {
  state = recipe(state);
  emit();
}

function commitDone(record: UnitRecord): UnitRecord {
  if (!record.session || record.session.phase !== "done" || record.session.countsCommitted) return record;
  return {
    lifetime: addCounters(record.lifetime, countersFrom(record.session)),
    session: { ...record.session, countsCommitted: true },
  };
}

export function setRoute(route: Route) {
  update((store) => ({ ...store, route }));
}

export function openUnit(unitId: string) {
  update((store) => {
    const unit = unitById(unitId);
    const record = store.units[unitId] ?? emptyRecord();
    const session = record.session ?? createSession(unit);
    return {
      ...store,
      lastUnitId: unitId,
      route: { name: "practice", unitId },
      units: { ...store.units, [unitId]: { ...record, session } },
    };
  });
}

export function continuePractice() {
  const id = state.lastUnitId ?? UNITS[0]?.id;
  if (!id) return;
  openUnit(id);
}

export function restartUnit(unitId: string) {
  update((store) => {
    const unit = unitById(unitId);
    const record = store.units[unitId] ?? emptyRecord();
    let lifetime = record.lifetime;
    if (record.session && !record.session.countsCommitted) {
      lifetime = addCounters(lifetime, countersFrom(record.session));
    }
    return {
      ...store,
      lastUnitId: unitId,
      route: { name: "practice", unitId },
      units: {
        ...store.units,
        [unitId]: { lifetime, session: createSession(unit) },
      },
    };
  });
}

export function dispatchPractice(unitId: string, action: Action) {
  update((store) => {
    const record = store.units[unitId];
    if (!record?.session) return store;
    const unit = unitById(unitId);
    const session = reduce(record.session, action, unit);
    const next = commitDone({ ...record, session });
    return {
      ...store,
      lastUnitId: unitId,
      units: { ...store.units, [unitId]: next },
    };
  });
}

export function displayStats(record: UnitRecord | undefined): Counters {
  if (!record) return { ...EMPTY_COUNTERS };
  if (!record.session || record.session.countsCommitted) return record.lifetime;
  return addCounters(record.lifetime, countersFrom(record.session));
}

export function hasPracticed(store: Store): boolean {
  return UNITS.some((unit) => {
    const stats = displayStats(store.units[unit.id]);
    return stats.attempted + stats.revealed + stats.skipped + stats.correctOnFirstSubmit > 0;
  });
}
