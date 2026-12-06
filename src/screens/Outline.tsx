import { UNITS } from "../data/units.ts";
import { summarize } from "../lib/session.ts";
import { openUnit, useStore } from "../lib/storage.ts";

export function Outline() {
  const store = useStore();
  return (
    <div className="grid">
      {UNITS.map((unit) => {
        const session = store.units[unit.id]?.session ?? null;
        const sum = session ? summarize(session) : null;
        const practiced = sum?.practiced ?? 0;
        const accuracy =
          sum && sum.attempted > 0 ? Math.round((sum.correctOnFirstSubmit / sum.attempted) * 100) : null;
        const recent = store.lastUnitId === unit.id;
        return (
          <button
            key={unit.id}
            type="button"
            className={recent ? "card recent" : "card"}
            data-testid={`unit-${unit.id}`}
            onClick={() => openUnit(unit.id)}
          >
            <span className="badge">#{unit.index}</span>
            <span className="card-title">
              <Bookmark />
              {unit.titleZh}
            </span>
            <span className="card-en">{unit.titleEn}</span>
            <span className="card-count">{unit.items.length} 项</span>
            <span className="card-progress">
              已练 {practiced} / {unit.items.length}
              {accuracy !== null ? ` · 准确率 ${accuracy}%` : ""}
            </span>
            {practiced > 0 && (
              <span className="card-meter" aria-hidden="true">
                <span style={{ width: `${(practiced / unit.items.length) * 100}%` }} />
              </span>
            )}
            {recent && (
              <span className="recent-tag">
                <ClockIcon />
                最近学习
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

function Bookmark() {
  return (
    <svg className="bookmark" width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
      <path d="M3.2 1.4h7.1c.5 0 .9.4.9.9V12.6L7 9.7 2.3 12.6V2.3c0-.5.4-.9.9-.9z" fill="currentColor" />
    </svg>
  );
}

function ClockIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 14 14" aria-hidden="true">
      <circle cx="7" cy="7" r="5.2" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <path d="M7 4.2V7.2L9 8.4" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}
