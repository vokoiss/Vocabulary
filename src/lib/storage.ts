import { useSyncExternalStore } from "react";
import { UNITS, unitById } from "../data/units.ts";
import { createSession, reduce, type Action } from "./session.ts";
import {
  EMPTY_COUNTERS,
  addCounters,
  countersFrom,
  emptyRecord,
  freshStore,
  parseStore,
  type Counters,
  type Route,
  type Store,
  type UnitRecord,
} from "./store-shape.ts";

export type { Counters, Route, Store, UnitRecord } from "./store-shape.ts";

const KEY = "vocabulary-desk-v1";

let state: Store = freshStore();
let ready = false;
let mode: "remote" | "local" = "local";
let saving = false;
let pending = false;
const listeners = new Set<() => void>();

function loadLocal(): Store {
  if (typeof localStorage === "undefined") return freshStore();
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return freshStore();
    return parseStore(JSON.parse(raw));
  } catch {
    return freshStore();
  }
}

function writeLocal() {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // The desk still works for this visit if storage is full.
  }
}

async function flushRemote() {
  if (saving) return;
  saving = true;
  try {
    while (pending) {
      pending = false;
      const body = JSON.stringify(state);
      const response = await fetch("/api/progress", {
        method: "PUT",
        cache: "no-store",
        headers: { "content-type": "application/json", accept: "application/json" },
        body,
      });
      if (!response.ok) break;
    }
  } catch {
    // The next edit tries again. localStorage stays the offline fallback only.
  } finally {
    saving = false;
    if (pending) void flushRemote();
  }
}

function persist() {
  if (mode === "remote") {
    pending = true;
    void flushRemote();
    return;
  }
  writeLocal();
}

function notify() {
  for (const listener of listeners) listener();
}

function emit() {
  persist();
  notify();
}

async function boot() {
  try {
    const response = await fetch("/api/progress", {
      cache: "no-store",
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(8000),
    });
    if (response.ok) {
      mode = "remote";
      state = parseStore(await response.json());
      ready = true;
      notify();
      return;
    }
  } catch {
    // No progress server: keep this browser's local copy.
  }
  mode = "local";
  state = loadLocal();
  ready = true;
  notify();
}

if (typeof window !== "undefined") void boot();
else ready = true;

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

export function useReady(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => ready,
    () => true,
  );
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
