# Cameras

How camera pictures and live video work. The code is in `src/camera/`. Nothing in it knows about Home's layout:
Home, a room page, Security and a camera card all use the same parts.

## Where cameras show

| Place | What |
|---|---|
| Home | One big picture: the doorbell, else the front. **Arrange Home → Camera on Home** picks another (`homeCamera`) or none (`homeCameras: 'off'`) |
| Home of a small home | One row at the top. **Arrange Home → Cameras** changes that to one picture in each room's card, or none (`homeCameras`) |
| A room's page | Every camera of that room |
| Security | Every camera, hidden ones too |
| The live view | One camera playing, the room's locks, and small pictures of the other cameras |

- A camera shows once on Home, never in the row and in a room as well.
- The row in a small home picks doorbells first, then cameras that see movement. One already on show keeps its place.
- `list.ts` drops the copies some integrations make of one lens ("Fluent", "High resolution channel"), and finds the
  motion and doorbell sensors on the same device.
- An offline camera keeps its last picture for a minute, then becomes a line of text.

On a phone held sideways the live view puts the picture on the left and everything else beside it.

## Still pictures (`still.ts`)

Everywhere except the live view shows stills. One store per connection, so a camera shown twice is fetched once.

- A new still every 10 seconds, only while it is on screen and the page is visible. At most three requests at a time.
- Asked for at the size it is drawn, up to 2x.
- The new picture is decoded before it is swapped in, so nothing flashes.
- While the live view is open, the page behind it waits.

## Live video (`live.ts`)

One camera plays at a time, and only while its view is open.

1. **WebRTC** first. It is the quickest, about a second behind.
2. **HLS** joins after three seconds if WebRTC is slow, or is used alone when that is all the camera has.
3. **MJPEG**, Home Assistant's own picture stream, for cameras with no video stream.
4. If nothing works, the last still stays with its age and a Try again button.

- `hls.ts` reads only the HLS that Home Assistant makes. It is about 1.5 KB; hls.js is 120 KB. Anything it does not know
  makes it stop, and the next way is tried.
- A hidden page stops the video after 30 seconds. In the Companion apps it stops at once, because they freeze timers.
- A stream that drops keeps its last frame and tries three more times.
- Video starts without sound. Browsers only allow sound after a tap.

## Rules

- **Never show, log or store a camera's address.** It carries an access token. Build it with `cameraUrl` when it is needed.
  The browser prints a failed picture's address in its own console; we cannot stop that.
- Every way of stopping goes through one `AbortController`. Something new that opens a connection has to end on that signal.
- Home loads only `index.tsx`. The pictures and the player are separate parts, fetched when a home has cameras.
- The sample home has cameras with drawn pictures and no video (`src/hass/sampleCameras.ts`). Test video in a real Home
  Assistant.
