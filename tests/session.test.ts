import { describe, expect, it } from "vitest";
import { UNITS } from "../src/data/units.ts";
import { gradeWords, normalizeToken } from "../src/lib/grade.ts";
import { createSession, currentItem, reduce, type Session } from "../src/lib/session.ts";
import type { Unit, VocabItem } from "../src/data/types.ts";

function word(id: string, words: string[], aliases?: VocabItem["aliases"]): VocabItem {
  return {
    id,
    phrase: words.join(" "),
    gloss: "g",
    english: `${words.join(" ")}.`,
    chinese: "中文",
    words,
    aliases,
  };
}

function unitOf(items: VocabItem[]): Unit {
  return { id: "t", index: 1, titleZh: "测试", titleEn: "Test", items };
}

function typeWord(session: Session, unit: Unit, text: string): Session {
  let next = session;
  for (const char of text) next = reduce(next, { type: "type", char }, unit);
  return next;
}

function fill(session: Session, unit: Unit, words: string[]): Session {
  let next = session;
  words.forEach((wordText, index) => {
    next = reduce(next, { type: "focus-word", index }, unit);
    const entry = currentItem(next, unit);
    const existing = entry ? (next.items[entry.id]?.input[index] ?? "") : "";
    for (let i = 0; i < existing.length; i += 1) next = reduce(next, { type: "backspace" }, unit);
    next = typeWord(next, unit, wordText);
  });
  return next;
}

describe("bank", () => {
  it("keeps every phrase, with distinct sentences", () => {
    expect(UNITS.map((unit) => unit.items.length)).toEqual([40, 40, 30, 30, 30, 30]);
    const phrases = UNITS.flatMap((unit) => unit.items.map((item) => item.phrase));
    expect(phrases).toContain("Takeaway");
    expect(phrases.some((phrase) => phrase.includes("Takeawav"))).toBe(false);
    expect(UNITS[0]?.items.find((item) => item.phrase === "Bandwidth")?.gloss).toBe("带宽/精力");
    expect(UNITS[1]?.items.find((item) => item.phrase === "Bandwidth")?.gloss).toBe("资源容量");
    expect(UNITS[0]?.items.find((item) => item.phrase === "Deliverable")?.gloss).toBe("可交付成果");
    expect(UNITS[1]?.items.find((item) => item.phrase === "Deliverable")?.gloss).toBe("交付物");
    expect(UNITS[1]?.items.find((item) => item.phrase === "Pipeline")?.gloss).toBe("项目管道");
    expect(UNITS[5]?.items.find((item) => item.phrase === "Pipeline")?.gloss).toBe("销售管道");
    const english = UNITS.flatMap((unit) => unit.items.map((item) => item.english));
    expect(new Set(english).size).toBe(english.length);
  });

  it("accepts the documented aliases", () => {
    const forms = (unit: number, phrase: string) =>
      UNITS[unit]?.items.find((item) => item.phrase === phrase)?.aliases?.[0]?.forms ?? [];
    expect(forms(2, "One-on-one")).toEqual(["1:1"]);
    expect(forms(3, "Re:")).toEqual(["Re", "Re:"]);
    expect(forms(3, "Best regards")).toEqual(["BR"]);
    expect(forms(4, "Line manager")).toEqual(["LM"]);
    expect(forms(4, "Team leader")).toEqual(["TL"]);
    expect(forms(4, "High potential")).toEqual(["HiPo"]);
    expect(forms(4, "Performance improvement plan")).toEqual(["PIP"]);
    expect(forms(5, "Fiscal year")).toEqual(["FY"]);
  });
});

describe("grading", () => {
  it("ignores case and curly apostrophes", () => {
    expect(normalizeToken("I’d")).toBe("i'd");
    expect(gradeWords(["PLEASE", "Don’t"], ["Please", "Don't"], undefined)).toEqual([true, true]);
  });

  it("accepts collapsed aliases and rejects a half-filled span", () => {
    const aliases = [{ start: 0, count: 2, forms: ["BR"] }];
    expect(gradeWords(["BR", ""], ["Best", "regards"], aliases)).toEqual([true, true]);
    expect(gradeWords(["br", "team"], ["Best", "regards"], aliases)).toEqual([false, false]);
    expect(gradeWords(["Best", "Regards"], ["Best", "regards"], aliases)).toEqual([true, true]);
    expect(gradeWords(["1:1"], ["One-on-one"], [{ start: 0, count: 1, forms: ["1:1"] }])).toEqual([true]);
    expect(gradeWords(["Re"], ["Re:"], [{ start: 0, count: 1, forms: ["Re", "Re:"] }])).toEqual([true]);
  });
});

describe("practice session", () => {
  const deck = unitOf([
    word("a", ["Please", "send", "it"]),
    word("b", ["Best", "regards", "now"], [{ start: 0, count: 2, forms: ["BR"] }]),
    word("c", ["See", "you", "soon"]),
  ]);

  it("keeps a wrong submit and marks only the mismatched word", () => {
    let session = createSession(deck);
    session = fill(session, deck, ["Please", "sent", "it"]);
    session = reduce(session, { type: "submit" }, deck);
    const runtime = session.items.a;
    expect(runtime?.input).toEqual(["Please", "sent", "it"]);
    expect(runtime?.wrong).toEqual([false, true, false]);
    expect(runtime?.error).toBe(true);
    expect(runtime?.status).toBe("pending");
    expect(session.index).toBe(0);
  });

  it("advances after a correct submit and can resume the typed text", () => {
    let session = createSession(deck);
    session = fill(session, deck, ["Please", "send", "it"]);
    session = reduce(session, { type: "submit" }, deck);
    expect(session.success).toBe(true);
    expect(session.items.a?.status).toBe("passed");
    expect(session.items.a?.firstSubmitCorrect).toBe(true);
    session = reduce(session, { type: "ack-success" }, deck);
    expect(session.index).toBe(1);
    session = typeWord(session, deck, "Hi");
    session = reduce(session, { type: "prev" }, deck);
    expect(session.items.a?.input).toEqual(["Please", "send", "it"]);
    session = reduce(session, { type: "next" }, deck);
    expect(session.items.b?.input[0]).toBe("Hi");
  });

  it("moves with space and deletes across words", () => {
    let session = createSession(deck);
    session = typeWord(session, deck, "Please");
    session = reduce(session, { type: "space" }, deck);
    expect(session.items.a?.cursor).toBe(1);
    session = reduce(session, { type: "backspace" }, deck);
    expect(session.items.a?.cursor).toBe(0);
    expect(session.items.a?.input[0]).toBe("Pleas");
  });

  it("jumps over an alias span", () => {
    let session = createSession(deck);
    session = reduce(session, { type: "next" }, deck);
    session = typeWord(session, deck, "BR");
    session = reduce(session, { type: "space" }, deck);
    expect(session.items.b?.cursor).toBe(2);
    session = typeWord(session, deck, "now");
    session = reduce(session, { type: "submit" }, deck);
    expect(session.items.b?.status).toBe("passed");
  });

  it("reveals above the sentence without filling the blanks, then retests", () => {
    let session = createSession(deck);
    session = reduce(session, { type: "reveal" }, deck);
    expect(session.items.a?.revealedThisRound).toBe(true);
    expect(session.items.a?.input).toEqual(["", "", ""]);
    expect(session.items.a?.status).toBe("retest");
    session = fill(session, deck, ["Please", "send", "it"]);
    session = reduce(session, { type: "submit" }, deck);
    expect(session.items.a?.firstSubmitCorrect).toBe(false);
    expect(session.items.a?.status).toBe("retest");
    expect(session.success).toBe(false);
    session = reduce(session, { type: "next" }, deck);
    session = fill(session, deck, ["Best", "regards", "now"]);
    session = reduce(session, { type: "submit" }, deck);
    session = reduce(session, { type: "ack-success" }, deck);
    session = fill(session, deck, ["See", "you", "soon"]);
    session = reduce(session, { type: "submit" }, deck);
    session = reduce(session, { type: "ack-success" }, deck);
    expect(session.phase).toBe("retest");
    expect(session.retestIds).toEqual(["a"]);
    expect(session.items.a?.input).toEqual(["", "", ""]);
    expect(session.items.a?.revealedThisRound).toBe(false);
    session = fill(session, deck, ["Please", "send", "it"]);
    session = reduce(session, { type: "submit" }, deck);
    session = reduce(session, { type: "ack-success" }, deck);
    expect(session.phase).toBe("done");
    expect(session.items.a?.status).toBe("passed");
  });

  it("tests a revealed retest item once more, and skip removes it", () => {
    let session = createSession(deck);
    for (const words of [
      ["Please", "send", "it"],
      ["Best", "regards", "now"],
      ["See", "you", "soon"],
    ]) {
      session = fill(session, deck, words);
      session = reduce(session, { type: "new-word" }, deck);
      session = reduce(session, { type: "submit" }, deck);
      if (session.success) session = reduce(session, { type: "ack-success" }, deck);
    }
    expect(session.phase).toBe("retest");
    expect(session.retestIds).toEqual(["a", "b", "c"]);
    session = reduce(session, { type: "reveal" }, deck);
    session = reduce(session, { type: "next" }, deck);
    session = reduce(session, { type: "skip" }, deck);
    session = fill(session, deck, ["See", "you", "soon"]);
    session = reduce(session, { type: "submit" }, deck);
    session = reduce(session, { type: "ack-success" }, deck);
    expect(session.phase).toBe("retest");
    expect(session.retestIds).toEqual(["a"]);
    expect(session.items.a?.input).toEqual(["", "", ""]);
    expect(session.items.a?.revealedThisRound).toBe(false);
    expect(session.items.b?.status).toBe("skipped");
    session = reduce(session, { type: "skip" }, deck);
    expect(session.phase).toBe("done");
  });
});
