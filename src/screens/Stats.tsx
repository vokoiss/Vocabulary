import { UNITS } from "../data/units.ts";
import { displayStats, hasPracticed, setRoute, useStore, type Counters } from "../lib/storage.ts";

export function Stats() {
  const store = useStore();
  if (!hasPracticed(store)) {
    return (
      <div className="empty" data-testid="stats-empty">
        <p className="empty-title">还没有练习记录</p>
        <p className="empty-copy">完成任意练习后，这里会按单元显示已提交、首次答对、显示答案和免练。</p>
        <button type="button" className="continue" onClick={() => setRoute({ name: "outline" })}>
          去大纲
        </button>
      </div>
    );
  }

  const rows = UNITS.map((unit) => ({ unit, stats: displayStats(store.units[unit.id]) }));
  const total = rows.reduce(
    (sum, row) => ({
      attempted: sum.attempted + row.stats.attempted,
      correctOnFirstSubmit: sum.correctOnFirstSubmit + row.stats.correctOnFirstSubmit,
      revealed: sum.revealed + row.stats.revealed,
      skipped: sum.skipped + row.stats.skipped,
    }),
    { attempted: 0, correctOnFirstSubmit: 0, revealed: 0, skipped: 0 },
  );

  return (
    <div className="stats" data-testid="stats">
      <section className="stats-total">
        <h2>全部单元</h2>
        <MetricRow stats={total} />
      </section>
      <div className="stats-list">
        {rows.map(({ unit, stats }) => (
          <section key={unit.id} className="stats-unit" data-testid={`stats-${unit.id}`}>
            <div>
              <h3>
                {unit.index}. {unit.titleZh}
              </h3>
              <p>{unit.titleEn}</p>
            </div>
            <MetricRow stats={stats} />
          </section>
        ))}
      </div>
    </div>
  );
}

function MetricRow({ stats }: { stats: Counters }) {
  const accuracy =
    stats.attempted > 0 ? `${Math.round((stats.correctOnFirstSubmit / stats.attempted) * 100)}%` : "—";
  return (
    <dl className="metrics">
      <div>
        <dt>已提交</dt>
        <dd>{stats.attempted}</dd>
      </div>
      <div>
        <dt>首次答对</dt>
        <dd>{stats.correctOnFirstSubmit}</dd>
      </div>
      <div>
        <dt>显示答案</dt>
        <dd>{stats.revealed}</dd>
      </div>
      <div>
        <dt>免练</dt>
        <dd>{stats.skipped}</dd>
      </div>
      <div>
        <dt>准确率</dt>
        <dd>{accuracy}</dd>
      </div>
    </dl>
  );
}
