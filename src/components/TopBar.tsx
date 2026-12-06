import { continuePractice, setRoute, type Route } from "../lib/storage.ts";

type Tab = Exclude<Route, { name: "practice" }>["name"];

export function TopBar({ tab }: { tab: Tab }) {
  return (
    <header className="topbar">
      <nav className="tabs" aria-label="主导航">
        <TabButton id="path" active={tab === "path"} label="学习路线" />
        <TabButton id="outline" active={tab === "outline"} label="大纲" />
        <TabButton id="stats" active={tab === "stats"} label="评价" />
      </nav>
      <div className="top-actions">
        <button type="button" className="continue" data-testid="continue" onClick={continuePractice}>
          <PlayIcon />
          继续练习
        </button>
        {tab === "outline" && (
          <select className="sort" aria-label="筛选" defaultValue="all" data-testid="sort">
            <option value="all">全部</option>
          </select>
        )}
      </div>
    </header>
  );
}

function TabButton({ id, active, label }: { id: Tab; active: boolean; label: string }) {
  return (
    <button
      type="button"
      className={active ? "tab active" : "tab"}
      aria-current={active ? "page" : undefined}
      data-testid={`tab-${id}`}
      onClick={() => setRoute({ name: id })}
    >
      {label}
    </button>
  );
}

function PlayIcon() {
  return (
    <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden="true">
      <path d="M3.1 1.4v9.2L10.6 6 3.1 1.4z" fill="currentColor" />
    </svg>
  );
}
