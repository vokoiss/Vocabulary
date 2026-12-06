import { writeFileSync } from "node:fs";
import { UNITS } from "../src/data/units.ts";
import { createSession, reduce, type Session } from "../src/lib/session.ts";

const unit = UNITS[0];
if (!unit) throw new Error("missing unit");
let session: Session = createSession(unit);
session = reduce(session, { type: "reveal" }, unit);

let guard = 0;
while (session.phase === "main" && guard < 80) {
  guard += 1;
  const pending = unit.items.findIndex((entry) => session.items[entry.id]?.status === "pending");
  if (pending < 0) {
    session = reduce(session, { type: "finish-pass" }, unit);
    break;
  }
  session = { ...session, index: pending };
  const entry = unit.items[pending];
  if (!entry) break;
  entry.words.forEach((word, wordIndex) => {
    session = reduce(session, { type: "focus-word", index: wordIndex }, unit);
    for (const char of word) session = reduce(session, { type: "type", char }, unit);
  });
  session = reduce(session, { type: "submit" }, unit);
  if (!session.success) {
    const runtime = session.items[entry.id];
    console.error("submit failed", entry.id, runtime?.input, entry.words, runtime?.wrong);
    break;
  }
  session = reduce(session, { type: "ack-success" }, unit);
}

const store = {
  version: 1,
  lastUnitId: unit.id,
  route: { name: "practice", unitId: unit.id },
  units: { [unit.id]: { session, lifetime: { attempted: 0, correctOnFirstSubmit: 0, revealed: 0, skipped: 0 } } },
};

writeFileSync("/tmp/vocab-retest.json", JSON.stringify(store));
console.log(JSON.stringify({ phase: session.phase, ids: session.retestIds, index: session.index, passes: session.retestPasses }));
