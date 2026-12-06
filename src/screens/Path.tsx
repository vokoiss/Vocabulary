import { UNITS } from "../data/units.ts";
import { summarize } from "../lib/session.ts";
import { openUnit, useStore } from "../lib/storage.ts";

export function Path() {
  const store = useStore();
  return (
    <ol className="path">
      {UNITS.map((unit) => {
        const session = store.units[unit.id]?.session ?? null;
        const practiced = session ? summarize(session).practiced : 0;
        const recent = store.lastUnitId === unit.id;
        return (
          <li key={unit.id}>
            <button
              type="button"
              className={recent ? "path-item recent" : "path-item"}
              data-testid={`path-${unit.id}`}
              onClick={() => openUnit(unit.id)}
            >
              <span className="path-index">{unit.index}</span>
              <span className="path-copy">
                <span className="path-title">{unit.titleZh}</span>
                <span className="path-en">{unit.titleEn}</span>
                <span className="path-meta">
                  {unit.items.length} 项 · 已练 {practiced} / {unit.items.length}
                  {recent ? " · 最近学习" : ""}
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
