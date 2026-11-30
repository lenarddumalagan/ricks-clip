# plan.json format

One file describes the whole video. `engine/render.mjs` renders it.

```json
{
  "fps": 30, "width": 1080, "height": 1920,
  "audio": "narration.wav",
  "duration": 58.4,
  "cast": { "<id>": { ...character spec } },
  "captions": [ { "text": "because", "start": 6.20, "end": 6.85 } ],
  "shots": [ { ...shot } ]
}
```

- `audio` is a path relative to plan.json, and is muxed in at the end.
- `duration` is optional. It defaults to the last shot's end.
- `captions` comes straight from `align_words.py` output (`.captions`).

## Character spec (`cast`)
| key | values | default |
|---|---|---|
| `kind` | `person`, `cat` | person |
| `outfit` | hex colour of torso (or cat fur) | `#2a9d8f` |
| `type` | `sweater`, `uniform`, `vest`, `dress`, `plain` | sweater |
| `build` | `normal`, `big` | normal |
| `hair` | `none`, `messy`, `short`, `bun` | none |
| `hairColor` | hex | `#8a5a2b` |
| `hat` | `null`, `police`, `beanie`, `cap` (+ `headlamp: true`) | null |
| `hatColor` | hex | per hat |
| `glasses` | bool | false |
| `beard` | bool, plus `beardColor` | false |
| `shoes` | hex | `#2b3a67` |
| `height` | scale, where 0.75 = child | 1 |

## Shot
```json
{ "start": 6.2, "end": 8.13, "set": "living_room", "mood": "day", "transition": "whip",
  "actors": [ { "cast": "dad", "at": "couch_right", "sit": true, "expr": "worried" },
              { "cast": "cat", "at": [-0.9, -1.2] } ],
  "camera": { "subject": "dad", "size": "wide", "angle": "eye", "az": 12, "move": "push" } }
```
- `set` is one of the keys in `SETS` in `engine/src/sets.js`, currently `living_room` and `kitchen`.
- `mood` is `day`, `night` or `evening`.
- `transition` is `cut` (the default), `whip`, `zoom` or `blur`. Use `transitionFrames` to change the default of 5.

### Actors
- `at` and `to` are a named spot of the set or `[x, z]` in metres:
  - The room spans x −3..3 and z −3..3.
  - The back wall is at z = −3 and the left wall at x = −3.
  - The camera lives on the +z side.
- `to` makes the actor walk from `at` to `to` over the shot. It also flips them to face the direction of travel.
- `sit: true` seats them at the set's seat height. Combine it with a couch spot.
- `expr` is `neutral`, `happy`, `worried`, `sad`, `shock`, `angry`, `smug`, `bored` or `sleepy`.
- `arms` is `down`, `hips`, `wave`, `point`, `up`, `hold` or `phone`.
- Other flags: `talk: true` (mouth flaps), `blink`, `look` (−1..1 eye direction), `tilt` (head tilt in radians), `flip`.

Named spots:
- living_room: `couch`, `couch_left`, `couch_right`, `center`, `front`, `window`, `lamp`, `plant`, `door`
- kitchen: `counter`, `fridge`, `door`, `center`, `phone`, `window`

### Camera, by preset (preferred)
| key | values |
|---|---|
| `subject` | cast id to frame (default: first actor) |
| `size` | `ecu` (face fills frame), `cu`, `mcu`, `medium`, `wide`, `establish` (room) |
| `angle` | `eye`, `low`, `high`, `top` (straight down) |
| `az` | degrees around the subject, 0 = from the front (+z). Keep it within about ±45° or you see outside the room. |
| `move` | `drift` (default tiny push), `push`, `pull`, `pan`, `orbit`, `rise`, `static` |
| `amount` | move strength multiplier (1) |
| `lens` | `normal` (50°), `wide` (70°), `tele` (32°), `fisheye` (peephole POV with a round mask) |
| `focus` | `feet` or `hands`, for insert shots |
| `offset` | `[x,y,z]` added to the look-at point |
| `roll` | Dutch angle in degrees |

### Camera, explicit
`{ "from": { "pos": [x,y,z], "target": [x,y,z], "fov": 50 }, "to": { ... } }` is eased across the shot.
