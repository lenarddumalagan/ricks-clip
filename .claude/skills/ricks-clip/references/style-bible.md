# Style bible (measured from the reference short)

Everything below was measured from the reference video (58.4 s, 30 fps, 1751 frames).
Match these numbers. When a new video drifts from them, it stops looking like the reference.

## Format
- 9:16 vertical, 1080×1920 delivery, 30 fps, 55–60 s.
- Narrated story, ~160 words (~2.8 words/s). Narration runs wall to wall, so there is no silent intro.

## Pacing (the biggest part of the look)
| Metric | Reference |
|---|---|
| Shots | 44 |
| Median shot | 0.87 s |
| Mean shot | 1.33 s |
| Shortest / longest | 0.40 s / 4.4 s |
| Cuts per 10 s | 7.5 |

- Cut on caption boundaries. A new shot starts exactly when a caption word or phrase starts.
- Most shots cover 1–2 captions. Hold longer (2–4 s) only for a reveal or a punchline.
- Every shot moves, usually with a slow push-in. A shot never sits completely still.
- Transitions are hard cuts, or 4–6 frame whip or zoom blurs on scene changes. There are no dissolves.

## Shot mix (approximate share of the 44 shots)
- ~30% close-ups and extreme close-ups of faces. The reaction is the joke.
- ~25% mediums (one character, knees up).
- ~25% wides that show the whole room with the character small. Cameras sit higher and use wider lenses than you'd think, with the ceiling often visible.
- ~20% specials, which sell the story:
  - insert of an object (a couch leg next to a tape measure, slippers on the floor)
  - POV through a door peephole (`lens: fisheye`)
  - top-down onto a bed
  - low angle up at an authority figure (a cop), with a slight Dutch roll

## Captions
- One word, or 2–3 words when short function words lead ("the bed", "dad is", "on the couch").
- Lowercase, exactly as spoken, keeping the punctuation (`left.` `inch?` `the couch,`). The first word of the video is capitalised.
- White, heavy rounded sans (Nunito Black), thick near-black outline and a small drop shadow.
- Centred horizontally, about 70% down the frame, with letters about 4.6% of the frame height.
- Pops in over ~2 frames (scale 0.82 → 1) and holds until the next caption.

## Characters
- Big white ball head with a thick ink outline, dot eyes and a tiny mouth line. Brows carry the emotion.
- Bean torso in one flat colour with a soft shade on one side. Thin black stick legs and arms, small round hands.
- Height about 1.7 m in world units. The head is about 25% of the height, the torso about 23% and the legs about 50%.
- Cast from the reference (reuse these for the same feel):

| Role | Look |
|---|---|
| Dad | Teal sweater `#2a9d8f`, round glasses, messy brown hair |
| Daughter | Pink `#f28ab2`, orange hair `#f08a3c` in a bun |
| Cop | Blue uniform `#2d4fb8`, police cap with gold star, gold badge, belt |
| Stranger or burglar | Charcoal beanie, big brown beard or stubble, yellow vest over dark top |
| Cat | Orange tabby `#f29b38`, cream belly, big yellow eyes. A recurring witness. |

## Sets and light
- Cosy 1960s-pastel suburban house: chunky rounded furniture, ink outlines, painted texture, posters on the walls, plants, lamps.
- Living room: cream striped wallpaper `#efe6d2`, yellow curtains `#f2b632`, red couch `#c8332b`, rug with a red border, wood floor.
- Kitchen: yellow walls `#f6d24a`, teal/white checker floor `#25a6a6`, teal cabinets `#62c5c0`, pale-blue fridge with magnets, red wall phone, teal pendant lamp.
- Bedroom (top-down): navy dotted wallpaper, orange headboard, pale bedding.
- Exterior: pale teal clapboard house, navy shutters, red door, green lawn, FOR SALE / SOLD sign.
- Light moods:
  - `day`: warm white key through the window.
  - `night`: deep blue ambient with warm practical lamps and a moon in the window.
  - `evening`: orange key.
- Grade: slight saturation boost, soft vignette, fine grain. The renderer applies these in ffmpeg.

## Story shape (the reference)
1. **Hook (0–3 s).** The whole premise in one sentence ("A man moved into a house where every single night, one couch moved an inch to the left.").
2. **Escalation (3–35 s).** The family notices, the dad loses his mind, the police come and shrug, and the dad stakes out the room at night.
3. **Turn (35–47 s).** The stakeout fails in a funny way: he wakes up, and the thing happened anyway.
4. **Twist (47–58 s).** A reveal recontextualises everything, often a character from before (the previous owner still has a key). The last line is the punchline.
