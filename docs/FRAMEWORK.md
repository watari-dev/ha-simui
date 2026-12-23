# simUI — Framework primitives & contracts

The framework is a small set of blocks, one leaf tile and a way to bind them to entities.
Presets are data built from it ([`PRESETS.md`](PRESETS.md)). It follows the look-and-feel rules in
[`DESIGN_PRINCIPLES.md`](DESIGN_PRINCIPLES.md).

**The block owns layout. The tile owns the entity.** Home Assistant puts grid sizing on the card; we don't.

The types live in `src/dashboard/types.ts` (blocks), `src/widgets/tileContract.ts` (tile vocabulary) and
`src/editor/types.ts` (per-tile settings). If this page and the types disagree, the types win. Code
comments point here by section number, so keep the numbers.

---

## 0. The model in one breath

```
DashboardConfig → Surface[] → Block[] → (leaf) Tile / Widget
                  (Home, a room, or a category)
```

A **Surface** is what you land on or navigate to: the Home summary, a room, or a device
category ("all your lights, grouped by room"). It is an ordered list of **Blocks** plus a top
**StatusStrip** (chrome). A Block is a *composition* primitive (group / list / chart / card /
hero); its leaves are **Tiles** (generic) or **Widgets** (per-domain renderers). Blocks own
placement and grouping; tiles own a single entity and one surgical subscription.

---

## 1. Tile — the universal leaf

Per-tile settings are stored on the block, in `tiles[entityId]`. A tile with no entry uses the defaults.

```ts
interface TileConfig {
  name?: string;                   // default: friendly_name minus the group/area prefix (see §8)
  icon?: string;                   // Lucide name; default: by device or fixture type
  color?: ColorToken;              // §7: a named role, never a hex
  features?: TileFeature[];        // inline control strip below the header
  stateContent?: StateBit[];       // default ['state']
  hideState?: boolean;             // drop the state line (action, nav and launcher tiles)
  orientation?: 'horizontal' | 'vertical';  // vertical = icon over label
  actions?: ActionMap;             // tap, iconTap, hold, doubleTap; only stored when changed
}

type StateBit = 'state' | 'last_changed' | 'last_updated' | string;  // normalize - vs _
type TileFeature =
  | { type: 'cover-open-close' }
  | { type: 'climate-hvac-modes'; modes: string[]; style?: 'icons' | 'dropdown' }
  | { type: 'climate-fan-modes'; style?: 'dropdown' }
  | { type: 'target-temperature' }
  | { type: 'fan-speed' } | { type: 'fan-oscillate' }
  | { type: 'lock-commands' }
  | { type: 'alarm-modes'; modes: string[] };
type HassAction =
  | { action: 'navigate'; path: string }      // internal route (category/room), not /lovelace/*
  | { action: 'url'; url: string }            // opens in a new tab
  | { action: 'call-service'; service: string; target?: object; data?: object }
  | { action: 'toggle' } | { action: 'more-info' } | { action: 'none' };
```

**Rules**
- `stateContent[0]` is the primary value (tabular numerals); any time-bit renders as a dimmed
  relative timestamp ("· 2h ago"). `last_changed` = event time; `last_updated` = liveness
  (use for battery/safety). Normalize the `-`/`_` inconsistency at parse time.
- `features` turns a display tile into a controller, drawn by `components/TileFeatures.tsx`. `modes` is a
  **curated subset** (default to the entity's actually-used options, not every HA capability).
- Default actions: body tap opens the detail Sheet, icon tap toggles, hold or right-click opens the
  context menu. Always run them through `runAction`.
- A **launcher tile** has no entity: a name, an icon, a colour and a tap action.
- Placement (`span`) is **not** on the tile. It belongs to the block (§2).
- Which tile draws a domain is set in `src/widgets/index.ts`. Unknown domains use `GenericTile`.

---

## 2. Block — the composition primitives

```ts
interface Block {
  id: string;
  type: 'hero' | 'group' | 'list' | 'chart' | 'card' | 'attention';
  title?: string;
  entityIds: string[];
  span: 1 | 2 | 'full';       // columns in the auto-fill grid
  visibleWhen?: Condition;    // §3; omit = always shown
  axis?: GroupAxis;           // group: 'room' | 'floor' | 'function' | 'device-class' | 'none' | 'metrics'
  tile?: 'slider' | 'statusboard';  // group: draw members as drag-to-set tiles or a status board
  source?: ListSource;        // list: §4
  chart?: ChartSpec;          // chart: §5
}
```

- **GroupBlock** — `title` + a homogeneous run of leaves, **no panel/border** (typography is
  the structure). Two-tier headings via nesting (a `title` group followed by `subtitle`
  sub-groups). `axis` declares how members are grouped — *not hard-coded to room*.
- **ListBlock** — a dynamic, self-collapsing collection (§4).
- **ChartBlock** — a history object; earns a card and a wide span (§5).
- **CardBlock** — reserve for a genuine *object*: a media player, a camera/video wall, a
  rich device. Cameras are the one legitimate tiling exception (a responsive video wall).
- **HeroBlock** — the single most-important element on a surface, large with quiet chrome.
- **AttentionBlock** — shows only the members that need action (an open lock, a leak). When all is
  well it is one quiet line.

**Placement:** the grid is `auto-fill` with a 150px minimum column. `span` is 1, 2 or full width. The
type also allows any number, for a 12-column grid that was planned and never switched on (§9).

---

## 3. Conditional surfacing — `visibleWhen`

A block (or status pill) mounts only when a condition holds, then unmounts — "hide noise until
it's signal." Garage section only when open; appliance badge only while running. Per
[`DESIGN_PRINCIPLES.md`](DESIGN_PRINCIPLES.md) §11 (minimal motion) it **appears, not animates**.

```ts
type Condition = { entity: string; state?: string | string[]; above?: number; below?: number };
```

This is also how the ambient canvas escalates: when something needs attention, **add a block**,
don't just recolor.

---

## 4. ListBlock `source` — dynamic membership (= auto-generate)

```ts
interface ListSource {
  include: Matcher[];          // OR across rows
  exclude?: Matcher[];         // applied after include
  hideWhenEmpty?: boolean;     // default true — the card vanishes when resolved length 0
  sort?: 'name' | 'state' | 'last_changed';
  wrap?: 'rows' | 'tiles';
  includeNoise?: boolean;      // show diagnostic, hidden and update entities too
}
interface Matcher {            // fields AND within one matcher
  entityId?: string;           // exact or glob: 'automation.*pico*'
  domain?: string;             // 'light'
  state?: string | string[];   // 'on'
  name?: string;               // glob on friendly_name
  area?: string;
}
```

- The **"what's on"** idiom: `{include:[{domain:'light'}], exclude:[{state:'off'},{state:'unavailable'}], hideWhenEmpty:true}`
  → lists only active members, disappears when none. The contract for the Home status surface
  and every category "active" list.
- Resolve via **`useAggregate`** over the matcher (one aggregate selector), then subscribe
  per-resolved-entity — never N individual subscriptions for a list.
- The **auto-default generator** emits ListBlocks whose `source` is a domain/area query, so
  defaults are *computed*, not hand-listed.

---

## 5. ChartBlock — TradingView-grade history

Drawn with `lightweight-charts`. The header value-readout is **required — it is the
glance layer, not decoration.**

```ts
interface ChartSpec {
  title?: string;
  window: { value: number; unit: 'h' | 'd' };  // smart-click switches range
  bucket?: 'hour' | 'day';
  reducer?: 'mean' | 'min' | 'max';
  backend?: 'history' | 'statistics';   // 'statistics' is not wired, see §9
  header: { showCurrent: boolean; colorize: boolean };   // current value, tinted by series
  axes: { id: string; min?: number; max?: number; opposite?: boolean; ticks?: number }[];
  series: { entity: string; name?: string; color?: string;   // omit ⇒ restrained auto-palette
            fill: 'line' | 'area'; opacity?: number; strokeWidth?: number; axisId?: string }[];
  thresholds?: { value: number; color: string }[];   // value-banded line coloring
}
```

- **Two tiers:** a compact **sparkline** is the *glance* tier; the full chart is the *expand* tier
  (click it), with a 24h / 7d / 30d switch. A wall of sparklines (`components/MetricSpark.tsx`)
  fetches all its history in one request.
- Map to lightweight-charts: `fill:'area'` → AreaSeries (top/bottom from color+opacity);
  `strokeWidth` → `lineWidth` (≈2); `opposite` → a second right-hand price scale; `thresholds`
  → baseline/banded coloring; gridlines + crosshair readout = the header approximated live.
- **Palette:** default to monochrome-base + the single accent; honor explicit hex only when a
  series needs a stable identity.
- **Dual-axis** works. Energy and Power are **one merged surface**: generation and consumption share a chart.

---

## 6. StatusStrip — the top chrome (no in-app sidebar)

A horizontal flex of pills above the body. Navigation and ambient status live here, never in
the tile grid ([`DESIGN_PRINCIPLES.md`](DESIGN_PRINCIPLES.md) §14).

| Pill | Shape | Source pattern |
|---|---|---|
| **CountPill** | number + icon, icon/tint swap at count>0, tap → that category | `useAggregate` count (lights-on) |
| **NavPill** | label + icon + **categorical** accent, tap → navigate(category) | cross-surface nav |
| **ActionPill** | icon + accent, tap → service call | scene/macro (Movie, All-off, Open-all) |
| **ConditionalBadge** | label + icon, renders only while active | `visibleWhen` |
| **SelectControl** | dropdown/segmented in the strip | `input_select`/`select` |
| **StatusTile** | primary + multiline secondary, tint only when on | rich appliance status |

---

## 7. Color tokens — two reserved roles

Per [`DESIGN_PRINCIPLES.md`](DESIGN_PRINCIPLES.md) §7 (monochrome base + a single accent,
color = state/meaning):

- **`stateAccent`** — the single accent, applied **only when the entity is on/active**
  (Apple-Home tile tint). Idle = monochrome.
- **`categoryAccent`** — a fixed, per-category color for NavPills and category launcher tiles
  (set per preset in `presets/index.ts`). Not state-driven.

Both encode as theme tokens that inherit `hass.themes` when embedded. Users pick from the named roles
(`ColorToken`), never a hex.

---

## 8. Naming, auto-defaults & graceful degradation

- **Naming** — heading carries the noun, the tile carries the leaf. Auto-derive a short label
  by stripping the matching area/group prefix from `friendly_name`; always allow a per-tile
  override.
- **Auto-defaults** — surfaces are built from the area and floor registries (`src/dashboard/areas.ts`; a
  name guess is used when there is no registry) plus domains. `isPrimary` drops diagnostic, hidden and
  noisy entities. **Never** show the raw entity registry.
- **Graceful degradation** — a surface must look right across scales: pick column count from
  the heaviest tile; switch to grouped/aggregated rendering when a domain has many members
  (a Lights surface works with 3 lights or 280). Empty/sparse surfaces are valid (reserve the
  slot, fill later).
- **Editing, no YAML** — progressive: glance → tweak (rename / recolor / reorder / resize) → deep edit (rebind / change features). Drag-to-edit per surface.

---

## 9. Designed or part-built, not in use

Do not assume these work. The full designs are in Git history (see [the docs index](README.md)).

- **12-column grid, sections and per-screen widths.** `src/editor/grid.css` and
  `src/editor/resize/grid12.css` hold the styles; no surface uses `simui-section-grid`. Drag-to-resize
  snaps to 1, 2 or full.
- **`backend: 'statistics'`** on a chart. It is stored but `src/hass/history.ts` never reads it, so long
  windows still use normal history.
- **Plug-in card types.** `src/editor/registry.ts` lets code register a card kind for the gallery.
  Drawing is still a fixed `switch` in `src/dashboard/BlockChrome.tsx`, so a new kind must save as one of
  the six block types.
- **Deeper detail Sheet.** `src/dashboard/detail/` has `HistoryPane`, `LogbookPane` and `DeviceInfo`.
  Nothing mounts them yet. A Sheet shows a header, controls and the attribute list; sensors also get a chart.
