import { useEffect } from "react";
import { unitById } from "../data/units.ts";
import { currentItem, finishOffer, summarize, type ItemRuntime, type Session } from "../lib/session.ts";
import { speak } from "../lib/speech.ts";
import { dispatchPractice, getState, restartUnit, setRoute, useStore } from "../lib/storage.ts";

export function Practice({ unitId }: { unitId: string }) {
  const store = useStore();
  const unit = unitById(unitId);
  const session = store.units[unitId]?.session ?? null;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.isComposing) return;
      if (isTextField(event.target)) return;
      const live = getState().units[unitId]?.session;
      if (!live || live.phase === "done") return;
      if (event.metaKey) return;

      const item = currentItem(live, unit);
      if (!item) return;
      const key = event.key;
      const code = event.code;

      if (event.repeat && (key === "Enter" || key === " " || event.ctrlKey || event.altKey)) {
        event.preventDefault();
        return;
      }

      if (event.ctrlKey && !event.altKey && (code === "Quote" || key === "'" || key === '"')) {
        event.preventDefault();
        speak(item.english);
        return;
      }
      if (event.ctrlKey && !event.altKey && (code === "Semicolon" || key === ";")) {
        event.preventDefault();
        dispatchPractice(unitId, { type: "reveal" });
        return;
      }
      if (event.ctrlKey && !event.altKey && code === "KeyM") {
        event.preventDefault();
        dispatchPractice(unitId, { type: "skip" });
        return;
      }
      if (event.altKey && !event.ctrlKey && code === "KeyN") {
        event.preventDefault();
        dispatchPractice(unitId, { type: "new-word" });
        return;
      }
      if (event.ctrlKey || event.altKey) return;

      if (key === "Enter") {
        event.preventDefault();
        dispatchPractice(unitId, { type: "submit" });
        return;
      }
      if (key === " " || code === "Space") {
        event.preventDefault();
        dispatchPractice(unitId, { type: "space" });
        return;
      }
      if (key === "Backspace") {
        event.preventDefault();
        dispatchPractice(unitId, { type: "backspace" });
        return;
      }
      if (key === "ArrowLeft") {
        event.preventDefault();
        dispatchPractice(unitId, { type: "prev" });
        return;
      }
      if (key === "ArrowRight") {
        event.preventDefault();
        dispatchPractice(unitId, { type: "next" });
        return;
      }
      if (key.length === 1 && /[A-Za-z0-9'’‘\-&:/+]/.test(key)) {
        event.preventDefault();
        const char = key === "’" || key === "‘" ? "'" : key;
        dispatchPractice(unitId, { type: "type", char });
      }
    };

    const onPaste = (event: ClipboardEvent) => {
      const live = getState().units[unitId]?.session;
      if (!live || live.phase === "done" || live.success) return;
      if (isTextField(event.target)) return;
      const text = event.clipboardData?.getData("text") ?? "";
      if (!text) return;
      event.preventDefault();
      for (const char of text) {
        if (char === " " || char === "\n" || char === "\t") {
          dispatchPractice(unitId, { type: "space" });
        } else if (/[A-Za-z0-9'’‘\-&:/+]/.test(char)) {
          dispatchPractice(unitId, { type: "type", char: char === "’" || char === "‘" ? "'" : char });
        }
      }
    };

    window.addEventListener("keydown", onKey, true);
    window.addEventListener("paste", onPaste);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("paste", onPaste);
    };
  }, [unit, unitId]);

  const successTick = session?.successTick ?? 0;
  const success = session?.success ?? false;
  useEffect(() => {
    if (!success) return;
    const timer = window.setTimeout(() => dispatchPractice(unitId, { type: "ack-success" }), 640);
    return () => window.clearTimeout(timer);
  }, [success, successTick, unitId]);

  if (!session) return null;
  if (session.phase === "done") {
    return <Complete unitId={unitId} session={session} />;
  }

  const item = currentItem(session, unit);
  if (!item) return null;
  const runtime = session.items[item.id];
  if (!runtime) return null;
  const cursor = Math.min(Math.max(runtime.cursor, 0), item.words.length - 1);
  const typed = runtime.input[cursor] ?? "";
  const message = messageFor(session, runtime);
  const total = session.phase === "retest" ? session.retestIds.length : unit.items.length;
  const position = session.index + 1;
  const offer = finishOffer(session, unit);
  const ratio = total > 0 ? (position / total) * 100 : 0;

  return (
    <div className="practice" data-testid="practice">
      <header className="practice-top">
        <button type="button" className="back" onClick={() => setRoute({ name: "outline" })}>
          大纲
        </button>
        <p className="practice-unit">
          {unit.index}. {unit.titleZh}
        </p>
        <span className="practice-top-spacer" />
      </header>

      <div className="practice-stage">
        <div className="prompt">
          {runtime.revealedThisRound && (
            <div className="answer-block" data-testid="answer">
              <span className="answer-label">答案</span>
              <p className="answer">{item.english}</p>
            </div>
          )}
          <p className="chinese" data-testid="chinese">
            {item.chinese}
          </p>
          {message && (
            <p className={`msg ${message.kind}`} data-testid={message.kind === "error" ? "error" : "notice"} role="alert">
              {message.text}
            </p>
          )}
        </div>

        <div className="typing">
          <div
            className={runtime.wrong[cursor] ? "current-word bad" : session.success ? "current-word good" : "current-word"}
            data-testid="current-word"
          >
            {typed}
            {!session.success && <span className="caret" />}
          </div>
          <div className="slots">
            {item.words.map((word, index) => {
              const wrong = runtime.wrong[index] ?? false;
              const active = index === cursor;
              const showSmall = !active && (index < cursor || (wrong && (runtime.input[index]?.length ?? 0) > 0));
              const line = session.success ? "good" : wrong ? "bad" : active ? "active" : "idle";
              return (
                <button
                  key={`${item.id}-${index}`}
                  type="button"
                  className="slot"
                  data-testid={`slot-${index}`}
                  data-active={active ? "true" : "false"}
                  data-wrong={wrong ? "true" : "false"}
                  style={{ width: `${Math.max(word.length, 2) * 0.68 + 0.85}em` }}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => dispatchPractice(unitId, { type: "focus-word", index })}
                >
                  <span className={wrong ? "slot-text bad" : "slot-text"} data-testid={`slot-text-${index}`}>
                    {showSmall ? runtime.input[index] : ""}
                  </span>
                  <span className={`slot-line ${line}`} data-testid={`line-${index}`} />
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <footer className="practice-foot">
        <div className="progress-block">
          <div className="meter" aria-hidden="true">
            <div style={{ width: `${ratio}%` }} />
          </div>
          <p className="progress-label" data-testid="progress">
            {session.phase === "retest" && <em>再测 </em>}
            {position} / {total}
            {runtime.newWord && <em> · 生词</em>}
          </p>
          {offer && (
            <button
              type="button"
              className="finish-link"
              data-testid="finish-pass"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => dispatchPractice(unitId, { type: "finish-pass" })}
            >
              {offer}
            </button>
          )}
        </div>
        <div className="keys">
          <KeyButton testId="speak" onClick={() => speak(item.english)} keys={["Ctrl", "'"]} label="播放发音" />
          <KeyButton testId="skip" onClick={() => dispatchPractice(unitId, { type: "skip" })} keys={["Ctrl", "M"]} label="免练" />
          <KeyButton testId="new-word" onClick={() => dispatchPractice(unitId, { type: "new-word" })} keys={["Alt", "N"]} label="生词" />
          <KeyButton testId="submit" onClick={() => dispatchPractice(unitId, { type: "submit" })} keys={["Enter"]} label="提交" />
          <KeyButton testId="reveal" onClick={() => dispatchPractice(unitId, { type: "reveal" })} keys={["Ctrl", ";"]} label="显示答案" />
        </div>
      </footer>

      <button
        type="button"
        className="chevron left"
        aria-label="上一题"
        data-testid="prev"
        disabled={session.index <= 0}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => dispatchPractice(unitId, { type: "prev" })}
      >
        <Chevron dir="left" />
      </button>
      <button
        type="button"
        className="chevron right"
        aria-label="下一题"
        data-testid="next"
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => dispatchPractice(unitId, { type: "next" })}
      >
        <Chevron dir="right" />
      </button>
    </div>
  );
}

function Complete({ unitId, session }: { unitId: string; session: Session }) {
  const unit = unitById(unitId);
  const sum = summarize(session);
  return (
    <div className="practice" data-testid="complete">
      <header className="practice-top">
        <button type="button" className="back" onClick={() => setRoute({ name: "outline" })}>
          大纲
        </button>
      </header>
      <div className="done">
        <p className="done-mark" aria-hidden="true">
          ✓
        </p>
        <h1>本单元完成</h1>
        <p className="done-unit">{unit.titleZh}</p>
        <p className="done-en">{unit.titleEn}</p>
        <p className="done-score" data-testid="score">
          首次答对 {sum.correctOnFirstSubmit} / {sum.total}
        </p>
        <ul className="done-meta">
          <li>再测 {sum.retested} 项</li>
          {session.retestPasses > 1 && <li>共 {session.retestPasses} 轮</li>}
          <li>免练 {sum.skipped} 项</li>
          <li>显示过答案 {sum.revealed} 项</li>
        </ul>
        <div className="done-actions">
          <button type="button" className="continue" data-testid="restart" onClick={() => restartUnit(unitId)}>
            再练一次
          </button>
          <button type="button" className="ghost" data-testid="back-outline" onClick={() => setRoute({ name: "outline" })}>
            返回大纲
          </button>
        </div>
      </div>
    </div>
  );
}

function KeyButton({
  testId,
  onClick,
  keys,
  label,
}: {
  testId: string;
  onClick: () => void;
  keys: string[];
  label: string;
}) {
  return (
    <button
      type="button"
      className="key-btn"
      data-testid={testId}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
    >
      {keys.map((key) => (
        <kbd key={key}>{key}</kbd>
      ))}
      {label}
    </button>
  );
}

function Chevron({ dir }: { dir: "left" | "right" }) {
  const d = dir === "left" ? "M9.2 2.2 4 7l5.2 4.8" : "M4.8 2.2 10 7l-5.2 4.8";
  return (
    <svg width="22" height="22" viewBox="0 0 14 14" aria-hidden="true">
      <path d={d} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function messageFor(session: Session, runtime: ItemRuntime): { kind: "error" | "ok" | "info"; text: string } | null {
  if (runtime.error) return { kind: "error", text: "有单词不正确" };
  if (session.success) return { kind: "ok", text: "正确" };
  if (session.notice === "new-word") {
    return {
      kind: "info",
      text: session.phase === "retest" ? "已记为生词" : "已记为生词，本单元结束后再测",
    };
  }
  if (session.notice === "revealed-retest") {
    return {
      kind: "info",
      text: session.phase === "retest" ? "已显示答案，本轮后再测一次" : "已显示答案，结束后再测",
    };
  }
  return null;
}

function isTextField(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}
