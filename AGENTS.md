# simUI

A custom, beautiful, **information-dense** UI layer for Home Assistant — built in React,
adaptive across phone, desktop, and an installable/native form factor. The goal is
aesthetics and density that stock Lovelace doesn't deliver.

**This is not a personal project — it is a framework and template gallery for other
people.** The real deliverable is the underlying framework (a small, legible block/widget
model + binding system) plus a gallery of editable presets, so anyone can build a dashboard
like this. The owner's taste is the **quality bar** the framework is built to — the design
north star, not the scope. Every preset must be **user-editable** (no YAML) and
**approachable** to non-power users: sensible auto-defaults, progressive disclosure
(glance → tweak → deep edit), graceful degradation (a Lights surface looks right with 3
lights or 280), and never an exposed wall of the full entity registry. Build for
generalizability, not fidelity to any one home.

## Status

Quiet since June 2026. Installs through HACS (`custom_components/simui/`). The last stable release is
0.4.1; `feat/room-first-home` holds 0.5.0-beta.2.

Home is room-first: a status strip, then each room with its own device tiles, then scenes, a category
launcher and security. Rooms and categories open as composed surfaces (`hero / group / list / chart /
card / attention` blocks) on a state-reactive ambient canvas. Every surface can be edited in the app.
Edits are saved per user in Home Assistant, with local storage as a fallback.

How it works: [`docs/`](docs/README.md). What is left: [`TODO.md`](TODO.md).

## Vision & principles

- **Information density first** — show a lot, legibly. No wasted whitespace, no oversized cards.
- **Genuinely beautiful + modern** — design-led, not utilitarian.
- **Adaptive** — one codebase serving phone, tablet, desktop, and a downloadable/native shell.
- **Fully customizable dashboards** — composable widgets bound to Home Assistant entities.
- **Real-time** — live state via Home Assistant's WebSocket API.

## How this connects to Home Assistant

- Data + control via [`home-assistant-js-websocket`](https://github.com/home-assistant/home-assistant-js-websocket)
  (state subscriptions, service calls, area/device/entity registries) and/or the REST API.
- **Auth is inherited, not managed.** When embedded in HA, the frontend injects an
  authenticated `hass` object (connection + live states) — no token, no separate login,
  works identically in every Companion app. A long-lived access token is used *only* for
  standalone local dev (Vite HMR).
- **Two Home Assistant MCP servers are connected.** `mcp__simbas-home-assistant__*` points at
  the **owner's real home** ("Simba's Home", `Australia/Sydney`, HA 2026.6.3, ~6,257 entities,
  3 floors, 20 areas) — use it to inspect entities, areas, devices, dashboards, history when
  designing; don't guess at what exists. `mcp__Home_Assistant__*` is the older HA **demo**
  sandbox (`ha-mcp-demo-server.qc-h.net` — "Bed Light / Ecobee / Paulus"); ignore it for real work.

## Architecture (decided)

- **Embedded in Home Assistant, never a separate URL.** simUI ships as a **custom panel**
  (`panel_custom`) — a thin custom-element shell that mounts the React app and receives
  HA's injected `hass` object. It lives in the HA sidebar and is served by HA itself.
- **Works everywhere HA does, for free.** Because the iOS / macOS / Android Companion apps
  are native shells around the HA frontend, an embedded panel appears in all of them
  automatically — no PWA / Tauri / Capacitor packaging needed.
- **React inside a web component.** A custom element (`<simui-panel>`) mounts a React root
  and passes `hass` down via context; HA stays none the wiser.
- **Theme-aware.** Consume HA's CSS variables / `hass.themes` so simUI inherits the user's
  theme and feels native.

## Design language (north star)

Minimalist, clean, modern — show *the right* information, not the most. References:

- **Linear** — restrained dark-first palette, layered near-black surfaces, hairline borders,
  one accent, calm purposeful motion.
- **Apple / Apple Home** — SF-style type, continuous-radius (squircle) cards, content-first
  hierarchy; Apple Home's active-color tile tint (a device that's *on* softly tints its card).
  Borrow the card feel; improve on the low density.
- **TradingView** — precise data viz: thin lines, subtle area fills, gridlines, crosshair
  value readouts, tabular numerals. Uses TradingView's open-source `lightweight-charts`
  (Apache-2.0) for sensor/energy history.

Principles: dark-first; monochrome base + a single accent (color reserved for state/active);
generous-but-purposeful spacing; tabular figures for all values; glanceable tiles with detail
on interaction (progressive disclosure).

**The binding spec is [`docs/DESIGN_PRINCIPLES.md`](docs/DESIGN_PRINCIPLES.md)** — read it before any
UI work. Core rule: *compose, don't tile* (the card is a primitive, not the layout); the
room is the surface; the background is a living ambient canvas; minimize chrome.

## Navigation & interaction (decided)

- **No in-app sidebar** — HA already owns the left sidebar; nav lives in the panel's
  top / summary chrome.
- **Land on Home, room first**: status strip → each room's own device tiles → scenes, category launcher
  and security.
- **Two axes:** rooms + device categories — Lights / Climate / Media / Security / Sensors /
  Energy / Power & outlets / System / Scenes — each a *composed* cross-room view.
- **Tap = native Sheet** (bottom sheet on phone, popover on desktop); **right-click /
  long-press = context menu**; **smart-click expands** (chart → detailed `lightweight-charts`
  graph). Layered disclosure: glance → tap → context / expand.
- **Presets** — ship a gallery of pre-composed pages/dashboards the user picks (instant nice
  page), then edits. Auto-generate becomes one preset among several.
- **Minimal motion** — state changes appear, not animate.

Full spec: [`docs/DESIGN_PRINCIPLES.md`](docs/DESIGN_PRINCIPLES.md) §14.

## Decisions made

- **Full custom panel** (not Lovelace cards), embedded via `panel_custom`.
- **Distribution: HACS custom integration** — published at
  [github.com/watari-dev/ha-simui](https://github.com/watari-dev/ha-simui).
- **Config-driven**, composed blocks, drag-to-edit, persisted per user.
- **Stack:** Vite + React 19 + TypeScript, `home-assistant-js-websocket`, dnd-kit,
  lucide-react; plain CSS with HA-theme-aware variables.
- **Inspiration ≠ replication** — patterns are generalized for other people, built for
  editability + approachability, not cloned from the owner's home.
- **Block owns layout; tile owns the entity** — one Tile leaf flexed by props; blocks own
  placement + grouping ([`docs/FRAMEWORK.md`](docs/FRAMEWORK.md)).
- **Energy + Power = one merged surface** — the real config already merges generation +
  consumption in a single chart.
- **Server / Homelab preset = native controls only** — no embedded Proxmox / Portainer /
  Cockpit iframes; deep-links open the real console in a new tab.

## Conventions

- **Before you say it works, run `npm run check`** (a few seconds). It checks types, builds the panel
  into a scratch folder, compiles the Python and looks for whitespace errors. It does not touch the
  shipped bundle, and it does not prove how the panel looks: open it in a browser for that.
- `AGENTS.md` is the only instructions file. Do not add a `CLAUDE.md`: Claude Code would then
  skip this file.
- **[`TODO.md`](TODO.md) holds open work only**: delete a line when it is done. What changed and
  what was checked goes in the commit message; a release or a check by hand gets a file in
  [`log/`](log/README.md). [`PROGRESS.md`](PROGRESS.md) is frozen history.
