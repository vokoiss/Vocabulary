import { getIdentity, type VerifiedIdentity } from "../cursor/identity.ts";
import type { Session } from "../src/lib/session.ts";
import { transaction } from "../src/lib/db.ts";
import { freshStore, parseStore, type Store } from "../src/lib/store-shape.ts";

const headers = {
  "content-type": "application/json",
  "cache-control": "private, no-store",
};

type Stage = "production" | "preview";

type PlaceRow = {
  unit_id: string | null;
  route: unknown;
};

type UnitRow = {
  unit_id: string;
  item_index: number;
  attempted: number;
  correct_on_first_submit: number;
  revealed: number;
  skipped: number;
  session: unknown;
};

type ItemRow = {
  unit_id: string;
  item_id: string;
  typed_words: unknown;
  revealed: boolean;
  new_word: boolean;
};

function viewerOf(identity: VerifiedIdentity): { id: string; stage: Stage } {
  return { id: identity.sub, stage: identity.stage === "preview" ? "preview" : "production" };
}

function jsonValue(value: unknown): unknown {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

function words(value: unknown): string[] {
  const parsed = jsonValue(value);
  if (!Array.isArray(parsed)) return [];
  return parsed.filter((word): word is string => typeof word === "string");
}

export async function GET(request: Request): Promise<Response> {
  const identity = await getIdentity(request);
  if (!identity.verified) {
    return Response.json({ error: "unauthorized" }, { status: 401, headers });
  }
  try {
    const store = await readProgress(viewerOf(identity));
    return Response.json(store, { headers });
  } catch {
    return Response.json({ error: "progress unavailable" }, { status: 500, headers });
  }
}

export async function PUT(request: Request): Promise<Response> {
  const identity = await getIdentity(request);
  if (!identity.verified) {
    return Response.json({ error: "unauthorized" }, { status: 401, headers });
  }
  let text: string;
  try {
    text = await request.text();
  } catch {
    return Response.json({ error: "invalid json" }, { status: 400, headers });
  }
  if (text.length > 1_000_000) {
    return Response.json({ error: "too large" }, { status: 413, headers });
  }
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return Response.json({ error: "invalid json" }, { status: 400, headers });
  }
  const store = parseStore(body);
  try {
    await writeProgress(viewerOf(identity), store);
  } catch {
    return Response.json({ error: "progress unavailable" }, { status: 500, headers });
  }
  return Response.json(store, { headers });
}

async function readProgress(viewer: { id: string; stage: Stage }): Promise<Store> {
  const place = await transaction(async (query) => {
    const places = await query<PlaceRow>(
      "select unit_id, route from viewer_place where viewer_id = $1 and stage = $2",
      [viewer.id, viewer.stage],
    );
    const units = await query<UnitRow>(
      `select unit_id, item_index, attempted, correct_on_first_submit, revealed, skipped, session
       from unit_progress where viewer_id = $1 and stage = $2`,
      [viewer.id, viewer.stage],
    );
    const items = await query<ItemRow>(
      `select unit_id, item_id, typed_words, revealed, new_word
       from item_progress where viewer_id = $1 and stage = $2`,
      [viewer.id, viewer.stage],
    );
    return { places, units, items };
  });
  if (place.places.length === 0 && place.units.length === 0) return freshStore();

  const saved = place.places[0];
  const draft: Store = {
    version: 1,
    lastUnitId: saved?.unit_id ?? null,
    route: (jsonValue(saved?.route) as Store["route"]) ?? { name: "outline" },
    units: {},
  };
  for (const row of place.units) {
    const session = jsonValue(row.session) as Session | null;
    draft.units[row.unit_id] = {
      session,
      lifetime: {
        attempted: numberOf(row.attempted),
        correctOnFirstSubmit: numberOf(row.correct_on_first_submit),
        revealed: numberOf(row.revealed),
        skipped: numberOf(row.skipped),
      },
    };
    const current = draft.units[row.unit_id]?.session;
    if (current && current.items && typeof current.items === "object") {
      current.index = numberOf(row.item_index);
      applyItemRows(current, row.unit_id, place.items);
    }
  }
  return parseStore(draft);
}

function applyItemRows(session: Session | null, unitId: string, items: ItemRow[]) {
  if (!session) return;
  for (const row of items) {
    if (row.unit_id !== unitId) continue;
    const runtime = session.items[row.item_id];
    if (!runtime) continue;
    const typed = words(row.typed_words);
    if (typed.length === runtime.input.length) runtime.input = typed;
    runtime.revealed = Boolean(row.revealed);
    runtime.newWord = Boolean(row.new_word);
  }
}

async function writeProgress(viewer: { id: string; stage: Stage }, store: Store): Promise<void> {
  await transaction(async (query) => {
    await query(
      `insert into viewer_place (viewer_id, stage, unit_id, route)
       values ($1, $2, $3, $4::jsonb)
       on conflict (viewer_id, stage) do update
       set unit_id = excluded.unit_id, route = excluded.route, updated_at = now()`,
      [viewer.id, viewer.stage, store.lastUnitId, JSON.stringify(store.route)],
    );
    await query("delete from item_progress where viewer_id = $1 and stage = $2", [viewer.id, viewer.stage]);
    await query("delete from unit_progress where viewer_id = $1 and stage = $2", [viewer.id, viewer.stage]);
    for (const [unitId, record] of Object.entries(store.units)) {
      const session = record.session;
      await query(
        `insert into unit_progress (
           viewer_id, stage, unit_id, item_index, attempted, correct_on_first_submit, revealed, skipped, session
         ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)`,
        [
          viewer.id,
          viewer.stage,
          unitId,
          session?.index ?? 0,
          record.lifetime.attempted,
          record.lifetime.correctOnFirstSubmit,
          record.lifetime.revealed,
          record.lifetime.skipped,
          session ? JSON.stringify(session) : null,
        ],
      );
      if (!session) continue;
      for (const [itemId, runtime] of Object.entries(session.items)) {
        await query(
          `insert into item_progress (viewer_id, stage, unit_id, item_id, typed_words, revealed, new_word)
           values ($1, $2, $3, $4, $5::jsonb, $6, $7)`,
          [
            viewer.id,
            viewer.stage,
            unitId,
            itemId,
            JSON.stringify(runtime.input),
            runtime.revealed,
            runtime.newWord,
          ],
        );
      }
    }
  });
}

function numberOf(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0;
}
