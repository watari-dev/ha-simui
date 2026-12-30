# Open to-dos closed on 2026-12-24

Word for word (only links that moved were turned into plain text), with the reason. Finished ones are in [TODO-done-2026-12-24.md](TODO-done-2026-12-24.md).

## Done, checked in the code

- [~] **Real per-domain detail Sheets** — custom more-info tiers shipped for light / climate /
      media_player / cover / lock / sensor (+ binary_sensor), composed from existing primitives
      (`BloomStudio`/`ExpandableChart`/…), with attribute-table fallback. TODO: fan / vacuum / alarm.
  - `FanDetail`, `VacuumDetail` and `AlarmDetail` are mounted in `src/dashboard/DetailContent.tsx`.
- [ ] **Live-preview preset gallery** — every card is *your real home, composed* (this is Tier B's
      gallery — protect its priority; it's the onboarding *and* the differentiator).
  - Shipped in 0.3.0: `src/editor/CardGallery.tsx` and `src/editor/templates/TemplateGallery.tsx`.

## Said twice

- [ ] Shared **crosshair scrub** (sparkline ↔ full chart) — deferred (SVG spark vs WebGL chart; low value).
  - The other copy stays in `TODO.md`.

## Answered questions

- Surface-personality already chosen: **C-base + A-touch** (terminal precision + Apple touch +
  dot-matrix flourish) — see `DESIGN_DIRECTIONS.md`.
  - Now in [DESIGN_PRINCIPLES.md](../DESIGN_PRINCIPLES.md).
- Which *role/density* preset variants ship first (Minimal / Family hub / Wall tablet)?
  - Six page templates shipped in 0.3.0, those three among them.

## Shortened, still open

These stay in `TODO.md` with only the part that is left: missing widgets (alarm, valve, person, number and
select tiles exist now), release hygiene (licence, tags and changelog are done), media and scenes builders
(media shipped in 0.4.0), accessibility, kiosk mode, settings (reset exists per surface).
