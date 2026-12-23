# simUI — TODO

The full backlog. Pairs with [PROGRESS.md](PROGRESS.md) (what shipped), [ROADMAP.md](ROADMAP.md)
(the competitiveness plan + rationale), [DESIGN_DIRECTIONS.md](DESIGN_DIRECTIONS.md) (the visual
direction), and [AGENTS.md](AGENTS.md) (vision). `[~]` partial · `[ ]` to do. Delete a line when it is done.

**Status:** the engine + navigation shell + design (Phases 1–3) are built and on the
`design-overhaul` branch / [PR #1](https://github.com/watari-dev/ha-simui/pull/1). The
**competitiveness sprint** has landed a large batch: real-area grouping, the **registry curation
gate**, full **unavailable/unknown** states, **per-domain detail Sheets**, six new **widgets**
(camera/weather/gauge/action/fan/vacuum), domain-correct service calls, **error boundaries +
reconnect banner**, and an **a11y + reduced-motion** pass. Next: the editor (Inspector / add-block /
gallery picker), the `{ surfaces }` unification, live-tick profiling, multi-dashboard, and release hygiene.

---

## ⭐ Minimum Lovelace competitiveness — the milestone

*A stranger can install simUI, point it at their home, and replace their Lovelace dashboard.*
The must-have checklist (ROADMAP §2), by tier.

### Tier C — structure + widget parity
- [ ] **Multi-dashboard / named views** — evolve the model to multiple named dashboards/views with
      a quiet top-chrome switcher (not a sidebar); default-dashboard selection; sidebar panel
      registration. (Depends on the `{ surfaces }` model.)
- [~] **Missing widgets** (compose, don't port): **camera** ✓ · **weather** ✓ · **gauge** ✓ (opt-in)
      · generalized **action/button tile** ✓ (scene/script/button/input_button) · **fan** ✓ /
      **vacuum** ✓. TODO: **camera wall** (the sanctioned tiling exception) · **editable helpers**
      (number/select/text/datetime) · **alarm-panel** control on-surface · **valve** · **person/
      device_tracker** presence · **calendar** · **markdown** · picture-glance.
- [~] **Real per-domain detail Sheets** — custom more-info tiers shipped for light / climate /
      media_player / cover / lock / sensor (+ binary_sensor), composed from existing primitives
      (`BloomStudio`/`ExpandableChart`/…), with attribute-table fallback. TODO: fan / vacuum / alarm.

### Tier D — ship-readiness (a stranger can install + trust it)
- [~] **Release hygiene** — DONE: LICENSE (MIT), README rewrite (framework + editor + presets, honest
      status), CHANGELOG `[Unreleased]`, `package.json` license field, version sync (0.2.0 across
      package/manifest/hacs). TODO (owner): confirm the MIT default; cut a tagged release (likely
      **0.3.0** — bump package/manifest, move `[Unreleased]`→`[0.3.0]`, rebuild bundle, push tag) so
      HACS surfaces the editor + perf work. Screenshots still a placeholder.
- [ ] **Settings / options flow** + a reset-layout escape hatch.
- [~] **Accessibility pass** — done: ARIA + keyboard on the custom controls (slider/dial roles +
      value/arrow-keys, `role=dialog`+focus-trap+Esc on Sheet, `role=menu`+arrow-nav on ContextMenu,
      `SliderTile` keyboard nudge, Chart labelled/canvas `aria-hidden`), a shared `--focus-ring`
      `:focus-visible` token, and a global `prefers-reduced-motion` block. TODO: contrast audit +
      full screen-reader pass.

---

## ✨ Differentiators — keep the edge (why switch, not just match)
- [ ] **Live-preview preset gallery** — every card is *your real home, composed* (this is Tier B's
      gallery — protect its priority; it's the onboarding *and* the differentiator).
- [~] **Whole-home glance digest** — the status strip exists; make the counts *actions*
      ("3 lights on → turn all off"), cross-room, conditional-quiet.
- [~] **First-class wall-tablet / kiosk mode** — DONE: chrome-off (`data-kiosk` hides the header),
      Screen Wake Lock, dot-matrix (`mode="dots"`) ambient, enter (Home header) / exit (floating)
      affordances, persisted via localStorage + `?kiosk=1`, editor suppressed (tap-to-control kept).
      TODO (later): idle screensaver dim + auto-return-home + per-device profile.
- [ ] **"Reality Doctor" health surface** — turn full-registry awareness into "which integrations
      are down / stale / orphaned / low-battery" — makes a giant install legible. (Showcase, later.)

---

## 🎨 Design polish — Phase 1–3 leftovers ([`DESIGN_DIRECTIONS.md`](DESIGN_DIRECTIONS.md))
- [ ] Shared **crosshair scrub** across the glance sparkline ↔ the full chart.
- [ ] Whisper the **album-art tint** into the `AmbientCanvas` (the tile tint is done).
- [ ] Shared **crosshair scrub** (sparkline ↔ full chart) — deferred (SVG spark vs WebGL chart; low value).
- [ ] Adopt the `TileFeatures` strip across *all* control widgets; full **1..12 grid** + `rows`.
- [ ] Prefer **group/aggregate entities** in the auto-generator (intent-level controls, not bulbs).
- [ ] Dedicated **media / scenes** category builders (security shipped; media/scenes still fallback).

---

## Open questions
- Surface-personality already chosen: **C-base + A-touch** (terminal precision + Apple touch +
  dot-matrix flourish) — see [`DESIGN_DIRECTIONS.md`](DESIGN_DIRECTIONS.md).
- Which *role/density* preset variants ship first (Minimal / Family hub / Wall tablet)?
- Multi-dashboard model shape — extend `DashboardConfig` to `{ dashboards: [...] }` or keep one
  dashboard with named views? (Decide before the `{ surfaces }` refactor.)

---

## ✅ Built (done) — reference
- **Framework primitives** — Tile contract (`stateContent`/`features`/split actions/`orientation`/
  `color`/launcher), Block (`span`/`axis`/`source`/`visibleWhen`/`chart`/`tile`), ListBlock dynamic
  `source`, StatusStrip, area-registry resolver. (`FRAMEWORK.md`)
- **Navigation shell** — Home summary, `Sheet`, category route + `CategoryView`, `ContextMenu`,
  `lightweight-charts` `ChartBlock`, preset builders (home/lights/climate/sensors/power/security/server).
- **Design Phase 1** — colour tokens, context-menu fix, unified `QuickControls`, climate-zone
  stepper, power-chart `var()`-colour fix, de-border.
- **Design Phase 2** — `MetricSpark` sparkline walls (real history API) + `ExpandableChart`, Security
  status board + `AttentionStrip`, drag-to-set `SliderTile`, living `AmbientCanvas`.
- **Design Phase 3** — `BloomStudio` (`ColorWheel` + `TempDial`), album-art media tint, dot-matrix canvas.
- **Competitiveness sprint** — `area_id`+floor fix, unavailable states, editable category surfaces (overrides, v2→v3).
- **Competitiveness batch** — registry curation gate (`isPrimaryEntity`), full unavailable/unknown states,
  per-domain detail Sheets (`detail/*`), six widgets (camera/weather/gauge/action/fan/vacuum), error
  boundaries + `ConnectionBanner`, a11y + reduced-motion. (Built via a worktree-isolated agent fan-out.)
- **Docs** — INSPIRATION / FRAMEWORK / PRESETS / DESIGN_DIRECTIONS / ROADMAP; AGENTS/DESIGN_PRINCIPLES reframed.
