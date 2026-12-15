import { TopBar } from "./components/TopBar.tsx";
import { useReady, useStore } from "./lib/storage.ts";
import { Outline } from "./screens/Outline.tsx";
import { Path } from "./screens/Path.tsx";
import { Practice } from "./screens/Practice.tsx";
import { Stats } from "./screens/Stats.tsx";

export default function App() {
  const ready = useReady();
  const store = useStore();
  if (!ready) return null;
  if (store.route.name === "practice") {
    return <Practice unitId={store.route.unitId} />;
  }
  return (
    <div className="shell">
      <TopBar tab={store.route.name} />
      {store.route.name === "outline" && <Outline />}
      {store.route.name === "path" && <Path />}
      {store.route.name === "stats" && <Stats />}
    </div>
  );
}
