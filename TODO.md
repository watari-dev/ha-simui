# simUI — TODO

Open work only. `[~]` partly done, `[ ]` to do. Delete a line when it is done. How things work now is in
[docs/](docs/README.md).

**Status (1 January 2027):** 0.9.0 is the latest version.

## Redesign

- [ ] **Owner: use it in your own Home Assistant** for a few days, on the phone too, and say what is off.
- [ ] Look at it in the real iPhone and Mac Companion apps. So far only browsers were checked.
- [ ] Try live video with real cameras, a real doorbell, and full screen on a real iPhone.

## Found when every control was checked, not built

- [ ] Energy: follow what is set up in Home Assistant's own Energy page, and say how much is "Not measured".
- [ ] Alarm: change the mode while it is on, and name the open doors before it is turned on.
- [ ] Media: browse and pick something to play. Doorbell: talk back.
- [ ] Lights: pick a colour while a lamp is off, and favourite colours.
- [ ] A bathroom or balcony that belongs to a room shows inside that room.
- [ ] How long a door has been open, from the history, when Home Assistant has just started.

## Release

- [ ] Owner: confirm the MIT licence. It was picked as the default.

## Needed to replace a Lovelace dashboard

- [ ] **More than one dashboard or named view**, with a quiet switcher in the top bar and
      a default. Decide the shape first: `{ dashboards: [...] }`, or one dashboard with named views?
- [~] **Missing widgets**: markdown, picture-glance. (Dates, calendars, to-do lists, timers and counters have a sheet.)
- [ ] **Settings / options flow** and one reset for the whole layout. (Reset per surface exists.)
- [~] **Accessibility**: contrast check and a full screen-reader pass.

## Designed, not built

See [FRAMEWORK.md §9](docs/FRAMEWORK.md#9-designed-not-built).

- [ ] Full **1..12 grid** and rows. Design: `git show 4baf6fa:SPEC_LAYOUT.md`.
- [ ] Card kinds from other people's code. Design: `git show 4baf6fa:SPEC_EXTENSIBILITY.md`.

## Reasons to switch

- [~] **Kiosk mode**, later parts: dim screensaver when idle, per-device profile, the clock for a small home too.
- [ ] **"Reality Doctor"**: which integrations are down, stale, or orphaned. (Low batteries show on Home.)

## Design polish

- [ ] Shared **crosshair scrub** across the glance sparkline ↔ the full chart. (Low value.)
