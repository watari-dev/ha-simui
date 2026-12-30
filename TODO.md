# simUI — TODO

Open work only. `[~]` partly done, `[ ]` to do. Delete a line when it is done. How things work now is in
[docs/](docs/README.md).

**Status (31 December 2026):** the redesign is built on `feat/room-first-home` and not merged. The last stable
release is 0.4.1.

## Redesign

- [ ] **Owner: use it in your own Home Assistant** for a few days, on the phone too, and say what is off.
- [ ] Look at it in the real iPhone and Mac Companion apps. So far only browsers were checked.
- [ ] Try live video with real cameras, a real doorbell, and full screen on a real iPhone.

## Release

- [ ] Decide on 0.5.0: merge `feat/room-first-home`, tag it.
- [ ] Owner: confirm the MIT licence. It was picked as the default.
- [ ] Put screenshots in the README.

## Needed to replace a Lovelace dashboard

- [ ] **More than one dashboard or named view**, with a quiet switcher in the top bar (not a sidebar) and
      a default. Decide the shape first: `{ dashboards: [...] }`, or one dashboard with named views?
- [~] **Missing widgets**: text and date-time helpers, calendar, markdown, picture-glance.
- [ ] **Settings / options flow** and one reset for the whole layout. (Reset per surface exists.)
- [~] **Accessibility**: contrast check and a full screen-reader pass.

## Designed, not built

See [FRAMEWORK.md §9](docs/FRAMEWORK.md#9-designed-not-built).

- [ ] Full **1..12 grid** and rows. Design: `git show 4baf6fa:SPEC_LAYOUT.md`.
- [ ] Card kinds from other people's code. Design: `git show 4baf6fa:SPEC_EXTENSIBILITY.md`.

## Reasons to switch

- [ ] **Whole-home glance**: make the sentence on Home do things ("Lights on in three rooms" → turn them off).
- [~] **Kiosk mode**, later parts: dim screensaver when idle, go back to Home by itself, per-device profile.
- [ ] **"Reality Doctor"**: which integrations are down, stale, or orphaned. (Low batteries show on Home.)

## Design polish

- [ ] Shared **crosshair scrub** across the glance sparkline ↔ the full chart. (Low value.)
