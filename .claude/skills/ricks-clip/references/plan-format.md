# plan.json format

One file describes the whole video: the **world** (zones + props on one map), the **cast**,
the **captions**, and the **shots** (who stands where, what the camera does).
`engine/render.mjs` renders it. Two worked examples are in `examples/`:
- `sample_plan.json` is a living room + kitchen with no `world` (auto layout).
- `multizone_plan.json` is office → street → glass elevator, showing a dolly through a window, a whip-pan, growing data props and an elevator ride.

```json
{
  "fps": 30, "width": 1080, "height": 1920,
  "audio": "narration.wav",
  "world": { "zones": [ ... ], "props": [ ... ] },
  "cast": { "<id>": { ...character spec } },
  "captions": [ { "text": "because", "start": 6.20, "end": 6.85 } ],
  "shots": [ { ...shot } ]
}
```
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
- **Lanes** are along X, 16 m apart: `[0,0]`, `[16,0]`, `[32,0]`… Zones in neighbouring lanes are joined by a lateral whip-pan.
- **Depth corridors** are along −Z, 14 m apart: `[0,0]`, `[0,-14]`… An interior's back wall (z = −3) has real window openings, so the zone behind it is visible through the window and the camera can dolly through.
  - The street zone is ~40 m wide. Keep other zones in its depth row at least 30 m away in X.
- Without `world`, every distinct shot `set` becomes a zone of that type, laid out on lanes 16 m apart.

### Zone types (`engine/src/zones.js`)
Interiors span x −3..3 and z −3..3. They are open on +z and +x (a dollhouse cut).

| type | spots (`[x, z]` or `[x, z, y]`) | notes |
|---|---|---|
| `living_room` | couch, couch_left, couch_right, center, front, window, lamp, plant, door | back window x 1.4 |
| `kitchen` | counter, counter_top, fridge, door, center, phone, window | back window x −1.4 |
| `office` | desk (sit here: behind the desk, facing camera), desk_side, desk_top, desk_left, window, cabinet, cooler, center, front, door | big back window x 0.3, 3.6 m wide |
| `street` | curb, sidewalk, sidewalk_front, road, crosswalk, lane_left, lane_right, tower | road along x, towers from z −6 |
| `glass_elevator` | plaza, lift, lift_door, left, right | makes prop `<zoneId>.lift` (option `floors`) |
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
| `tower` | `floors`, `width`, `depth`, `color`, `floorHeight`, `highlight` (n or [from,to]), `frame` | skyscraper with a window band per floor. The highlighted floors glow with an outlined frame. |
| `elevator` | `floors`, `floorHeight`, `floor` (float, keyable), `lit` (n or list) | glass shaft + cab + panel + floor display. Actors `ride` it. |
| `button_panel` | `floors`, `cols`, `lit` | standalone panel of numbered buttons for inserts |
| `coin_board` | `rows`, `cols`, `filled`, `title` | board of coin slots that fill up |
| `bar_chart` | `values` (keyable list), `max`, `height`, `colors` | physical bars that grow |
| `sign` | `text`, `w`, `h`, `bg`, `fg`, `post` | board on posts, e.g. FOR SALE / SOLD / a bank name |
| `car` | `color`, `top`, `police` | low-poly car facing +x. Key its `at` to drive it. |
| `box` | `size`, `color` | plain block |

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

## Shot
```json
{ "start": 6.2, "end": 8.13, "set": "office", "mood": "day", "transition": "whip",
  "actors": [ { "cast": "dad", "at": "desk", "sit": true, "expr": "worried" } ],
  "camera": { "subject": "dad", "size": "medium", "az": 12, "move": "push" } }
```
- `set` is the zone the shot happens in. It is the default zone for spots and for the camera.
- `mood` is `day`, `night` or `evening`, and applies to the whole world.
- **`transition`**:

| value | effect |
|---|---|
| `cut` (default) | hard cut |
| `whip` | 8 frames, the camera flies sideways from the previous shot's final framing with directional motion blur. Use it between lanes. |
| `travel` | 20 frames, a smooth in-world dolly |
| `zoom`, `blur`, `smear` | 2D blur transitions. Use them sparingly. |

  `transitionFrames` overrides the frame count.

### Actors
- `at` and `to` take a spot or local `[x, z]` of the shot's zone, `"zone:spot"`, or `{ "zone", "at" }`. `to` walks the actor across the shot.
- `zone` is an optional per-actor zone override.
- `sit: true` uses the zone's seat height. `ride: "<prop id>"` stands the actor on an elevator cab. `y` adds a lift in metres.
- `expr` is `neutral`, `happy`, `worried`, `sad`, `shock`, `angry`, `smug`, `bored` or `sleepy`.
- `arms` is `down`, `hips`, `wave`, `point`, `up`, `hold` or `phone`.
- Other flags: `talk`, `blink`, `look`, `tilt`, `flip`.

### Camera, presets
| key | values |
|---|---|
| `subject` | a cast id, a prop id (`bank`, `checks`), or a prop part (`lift.lift.panel`) |
| `look` | spot to look at when there's no subject (+ `lookY`) |
| `size` | `ecu`, `cu`, `mcu`, `medium`, `wide`, `establish`, `aerial` (≈14 m tall frame), `skyline` (≈26 m) |
| `angle` | `eye`, `low`, `high`, `bird`, `top` |
| `az` | degrees around the subject, 0 = from +z |
| `move` | `drift` (default), `push`, `pull`, `pan`, `orbit`, `rise`, `static`, + `amount` |
| `lens` | `normal`, `wide`, `tele`, `fisheye` (peephole). `fov` overrides it. |
| `focus` | `feet`, `hands` |
| `offset` | `[x,y,z]` world nudge of the look-at point |
| `roll` | Dutch angle in degrees |

### Camera, travelling between zones (dolly through a window)
```json
"camera": { "subject": "dad", "size": "medium",
            "via": [ [0.0, -0.9, 2.5], [0.3, -2.6, 2.2], [0.3, -3.8, 2.2] ],
            "to": { "zone": "street", "subject": "bank", "size": "aerial", "lens": "wide", "angle": "low" },
            "ease": "inout" }
```
- The camera starts at the first preset and ends at `to`, which is merged over the first, so only differences are needed.
- It flies through `via` waypoints given as `[x, z, height]` in the shot zone's local coordinates, on a smooth spline.
- Route the waypoints **over or around** furniture and **through the opening**. For example, an office window at local x 0.3 is crossed at z −3.
- `ease` can be `inout`, `out`, `linear` or `whip`.
- Always check a travel shot with stills every 0.1 s.

### Camera, explicit
`{ "pos": [x, z, height], "target": [x, z, height], "fov": 50 }` uses zone-local coordinates.
