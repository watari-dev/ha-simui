# simUI

A beautiful React UI layer for Home Assistant. It runs inside Home Assistant as a custom panel, on phone,
tablet, desktop and wall tablet, and does what stock Lovelace dashboards don't.

**It is made for other people.** The product is a small framework (blocks, tiles, bindings to entities)
plus a gallery of presets that anyone can edit. The owner's taste sets the quality bar; their home is only
one test case. So every surface has to:

- be editable in the app, with no YAML;
- start from good automatic defaults, and show more only when asked (glance, tweak, deep edit);
- look right with 3 lights or 280, and never list every entity in the home.

## Where things stand (1 January 2027)

- The redesign the owner approved is released as 0.5.0. The approved picture is
  [`docs/design/home-mock.html`](docs/design/home-mock.html).
- [`docs/DESIGN_PRINCIPLES.md`](docs/DESIGN_PRINCIPLES.md) holds the look, and the ideas that were turned down. Read it
  before any UI work.
- The last stable release is 0.8.0.

## Fixed decisions

These hold unless the owner changes them.

- **A full custom panel, not Lovelace cards.** `<simui-panel>` is a custom element that mounts React. It is
  registered through `panel_custom` and shipped as a HACS integration
  ([watari-dev/ha-simui](https://github.com/watari-dev/ha-simui)). The cards-only version is a separate
  repo, `../simui-lovelace`.
- **It lives inside Home Assistant.** No separate address, login or packaged app. The Companion apps show it
  because they show Home Assistant.
- **Login comes from Home Assistant**, through the `hass` object it hands the panel. A long-lived token is
  only for local development, in `.env.local`.
- **Its own two palettes, light and dark** (`src/tokens.css`). They follow Home Assistant's light or dark, or the
  switch under More. Theme colours are not used, because the approved look needs its exact greys.
- **Rooms in a list at the left, kinds of device at the top** (from 860px; chosen on 31 December 2026, it replaced "no sidebar of
  our own"). On a phone: a bar at the bottom. A small home has no list ([`docs/HOME.md`](docs/HOME.md)).
- **Home is one screen, not the whole home.** The order of rooms never follows what is on. People land on Home. A tap opens a sheet, and a right-click or
  long press opens a menu.
- **The block owns layout; the tile owns the entity** ([`docs/FRAMEWORK.md`](docs/FRAMEWORK.md)).
- **Energy and Power are one surface.**
- **The Server preset uses our own controls only.** No embedded Proxmox, Portainer or Cockpit pages; links
  open the real console in a new tab.

## Taste

Minimalist, clean and modern: show the right information, not the most. The owner likes Linear (restraint),
Apple Home's cards (but not how sparse the app is) and TradingView (precise charts). Colour means state.
Numbers use tabular figures. Motion is short and rare.

## Code map

| Path | What is there |
|---|---|
| `src/panel.tsx` | The element Home Assistant mounts |
| `src/main-dev.tsx` | The local dev page. With no token it uses the sample home in `src/hass/mockData.ts` |
| `src/hass/` | The live connection, `useEntity` / `useAggregate` / `useEntityKeys`, and history |
| `src/home/` | The frame (list of rooms, bar, find), Home, device tabs and room pages: one line per device ([`docs/HOME.md`](docs/HOME.md)) |
| `src/graphs/` | The graphs, and what Home Assistant recorded ([`docs/FRAMEWORK.md`](docs/FRAMEWORK.md) §5) |
| `src/camera/` | Live pictures and stills ([`docs/CAMERAS.md`](docs/CAMERAS.md)) |
| `src/dashboard/` | Pages made of blocks, detail sheets, saved config |
| `src/dashboard/presets/` | The builders that lay out block pages |
| `src/widgets/` | One tile per kind of device, for blocks |
| `src/components/` | Shared parts: charts, sheet, menu, sliders |
| `src/editor/` | In-app editing ([`docs/EDITOR.md`](docs/EDITOR.md)) |
| `src/tokens.css`, `src/styles.css`, `src/styles/` | Colours and sizes; base styles; styles by subject |
| `custom_components/simui/` | The Python integration, and the built panel in `frontend/` |

React 19, TypeScript and Vite, with lucide-react and `lightweight-charts`. Styles are plain CSS.

## Commands

- `npm run dev`: the local page, on sample data. Add `?more` for one of every other kind of device, with some
  that fail. `VITE_SAMPLE_URL` points it at a states file of your own.
- `npm run check`: types, a scratch build, Python and whitespace. It takes a few seconds. Run it once your
  change is finished.
- `npm run build:integration`: builds the panel into `custom_components/simui/frontend/`, the folder HACS
  ships. On `main`, GitHub does this by itself. Run it yourself to try a branch in a real Home Assistant.

**A UI change is done** when `npm run check` passes and you have looked at it at phone and desktop width, in a
dark and a light theme, with a device that is unavailable. Say which of these you did not check.

## Traps

- **Home Assistant is often opened over plain `http://`.** There `crypto.randomUUID`, the clipboard and service workers
  are missing. Use `uid()` from `src/util.ts`.
- **The panel is one first file plus parts** (`chunks/`) that load when needed. Load a part with `lazyPart`: after an
  update an open page asks for files that are gone. Do not import the editor or charts from `src/home/`.
- **CSS reaches the panel as text inside its own element.** `:root`, `<head>` and `document.querySelector` do not
  work there. Tokens sit on `.simui-root`.
- **Some bugs show only inside Home Assistant.** Its themes, its narrow layout and its transformed parent
  elements are missing from the dev page. Test menus, sheets and anything see-through in a real one, or say
  that you could not.
- **Pop-ups must render inside `OverlayRoot`.** Attached to `document.body` they lose every style once
  embedded.
- **Home Assistant replaces the states object on every change**, and a large home has thousands of entities.
  Subscribe to one entity with `useEntity`, and memoise lists on `useEntityKeys`.
- **Pages wait, ready to open** (`src/dashboard/ReadyPages.tsx`). Nothing on a page may listen to the address or measure itself while
  it waits, and no changing React context may stand around the pages. Read Speed in [`docs/HOME.md`](docs/HOME.md) first.
- **An entity is not what its name says.** One machine can be several entities, some brands make up a state, and a call can do more than
  its name. Read the integration's code first, and keep the rules in `src/home/kin.ts` ("One machine" in [`docs/HOME.md`](docs/HOME.md)).
- **Never sound safer than you know.** "Unlocked" is not "open", a camera that hears an alarm is no smoke sensor, and unknown is not shut.
- **Saved dashboards must keep loading.** Keep the storage key `simui:dashboard:v2`, make new fields
  optional, and read [`docs/EDITOR.md`](docs/EDITOR.md) before changing the config version.
- **A release has three version numbers**: `package.json`, `custom_components/simui/manifest.json` and the
  Git tag. They must match.

## Looking at a real home

An MCP server for the owner's own home may be connected. Read from it to see which entities, areas and
dashboards really exist. People live there, so do not switch anything unless the owner asks. `Home_Assistant` is an
old demo server. With neither, use the sample home and say so.

**This repo is public.** Nothing about a real home or person goes into code, docs, commit messages, pull requests
or release notes: no names, addresses, room or device counts, server names, or pictures. Git keeps old versions,
so deleting a line later does not take it back.

## Notes

- [`docs/`](docs/README.md) says how things work now. Update the page in the same change as the code.
- [`TODO.md`](TODO.md) holds open work only. Delete a line when it is done.
- A release or a check by hand gets a file in [`log/`](log/README.md). [`PROGRESS.md`](PROGRESS.md) is frozen
  history.
- `AGENTS.md` is the only instructions file. A `CLAUDE.md` would make Claude Code skip it.
