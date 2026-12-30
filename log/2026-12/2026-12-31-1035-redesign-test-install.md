# Redesign installed in a real Home Assistant, as a test

Result: it loads on Home Assistant 2027.1.0b0.

- Copied `custom_components/simui/` by hand, not through HACS, so HACS still shows the older version. Installing
  or downloading simUI again in HACS puts an older build back.
- Checked: the sidebar page is registered, every file of the panel is served, no simUI errors in the log, and all
  cameras offer WebRTC and HLS. A layout saved by 0.5.0-beta.1 opens without errors on the dev page.
- Not checked: the page by eye in that Home Assistant, the Companion apps, and live video from real cameras.

The same day this public repo was made again from a clean copy, without details of a real home. Every branch and tag
moved, and the release notes were put back with new dates. An older clone must be cloned again and never pushed.
