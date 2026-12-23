# simUI — TODO

Open work only. `[~]` partly done, `[ ]` to do. Delete a line when it is done. How things work now is in
[docs/](docs/README.md).

**Status (24 December 2026):** quiet since June 2026. The last stable release is 0.4.1. The branch
`feat/room-first-home` holds 0.5.0-beta.2 and is not merged.

## Release

- [ ] Decide on 0.5.0: check beta 2 inside a real Home Assistant, merge `feat/room-first-home`, tag it.
- [ ] Owner: confirm the MIT licence. It was picked as the default.
- [ ] Put screenshots in the README.

## Needed to replace a Lovelace dashboard

- [ ] **More than one dashboard or named view**, with a quiet switcher in the top bar (not a sidebar) and
      a default. Decide the shape first: `{ dashboards: [...] }`, or one dashboard with named views?
- [~] **Missing widgets**: camera wall (the one place tiling is right), text and date-time helpers,
      calendar, markdown, picture-glance.
- [ ] **Settings / options flow** and one reset for the whole layout. (Reset per surface exists.)
- [~] **Accessibility**: contrast check and a full screen-reader pass.

## Built but not joined up

See [FRAMEWORK.md §9](docs/FRAMEWORK.md#9-designed-or-part-built-not-in-use). Join up or delete.

- [ ] Mount `HistoryPane`, `LogbookPane` and `DeviceInfo` in the detail Sheet.
      Design: `git show 4baf6fa:SPEC_DETAIL.md`.
- [ ] Charts over 7 days ask for `backend: 'statistics'`, but `src/hass/history.ts` never reads it. They
      use normal history, which Home Assistant keeps for 10 days by default.
- [ ] Full **1..12 grid** and rows. Design: `git show 4baf6fa:SPEC_LAYOUT.md`.
- [ ] Card kinds from other people's code (`src/editor/registry.ts`): drawing is still a fixed switch.
      Design: `git show 4baf6fa:SPEC_EXTENSIBILITY.md`.

## Reasons to switch

- [~] **Whole-home glance**: make the counts do things ("3 lights on → turn all off"). They only open the
      category today.
- [~] **Kiosk mode**, later parts: dim screensaver when idle, go back to Home by itself, per-device profile.
- [ ] **"Reality Doctor"**: which integrations are down, stale, orphaned or low on battery.

## Design polish

- [ ] Shared **crosshair scrub** across the glance sparkline ↔ the full chart. (Low value.)
- [ ] Whisper the **album-art tint** into the `AmbientCanvas` (the tile tint is done).
- [ ] Use the `TileFeatures` strip in all control widgets.
- [ ] Prefer **group/aggregate entities** in the auto-generator (intent-level controls, not bulbs).
- [ ] A **Scenes** category builder (it uses the fallback surface).
