---
name: ricks-clip
description: Make vertical animated story shorts in the look of the user's reference video: flat white-ball-head stick-figure characters inside cosy 3D-rendered pastel rooms, one-word pop-up captions, a narrated mystery and a twist ending, filmed as ONE continuous take. Production rules: low-poly sets, numbers and charts built as physical 3D props, every location in one connected 3D world, and a smooth, speed-limited camera that glides between framings with no cuts, fades or blur transitions. It goes from a story idea or script plus the user's own narration audio to a finished 1080×1920 MP4, using Three.js rendered through Playwright and ffmpeg. Use this whenever the user wants a new short, episode, clip or TikTok/Reel/YouTube Short "like my video", "in my style", "like ricks-clip", or wants to turn a story idea, script or voiceover into this kind of animation. Also use it to re-time, re-caption, re-stage or fix one of these shorts.
---

# ricks-clip

Turns a story plus the user's narration into a short that matches the reference video's look
and captions, filmed as one continuous take. The numbers that define the look are in `references/style-bible.md`.
Read that file first; you'll match the reference only if you hit those numbers.

Five production rules apply to every video. They are explained in the style bible:
1. **Simplified low-poly geometry, real buildings.** Sets are clean, chunky and geometric with flat toon colours and no clutter, so the flat 2D characters are always the focal point.
   - Rooms are closed, with thick walls, ceilings and real doorways. Buildings have real insides: the glass elevator rides up inside the tower's atrium.
   - The camera stays inside the room it films, so nothing ever looks cut open.
2. **Diegetic 3D data.** Every number, chart or story beat is a physical prop in the scene: a check pile, a 3D price, a lit window band, a button panel. It is never a 2D overlay. Captions are the only overlay.
3. **Connected multi-zone staging.** All locations share one 3D world, connected the way real places are: doorways between rooms, an office window onto the street, a tower entrance on that street. Glides route through those openings automatically.
4. **One continuous take.** There are no cuts, no fades and no blur or whip transitions. The camera glides smoothly and unhurriedly from one framing to the next, through those openings.
   - On-screen motion peaks at ~55°/s, brisk but smooth.
   - Moves ease in and out.
   - Mid-flight the camera looks where it is going.
   - Characters persist and walk on camera.
   - **Exception for far jumps.** When the story jumps to a far or different environment (office → home, inside → outside), the camera may pull back from, or push into, a TV, laptop, phone, poster, frame or billboard showing the other place (`reveal` / `enter`). The frame at the swap is identical, so it is still one continuous shot.
5. **Living characters.** They are flat cutouts but not stuck facing the camera.
   - They face where they walk, face each other, and show their backs or profiles.
   - They stand, sit, lie down, walk, run and jump, with smooth changes between poses.

## Files
| Path | What |
|---|---|
| `references/style-bible.md` | Continuous-take pacing, framing mix, caption spec, cast, sets, palette, production rules, story shape |
| `references/plan-format.md` | The `plan.json` the renderer reads: world, props, cast, captions, beats, glides, camera presets |
| `scripts/setup.sh` | One-time install (three.js, font) and checks for ffmpeg and Playwright |
| `scripts/align_words.py` | Narration audio + script → word timings + caption chunks |
| `scripts/analyze_reference.py` | Any video → storyboard sheet + shot-length stats (on our renders: a pop/cut detector) |
| `engine/render.mjs` | `plan.json` → MP4 (or a stills sheet). It always runs a motion and continuity check first. |
| `engine/src/zones.js` | Locations: living room, kitchen, office, street, glass elevator, house front. Add new zones here. |
| `engine/src/props.js` | Diegetic data props (piles, 3D numbers, towers with window bands, elevator, button panel, coin board, bar chart, signs, cars) |
| `engine/src/world.js` | Puts every zone and prop into one continuous coordinate space and animates prop `keys` |
| `engine/src/character.js` | 2D character painter. Add outfits, hats and expressions here. |
| `examples/sample_plan.json` | 19 s: living room → doorway → kitchen, with the dad walking on camera |
| `examples/screen_reveal_plan.json` | 23 s: office → pull back: it was on the living-room TV → mom reacts → push into her phone → back in the office |
| `examples/movements_plan.json` | 17 s: walk, run, jump, sit, lie on the couch, walk away (front / side / back views) |
| `examples/multizone_plan.json` | 41 s: office → out the window → tower band climbing → in through the entrance → lobby → elevator ride inside the atrium |

Run all commands from this skill's directory. Run `bash scripts/setup.sh` once per machine.

## Workflow

### 1. Story and script
If the user has only an idea, write the script to the story shape in the style bible:
- Aim for ~160 words for ~58 s.
- Open with a one-sentence hook that states the whole premise.
- Escalate, have the turn fail funnily, then deliver a twist that recontextualises the opening, with the punchline as the last line.
- Use short, plain sentences, because every word becomes an on-screen caption.

Show the script to the user. They record the narration, and the skill never generates the voice.
Save the script as `script.txt` with exactly the words spoken.

### 2. Time the words
```bash
python3 scripts/align_words.py narration.wav script.txt words.json
```
- This estimates word times offline from the pauses in the audio.
- If the user has a transcript with word timestamps (from any transcription tool), pass it with `--words their.json` for exact timing.
- No audio yet? Use `--no-audio script.txt words.json` to plan with draft timing, then rerun once the narration exists. Captions and beats all key off this file, so they re-time automatically.

### 3. Plan the world, then the beats
Write `plan.json` (see `references/plan-format.md`) next to the audio and copy `captions` from `words.json`.

**World map first (rule 3).**
- List the story's locations and place them as zones in `world.zones`. Glide time grows with distance, so put locations the story moves between **close together**:
  - **Depth.** A location the character looks out at goes *behind* the interior, 14 m back. Examples: an office window onto the street, a living room window onto the yard.
  - **Side by side.** Rooms the story walks between share a wall with a doorway, e.g. living room `[0,0]` and kitchen `[6.3,0]`.
  - **Natural nesting.** Put things where they really are. The elevator is inside the building, so use the `glass_elevator` zone (a real tower with an entrance, lobby and atrium) with its front on the street's sidewalk, e.g. street `[0,-14]` and tower zone `[0,-20]` with `plaza: false`.
  - **Lanes.** Use separate lanes 16 m apart only for locations the camera never travels between often.
- Then add the **data props (rule 2)**: every number or quantity the narration mentions becomes a keyed prop in `world.props`, timed to its word.
  - "70 checks" is a pile whose count goes from 0 to 70.
  - "$48,500" is a `number` counting up.
  - "floor twelve" is a tower `highlight` climbing to 12.
  - "all the way up" is an elevator `floor` key.

**Then the beats (rule 4: one continuous take).**
- **Beats, not cuts.** Each `shots[]` entry is a framing the camera reaches and drifts on. The camera glides between consecutive beats automatically. Never add `transition`; it is ignored.
  - Start each beat on a caption.
  - Beats run ~2.5–5 s, so a 58 s video has about 12–20.
  - A small reframe on the same subject fits in 2–3 s. Crossing a room needs 4–6 s. Flying through a window to another zone needs 6–10 s.
  - The motion check tells you exactly.
- **Openings are automatic.** Glides between rooms, or into and out of buildings, route through the real doorway, window or entrance by themselves. Add `glide.via` only to steer around furniture or shape a crane move.
- **Stage it like a real camera operator would.**
  - Watch someone walk through a doorway from the room they leave, then follow them into the next room.
  - Film a tall building from across the street looking up, not by flying 30 m up and down past its facade.
  - Let a character pause (e.g. at an entrance) while the camera arrives, then walk.
- **Act it out.** Characters persist, so only list what changes.
  - Use `action` (`walk`, `run`, `jump`, `sit`, `lie`) and `to` for anything the camera might see.
  - Use `face` to point people at each other, at a TV, or away from the camera.
  - Give each beat some physical business: someone sits down, gets up, walks to the window, jumps for joy, runs out.
  - Frame runs wide, and walks medium or wider.
- **Far jumps use a screen.** Going to a far or different environment? Put a screen prop (`tv`, `laptop`, `phone`, `poster`, `frame`, `billboard`) where the story can use it and add `reveal` (on the arriving beat) or `enter` (to push in from the previous one).
  - Prefer story-meaningful screens: the news on the family TV, a video call on a phone, a photo on the wall, a billboard on the street.
  - Use at most one or two per video, so they stay special.
- **Show what the words say.** Each beat illustrates its captions: "the police." frames the cop, and a number frames its prop as it changes.
- **Vary the framing** using the reference's mix: roughly 30% face close-ups, 25% mediums, 25% wides and 20% specials (prop inserts, peephole POV, top-down, low-angle authority shots).
  - Two neighbouring beats shouldn't share both the same size and the same angle.
  - The bigger the framing change, the longer the glide.
- **In-beat life.** Use gentle `push`/`pan`/`orbit`/`rise`. The energy comes from caption pops, character reactions and props changing, not from the camera racing.
- **Stay consistent.** The same character keeps the same cast id and outfit. A mood change between beats blends the light during the glide.
- **Missing pieces.** If the story needs a zone or prop the engine lacks, add it in `zones.js` or `props.js` first. Follow rule 1:
  - a few rounded `block()`s, cylinders and cones
  - flat palette colours and ink outlines
  - no textures beyond a bold pattern, no clutter
  - make it keyable if it carries data

### 4. Check before rendering
**Motion and continuity check** (seconds, no drawing):
```bash
node engine/render.mjs work/plan.json work/x.mp4 --check          # add --motion-log for per-frame °/s
```
It prints the peak on-screen motion and 0 cuts, then warns about:
- any glide squeezed shorter than it needs, with how many seconds to add
- any span faster than the limit
- any leftover `transition`

Fix every warning:
- Lengthen the two beats around a squeezed glide, merge beats, or pick framings closer together.
- Slow fast action: longer prop keys, slower walks, wider framing.

Only raise `motion.maxMotion` if the user asks for a livelier camera. Every render runs this check first; `--strict` refuses to render while it warns.

**Then render stills** and look at the sheet:
```bash
node engine/render.mjs work/plan.json work/check.jpg --scale 0.5 --stills 0.5
```
Fix what you see before a full render:
- the camera inside furniture, or the subject blocked by furniture
- a glide grazing a wall or a door jamb (check glides at `--stills 0.1`)
- anything that looks unnatural: a lift outside its building, a room you can see out of through a missing wall, a character floating or walking through furniture
- a character popping in or out (they persist; use `to` or `hide` while off camera, `teleport: true` to confirm an off-camera move)
- a screen transition whose end framing hides the screen or the people (the reveal should end on a readable composition)
- the subject cut off at the frame edge
- the caption covering a face in a close-up (nudge the camera with `offset`)
- an empty frame
- the wrong mood

Repeat until every still reads clearly on its own.

### 5. Render
```bash
node engine/render.mjs work/plan.json work/preview.mp4 --scale 0.5   # fast preview, ~0.2 s/frame
node engine/render.mjs work/plan.json work/final.mp4                 # 1080x1920
```
- A 60 s preview takes about 6 minutes in a cloud sandbox.
- The full-resolution render is roughly 3× slower. Run it on the user's own machine when you can.
- The renderer grades the video (saturation, vignette, grain) and muxes `audio` at the end.
- Use `--from`/`--to` (frame numbers) to re-render a section.

### 6. Review
- Send the user the preview plus a stills sheet and ask what to change. Iterate in versions (`v1`, `v2`…) and keep the old ones.
- `scripts/analyze_reference.py` makes a storyboard of any video. On a continuous take it should find about 1 "shot", because there are no cuts. More than that means something pops: look at those timestamps.

## Notes
- Characters are 2D canvas drawings shown as camera-facing billboards in the 3D world. That's deliberate, because it's what makes the look. Don't model them in 3D.
- Write explicit `camera.from/to` only when a preset can't get the shot.
- If the user hands you a new reference video, run `analyze_reference.py` on it first. Then update the style bible's numbers if they intend it as the new target.
