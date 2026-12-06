import type { Unit, VocabItem } from "../data/types.ts";
import { gradeWords, normalizeToken } from "./grade.ts";

export type ItemStatus = "pending" | "passed" | "skipped" | "retest";
export type Notice = "new-word" | "revealed-retest" | null;
export type Phase = "main" | "retest" | "done";

export type ItemRuntime = {
  input: string[];
  cursor: number;
  status: ItemStatus;
  revealedThisRound: boolean;
  wrong: boolean[];
  error: boolean;
  newWord: boolean;
  attempted: boolean;
  recordedFirst: boolean;
  firstSubmitCorrect: boolean;
  revealed: boolean;
  skipped: boolean;
  enteredRetest: boolean;
};

export type Session = {
  unitId: string;
  phase: Phase;
  index: number;
  retestIds: string[];
  items: Record<string, ItemRuntime>;
  retestPasses: number;
  success: boolean;
  successTick: number;
  notice: Notice;
  countsCommitted: boolean;
};

export type Action =
  | { type: "type"; char: string }
  | { type: "backspace" }
  | { type: "space" }
  | { type: "submit" }
  | { type: "reveal" }
  | { type: "skip" }
  | { type: "new-word" }
  | { type: "prev" }
  | { type: "next" }
  | { type: "focus-word"; index: number }
  | { type: "finish-pass" }
  | { type: "ack-success" };

export type Summary = {
  total: number;
  attempted: number;
  correctOnFirstSubmit: number;
  revealed: number;
  skipped: number;
  passed: number;
  practiced: number;
  retested: number;
};

export function createSession(unit: Unit): Session {
  const items: Record<string, ItemRuntime> = {};
  for (const entry of unit.items) {
    items[entry.id] = blankRuntime(entry.words.length);
  }
  return {
    unitId: unit.id,
    phase: "main",
    index: 0,
    retestIds: [],
    items,
    retestPasses: 0,
    success: false,
    successTick: 0,
    notice: null,
    countsCommitted: false,
  };
}

function blankRuntime(wordCount: number): ItemRuntime {
  return {
    input: Array.from({ length: wordCount }, () => ""),
    cursor: 0,
    status: "pending",
    revealedThisRound: false,
    wrong: Array.from({ length: wordCount }, () => false),
    error: false,
    newWord: false,
    attempted: false,
    recordedFirst: false,
    firstSubmitCorrect: false,
    revealed: false,
    skipped: false,
    enteredRetest: false,
  };
}

export function currentItem(session: Session, unit: Unit): VocabItem | null {
  if (session.phase === "done") return null;
  if (session.phase === "retest") {
    const id = session.retestIds[session.index];
    return unit.items.find((entry) => entry.id === id) ?? null;
  }
  return unit.items[session.index] ?? null;
}

export function summarize(session: Session): Summary {
  const list = Object.values(session.items);
  const attempted = list.filter((item) => item.attempted).length;
  return {
    total: list.length,
    attempted,
    correctOnFirstSubmit: list.filter((item) => item.firstSubmitCorrect).length,
    revealed: list.filter((item) => item.revealed).length,
    skipped: list.filter((item) => item.skipped).length,
    passed: list.filter((item) => item.status === "passed").length,
    practiced: list.filter((item) => item.status === "passed" || item.status === "skipped").length,
    retested: list.filter((item) => item.enteredRetest).length,
  };
}

export function finishOffer(session: Session, unit: Unit): string | null {
  if (session.success || session.phase === "done") return null;
  if (session.phase === "main") {
    if (unit.items.some((entry) => session.items[entry.id]?.status === "pending")) return null;
    const needsRetest = unit.items.some((entry) => session.items[entry.id]?.status === "retest");
    return needsRetest ? "进入再测" : "完成本单元";
  }
  if (session.retestIds.some((id) => isUnsettled(session, id))) return null;
  const again = session.retestIds.some((id) => needsAnotherPass(session, id));
  return again ? "继续再测" : "完成本单元";
}

export function reduce(session: Session, action: Action, unit: Unit): Session {
  if (action.type === "ack-success") {
    if (!session.success) return session;
    return advanceAfterResolve({ ...session, success: false, notice: null }, unit);
  }
  if (session.success || session.phase === "done") return session;

  switch (action.type) {
    case "type":
      return editCurrent(session, unit, (runtime, entry) => {
        const cursor = clamp(runtime.cursor, entry.words.length);
        const input = runtime.input.slice();
        input[cursor] = `${input[cursor] ?? ""}${action.char}`;
        const wrong = runtime.wrong.slice();
        wrong[cursor] = false;
        return { ...runtime, input, cursor, wrong, error: wrong.some(Boolean) };
      });
    case "backspace":
      return editCurrent(session, unit, (runtime, entry) => {
        const input = runtime.input.slice();
        const wrong = runtime.wrong.slice();
        let cursor = clamp(runtime.cursor, entry.words.length);
        if ((input[cursor] ?? "").length > 0) {
          input[cursor] = input[cursor].slice(0, -1);
          wrong[cursor] = false;
        } else if (cursor > 0) {
          cursor -= 1;
          input[cursor] = input[cursor].slice(0, -1);
          wrong[cursor] = false;
        }
        return { ...runtime, input, cursor, wrong, error: wrong.some(Boolean) };
      });
    case "space":
      return editCurrent(session, unit, (runtime, entry) => {
        const cursor = clamp(runtime.cursor, entry.words.length);
        const typed = runtime.input[cursor] ?? "";
        const alias = entry.aliases?.find(
          (candidate) =>
            candidate.start === cursor &&
            candidate.forms.some((form) => normalizeToken(form) === normalizeToken(typed)),
        );
        let next = cursor;
        if (alias) {
          const landed = cursor + alias.count;
          next = landed >= entry.words.length ? entry.words.length - 1 : landed;
        } else if (cursor < entry.words.length - 1) {
          next = cursor + 1;
        }
        return { ...runtime, cursor: next };
      });
    case "focus-word":
      return editCurrent(session, unit, (runtime, entry) => ({
        ...runtime,
        cursor: clamp(action.index, entry.words.length),
      }));
    case "submit":
      return submit(session, unit);
    case "reveal":
      return editCurrent(
        session,
        unit,
        (runtime) => ({
          ...runtime,
          revealed: true,
          revealedThisRound: true,
          status: "retest",
          skipped: false,
        }),
        { notice: null },
      );
    case "skip":
      return advanceAfterResolve(
        editCurrent(
          session,
          unit,
          (runtime) => ({
            ...runtime,
            status: "skipped",
            skipped: true,
            error: false,
            wrong: runtime.wrong.map(() => false),
          }),
          { notice: null },
        ),
        unit,
      );
    case "new-word":
      return editCurrent(
        session,
        unit,
        (runtime) => ({
          ...runtime,
          newWord: true,
          skipped: false,
          error: false,
          status: session.phase === "retest" && runtime.status === "passed" ? "passed" : "retest",
        }),
        { notice: "new-word" },
      );
    case "prev":
      return move(session, -1, unit);
    case "next":
      return move(session, 1, unit);
    case "finish-pass":
      return finishPass(session, unit);
    default:
      return session;
  }
}

function editCurrent(
  session: Session,
  unit: Unit,
  update: (runtime: ItemRuntime, entry: VocabItem) => ItemRuntime,
  patch: Partial<Session> = {},
): Session {
  const entry = currentItem(session, unit);
  if (!entry) return session;
  const runtime = session.items[entry.id];
  if (!runtime) return session;
  return {
    ...session,
    ...patch,
    items: {
      ...session.items,
      [entry.id]: update(runtime, entry),
    },
  };
}

function submit(session: Session, unit: Unit): Session {
  const entry = currentItem(session, unit);
  if (!entry) return session;
  const runtime = session.items[entry.id];
  if (!runtime) return session;
  const mask = gradeWords(runtime.input, entry.words, entry.aliases);
  const correct = mask.every(Boolean);
  const wrong = mask.map((ok) => !ok);
  const nextRuntime: ItemRuntime = {
    ...runtime,
    wrong: correct ? runtime.wrong.map(() => false) : wrong,
    error: !correct,
    attempted: true,
    recordedFirst: true,
    firstSubmitCorrect: runtime.recordedFirst ? runtime.firstSubmitCorrect : correct && !runtime.revealed,
  };

  if (!correct) {
    return {
      ...session,
      notice: null,
      items: { ...session.items, [entry.id]: nextRuntime },
    };
  }

  if (runtime.revealedThisRound) {
    nextRuntime.status = "retest";
    return {
      ...session,
      notice: "revealed-retest",
      items: { ...session.items, [entry.id]: nextRuntime },
    };
  }

  if (session.phase === "main" && runtime.newWord) {
    nextRuntime.status = "retest";
  } else {
    nextRuntime.status = "passed";
  }

  return {
    ...session,
    notice: null,
    success: true,
    successTick: session.successTick + 1,
    items: { ...session.items, [entry.id]: nextRuntime },
  };
}

function move(session: Session, direction: -1 | 1, unit: Unit): Session {
  const cleared = { ...session, notice: null };
  if (session.phase === "main") {
    const last = unit.items.length - 1;
    if (direction < 0) {
      return session.index <= 0 ? cleared : { ...cleared, index: session.index - 1 };
    }
    if (session.index < last) return { ...cleared, index: session.index + 1 };
    const pending = unit.items.findIndex((entry) => session.items[entry.id]?.status === "pending");
    if (pending >= 0) return { ...cleared, index: pending };
    return beginRetestOrDone(cleared, unit);
  }

  const last = session.retestIds.length - 1;
  if (direction < 0) {
    return session.index <= 0 ? cleared : { ...cleared, index: session.index - 1 };
  }
  if (session.index < last) return { ...cleared, index: session.index + 1 };
  const unsettled = session.retestIds.findIndex((id) => isUnsettled(session, id));
  if (unsettled >= 0) return { ...cleared, index: unsettled };
  return beginNextRetestPassOrDone(cleared);
}

function finishPass(session: Session, unit: Unit): Session {
  if (finishOffer(session, unit) === null) return session;
  const cleared = { ...session, notice: null };
  if (session.phase === "main") return beginRetestOrDone(cleared, unit);
  return beginNextRetestPassOrDone(cleared);
}

function advanceAfterResolve(session: Session, unit: Unit): Session {
  if (session.phase === "main") {
    const pending = unit.items
      .map((entry, index) => (session.items[entry.id]?.status === "pending" ? index : -1))
      .filter((index) => index >= 0);
    if (pending.length === 0) return beginRetestOrDone(session, unit);
    const after = pending.find((index) => index > session.index);
    return { ...session, index: after ?? pending[0] ?? 0 };
  }

  const unsettled = session.retestIds
    .map((id, index) => (isUnsettled(session, id) ? index : -1))
    .filter((index) => index >= 0);
  if (unsettled.length === 0) return beginNextRetestPassOrDone(session);
  const after = unsettled.find((index) => index > session.index);
  return { ...session, index: after ?? unsettled[0] ?? 0 };
}

function beginRetestOrDone(session: Session, unit: Unit): Session {
  const queue = unit.items
    .filter((entry) => session.items[entry.id]?.status === "retest")
    .map((entry) => entry.id);
  if (queue.length === 0) {
    return { ...session, phase: "done", success: false, notice: null, index: 0 };
  }
  return {
    ...session,
    phase: "retest",
    index: 0,
    retestIds: queue,
    items: resetForRetest(session.items, queue),
    retestPasses: session.retestPasses + 1,
    success: false,
    notice: null,
  };
}

function beginNextRetestPassOrDone(session: Session): Session {
  const again = session.retestIds.filter((id) => needsAnotherPass(session, id));
  if (again.length === 0) {
    return { ...session, phase: "done", success: false, notice: null };
  }
  return {
    ...session,
    phase: "retest",
    index: 0,
    retestIds: again,
    items: resetForRetest(session.items, again),
    retestPasses: session.retestPasses + 1,
    success: false,
    notice: null,
  };
}

function resetForRetest(
  items: Record<string, ItemRuntime>,
  ids: string[],
): Record<string, ItemRuntime> {
  const next = { ...items };
  for (const id of ids) {
    const runtime = next[id];
    if (!runtime) continue;
    const count = runtime.input.length;
    next[id] = {
      ...runtime,
      input: Array.from({ length: count }, () => ""),
      cursor: 0,
      revealedThisRound: false,
      wrong: Array.from({ length: count }, () => false),
      error: false,
      status: "retest",
      enteredRetest: true,
    };
  }
  return next;
}

function isUnsettled(session: Session, id: string): boolean {
  const runtime = session.items[id];
  if (!runtime) return false;
  if (runtime.status === "passed" || runtime.status === "skipped") return false;
  if (runtime.revealedThisRound) return false;
  return true;
}

function needsAnotherPass(session: Session, id: string): boolean {
  const runtime = session.items[id];
  if (!runtime) return false;
  return runtime.status !== "passed" && runtime.status !== "skipped" && runtime.revealedThisRound;
}

function clamp(index: number, length: number): number {
  if (length <= 0) return 0;
  return Math.min(Math.max(index, 0), length - 1);
}
