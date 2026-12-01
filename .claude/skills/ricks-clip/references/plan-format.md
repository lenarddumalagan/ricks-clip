# plan.json format

One file describes the whole video: the **world** (zones + props on one map), the **cast**,
the **captions**, and the **shots** (who stands where, what the camera does).

**The video is one continuous take.** There are no cuts, fades or blur transitions. A *shot* is a **beat**: a
framing the camera holds and gently drifts on. Between beats, the camera **glides** from one
framing to the next with a speed-limited, eased move. The renderer works out each glide's
length and refuses nothing silently: it prints a motion report before rendering.
`engine/render.mjs` renders it. Two worked examples are in `examples/`:
- `sample_plan.json` (19 s) goes from the living room into the kitchen through a doorway, with the dad walking on camera.
- `multizone_plan.json` (41 s) is office → out through the window → looking up at the tower as its window band climbs → the dad walks in through the entrance → across the lobby → the glass elevator rides up INSIDE the atrium, with growing data props.

```json
{
  "fps": 30, "width": 1080, "height": 1920,
  "audio": "narration.wav",
  "world": { "zones": [ ... ], "props": [ ... ] },
  "cast": { "<id>": { ...character spec } },
  "captions": [ { "text": "because", "start": 6.20, "end": 6.85 } ],
  "shots": [ { ...beat } ],
  "motion": { "maxMotion": 55, "minGlide": 0.9 }
}
```
- `motion` is optional. `maxMotion` is the on-screen motion limit in °/s (sideways travel relative to the look distance, plus rotation and zoom). The default is 55: brisk but smooth. Lower it for a calmer camera, raise it for a livelier one. `minGlide` is the shortest glide in seconds.
- `motionBlur` is optional and off by default, so every frame stays crisp. Set `true` only if the user asks for motion blur on camera moves.
- `audio` is relative to plan.json and is muxed in at the end.
- `captions` comes straight from `align_words.py` (`.captions`).

## World (connected multi-zone staging)
```json
"world": {
  "zones": [
    { "id": "office", "type": "office",         "at": [0, 0] },
    { "id": "street", "type": "street",         "at": [0, -14] },
    { "id": "lift",   "type": "glass_elevator", "at": [32, -14], "floors": 19 }
  ],
  "props": [ ... ]
}
```
- `at: [x, z]` places the zone's origin in world metres. `rotY` (degrees) is optional.
- **Lanes** are along X, 16 m apart: `[0,0]`, `[16,0]`, `[32,0]`… The camera glides sideways between them. Long lateral glides take time (~4–6 s for 16 m), so put locations the story jumps between close together.
- **Adjacent rooms** share a wall: living room `[0,0]` and kitchen `[6.3,0]` line up the living room's right-wall doorway with the kitchen's left-wall doorway (spot `doorway` on both sides).
- **Depth corridors** are along −Z, 14 m apart: `[0,0]`, `[0,-14]`… An interior's back wall (z = −3) has real window openings, so the zone behind it is visible through the window and the camera can dolly through.
  - The street zone is ~40 m wide. Keep other zones in its depth row at least 30 m away in X.
- Without `world`, every distinct shot `set` becomes a zone of that type, laid out on lanes 16 m apart.

### Zone types (`engine/src/zones.js`)
Interiors are **real closed rooms**: four thick walls, a ceiling, and real openings. They span x −3..3 and z −3..4, with the back wall at z = −3.
- **The camera stays inside.** When a beat films someone in a room, the camera is kept inside that room and below its ceiling, so you never see a wall end or a cut-open house. The beat's own zone decides which room, even while the subject walks out through a doorway. Opt out per beat with `camera.inside: false`.
- **Automatic routing.** When a glide goes from one room to another, or in or out of a building, it passes through the real opening (doorway, window, entrance) by itself. Give `glide.via` only to override.
- `node engine/render.mjs plan.json x.mp4 --check --arch` prints every room and opening in world coordinates.

| type | spots (`[x, z]` or `[x, z, y]`) | notes |
|---|---|---|
| `living_room` | couch, couch_left, couch_right, center, front, window, lamp, plant, doorway | back window x 1.4, doorway in the right wall at z −0.2 |
| `kitchen` | counter, counter_top, fridge, door, center, phone (back wall), doorway, window | back window x −1.4, doorway in the left wall at z −0.2 |
| `office` | desk (sit here: behind the desk, facing camera), desk_side, desk_top, desk_left, window, cabinet, cooler, center, front | big back window x 0.3, 3.6 m wide; the camera can fly out through it |
| `street` | curb, sidewalk, sidewalk_front, road, crosswalk, lane_left, lane_right, tower | road along x, building line at z −6. Background towers sit at x ±10 and ±16 (option `backdrop: [[x, floors, width], …]`), leaving x −7..7 free for a story building such as a `glass_elevator` zone. |
| `glass_elevator` | plaza, entrance, lobby, desk, lift, lift_door, left, right | a real office tower with an entrance, a lobby and an open atrium; the glass lift rides up **inside** it. Makes props `<zone>.tower` (hollow, keyable `highlight`) and `<zone>.lift`. Options: `floors`, `color`, `plaza: false` (when it stands on a street zone's sidewalk). Its front is at local z 0. |
| `house_front` | door, path, lawn_left, lawn_right, sign, street | facade at z −1.5 |

Add a zone by writing a builder that returns `{ group, spots, seatY, lights }`. Keep it low-poly (rule 1).

## Props (diegetic data, `engine/src/props.js`)
```json
{ "id": "checks", "type": "pile", "kind": "checks", "zone": "office", "at": "desk_top", "count": 0,
  "keys": [ { "t": 0.2, "count": 0 }, { "t": 2.0, "count": 70 } ] }
```
- `zone` + `at` take a spot name or local `[x, z]` / `[x, z, y]`. You can also write `"at": "zone:spot"`.
- Also available: `y` (extra lift), `rotY` (degrees), `scale`.
- **`keys`** animates any state field. Values hold until the first key, then ease between keys and hold after the last.
  - Numbers and number arrays interpolate. Strings switch when the key is reached.
  - Add `"ease": "linear"` or `"step"` to a key to change how it is reached.
- `at` can be keyed too, so a prop can move.
- `{ "ref": "<existing prop id>", "keys": [...] }` adds keys to a prop a zone made, such as `lift.lift`.

| type | state fields | what it is |
|---|---|---|
| `pile` | `kind` checks · cash · coins · gold · papers · boxes, `count`, `max`, `perColumn` | stacked physical items. Columns appear past `perColumn`. |
| `number` | `value` + `prefix`/`suffix`/`decimals`/`commas`, or `text`; `size`, `color` | extruded 3D text that counts up |
| `tower` | `floors`, `width`, `depth`, `color`, `floorHeight`, `highlight` (n or [from,to]), `frame`, `hollow` | skyscraper with a window band per floor. The highlighted floors glow with an outlined frame. `hollow: true` makes a real building (use `floorHeight: 3`): entrance, lobby, atrium with a balcony per floor. Camera parts: `<id>.lobby`, `<id>.entrance`. |
| `elevator` | `floors`, `floorHeight`, `floor` (float, keyable), `lit` (n or list) | glass shaft + cab + panel + floor display. Actors `ride` it. |
| `button_panel` | `floors`, `cols`, `lit` | standalone panel of numbered buttons for inserts |
| `coin_board` | `rows`, `cols`, `filled`, `title` | board of coin slots that fill up |
| `bar_chart` | `values` (keyable list), `max`, `height`, `colors` | physical bars that grow |
| `sign` | `text`, `w`, `h`, `bg`, `fg`, `post` | board on posts, e.g. FOR SALE / SOLD / a bank name |
| `car` | `color`, `top`, `police` | low-poly car facing +x. Key its `at` to drive it. |
| `box` | `size`, `color` | plain block |
| `tv` | `w` (1.4–1.6), `stand` (cabinet, default true) | TV on a cabinet. A **screen** for screen transitions. |
| `laptop` | `w` | open laptop (screen tilted back). A **screen**. |
| `phone` | `w`, `stand` | phone standing on a small stand (portrait). A **screen**. |
| `poster`, `frame` | `w`, `h`, `wallY`, `frameColor` | framed picture (portrait). A **screen** that freezes on the image. |
| `billboard` | `w`, `h`, `height` | street billboard on posts. A **screen**. |

## Character spec (`cast`)
| key | values | default |
|---|---|---|
| `kind` | `person`, `cat` | person |
| `outfit` | hex colour of torso (or cat fur) | `#2a9d8f` |
| `type` | `sweater`, `uniform`, `vest`, `dress`, `plain` | sweater |
| `build` | `normal`, `big` | normal |
| `hair` | `none`, `messy`, `short`, `bun` (+ `hairColor`) | none |
| `hat` | `null`, `police`, `beanie`, `cap` (+ `hatColor`, `headlamp`) | null |
| `glasses`, `beard` (+ `beardColor`) | bool | false |
| `shoes` | hex | `#2b3a67` |
| `height` | scale, where 0.75 = child | 1 |

## Beat (`shots[]`)
```json
{ "start": 6.0, "end": 9.6, "set": "living_room", "mood": "day",
  "actors": [ { "cast": "dad", "at": "couch_right", "to": "doorway", "expr": "worried" } ],
  "camera": { "subject": "dad", "size": "wide", "az": -15 },
  "glide": { "via": [ [0.3, -2.6, 2.2] ], "zone": "office", "seconds": 8, "lookAhead": 0.85 } }
```
- `set` is the zone the beat happens in. It is the default zone for spots and for the camera.
- `mood` is `day`, `night` or `evening`. Light blends smoothly during the glide into a beat with a different mood.
- `start` should be a caption start. Beats must be long enough for the glides: see the motion report.
- **`glide`** describes the move *into* this beat, and is optional:
  - `via`: waypoints `[x, z, height]`. Usually unnecessary, because routing through doorways, windows and entrances is automatic. Use it to steer around furniture or to shape a crane move.
  - `zone`: the zone the waypoints are in. It defaults to the **previous** beat's zone, the one the camera leaves from.
  - `seconds`: force a length. The default is computed from the speed limit.
  - `lookAhead` (0–1): how much the camera looks along its path mid-glide. The default is 0.85 with waypoints and 0.35 without.
  - The glide straddles the beat boundary, borrowing time from both beats.
- `transition` is **ignored**. The renderer warns if a plan still has one.
- **Screen transitions, for far jumps only.** When the next location is far away or a different environment (office → home, inside → outside, another city), use one of these instead of a long glide. Both are seamless: at the swap moment the frame on screen is identical to the real view, so there is still no cut. The motion check prints a TIP when a glide is long enough to deserve one.
  - `"reveal": { "screen": "<prop id>", "seconds": 3 }` on the beat you ARRIVE in. The new beat starts with that screen filling the frame and showing the previous location's last framing, live. The camera then pulls back to this beat's framing, revealing it was on a TV, laptop, phone, poster, frame or billboard here.
  - `"enter": { "screen": "<prop id>", "seconds": 2.5 }` on the beat you GO TO. During the end of the previous beat the camera pushes into a screen in the previous location, which shows this beat's opening framing. When the screen fills the frame, the camera is simply in the new place.
  - `live: true` keeps a reveal's TV playing for the rest of the beat; otherwise it holds the last image.
  - Stage it so the path is a clean dolly. Put the screen where the audience naturally looks (a TV in front of the couch, a phone on a table) with nothing between it and the camera's end framing. Glance at the swap in the stills.
  - Prefer portrait screens (phone, poster, frame) or a frame-filling TV; landscape screens fill the frame by height.

### Actors
- **Characters persist.** Once placed, a character stays where they were last placed in later beats, so you only list actors whose state changes. `hide: true` removes one.
- `at` and `to` take a spot or local `[x, z]` of the beat's zone, `"zone:spot"`, or `{ "zone", "at" }`. `to` moves the actor across the beat with a gentle start and stop.
- **`action`** is `stand` (default), `sit`, `lie`, `walk`, `run` or `jump`:
  - `walk` and `run` need `to`. Legs cycle with the real distance covered, so feet never slide. A walk is ≤ ~1.2 m/s; a run is ~2–4 m/s, framed wide.
  - `sit` uses the zone's seat height (couches, chairs).
  - `lie` lies down on the floor, or on a seat with `"on": "seat"` (e.g. the couch), or at `y` metres.
  - `jump` does `jumps` (default 1) jumps of `height` m (0.45), starting `delay` s (0.15) into the beat. It can combine with `to`.
  - Older plans: `sit: true`, `lie: true`, `run: true` still work.
  - Changing between stand, sit and lie (and height) animates over 0.6 s.
- **`face`**: characters are not stuck facing the camera.
  - Moving characters face where they go.
  - Otherwise `face` takes a spot, a cast id (`"face": "cat"`), a prop id (`"face": "tv"`), an angle in degrees (0 = toward +z, 90 = toward +x), or `"camera"` (the default for standing characters).
  - The painter shows the matching view: front, side profile (one eye, profile hat and hair) or back (hair, no face). Use it to make characters talk to each other side-on, walk away from the camera, or watch a TV with their backs to us.
- Never move a character with a new `at` while the camera can see the old or new spot: it would pop. Walk or run them with `to`. The motion check lists every such jump; add `"teleport": true` to confirm a move that happens while the camera is away.
- `zone` is an optional per-actor zone override. `ride: "<prop id>"` stands the actor on an elevator cab. `y` adds a lift in metres.
- `expr` is `neutral`, `happy`, `worried`, `sad`, `shock`, `angry`, `smug`, `bored` or `sleepy`.
- `arms` is `down`, `hips`, `wave`, `point`, `up`, `hold` or `phone`. Walking and running swing or pump the arms automatically.
- Other flags: `talk`, `blink`, `look`, `tilt`.

### Camera, presets
| key | values |
|---|---|
| `subject` | a cast id, a prop id (`bank`, `checks`), or a prop part (`lift.lift.panel`) |
| `look` | spot to look at when there's no subject (+ `lookY`) |
| `size` | `ecu`, `cu`, `mcu`, `medium`, `wide`, `establish`, `aerial` (≈14 m tall frame), `skyline` (≈26 m) |
| `angle` | `eye`, `low`, `high`, `bird`, `top` |
| `az` | degrees around the subject, 0 = from +z |
| `move` | in-beat drift: `drift` (default), `push`, `pull`, `pan`, `orbit`, `rise`, `static`, + `amount`. All are slow sine-eased moves. |
| `lens` | `normal`, `wide`, `tele`, `fisheye` (peephole). `fov` overrides it. |
| `focus` | `feet`, `hands` |
| `offset` | `[x,y,z]` world nudge of the look-at point |
| `roll` | Dutch angle in degrees |

### Camera, travelling inside one beat
```json
"camera": { "subject": "dad", "size": "medium",
            "via": [ [0.0, -0.9, 2.5], [0.3, -2.6, 2.2], [0.3, -3.8, 2.2] ],
            "to": { "zone": "street", "subject": "bank", "size": "aerial", "lens": "wide", "angle": "low" },
            "lookAhead": 0.85 }
```
- This is the same move as a glide, but inside a single beat. Prefer the beat-to-beat `glide`; use `to` only when one beat must contain the whole move.
- The camera starts at the first preset and ends at `to`, which is merged over the first, so only differences are needed.
- It flies through `via` waypoints given as `[x, z, height]` in the shot zone's local coordinates, on a smooth spline.
- Route the waypoints **over or around** furniture and **through the opening**. For example, an office window at local x 0.3 is crossed at z −3.
- Waypoints are in the beat's zone (`viaZone` to override). The move uses the same calm glide profile.
- Always check a travel shot with stills every 0.1 s.

### Camera, explicit
`{ "pos": [x, z, height], "target": [x, z, height], "fov": 50 }` uses zone-local coordinates. It suits fixed set-ups, like looking up at a tower from across the street.
