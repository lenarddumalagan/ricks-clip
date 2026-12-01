# Style bible (measured from the reference short)

Everything below was measured from the reference video (58.4 s, 30 fps, 1751 frames).
Match these numbers. When a new video drifts from them, it stops looking like the reference.

## Format
- 9:16 vertical, 1080×1920 delivery, 30 fps, 55–60 s.
- Narrated story, ~160 words (~2.8 words/s). Narration runs wall to wall, so there is no silent intro.

## Pacing: ONE CONTINUOUS TAKE (user rule, replaces the reference's cutting)
The reference cuts every ~0.9 s (44 shots, median 0.87 s, 7.5 cuts per 10 s). **The user's rule
overrides that: no cuts, no fades, no blur or whip transitions, ever.** The whole video is one
unbroken camera move through the connected world. Keep the reference's *energy* by other means:
- **Beats instead of shots.** Each `shot` is now a framing the camera holds and drifts on, and between beats it glides.
  - A beat lasts ~2.5–5 s and starts on a caption.
  - A video of ~58 s has about 12–20 beats.
  - Small framing changes (same subject, a new size or angle) fit in 2–3 s.
  - Crossing a room or flying through a window needs 6–10 s. The motion check gives the exact figure.
- **Brisk but smooth camera.** On-screen motion peaks at ~55°/s (`plan.motion.maxMotion`).
  - Glides ease in, cruise, and ease out (peak speed only 1.4× average).
  - The camera turns to look where it is going while flying through openings, and never spins.
- **Life comes from the scene, not the edit.** The rhythm the cuts gave is carried by:
  - caption pops (still one per word or phrase)
  - characters reacting and walking (walk ≤ ~1.2 m/s, framed medium or wider)
  - data props changing on the word that names them
  - slow in-beat moves: push, pan, orbit, rise
- **Continuity is physical.** Characters stay where they were last placed. To move them on camera, use `to` (a walk). Only place a character somewhere new while the camera is away from both spots.

## Framing mix (measured as share of the reference's 44 shots; use it for the beats)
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
- They stay flat 2D cutouts (the look), but are NOT stuck facing the camera.
  - Each has a facing direction in the world and is drawn from the matching side: front, side profile, or back.
  - They face where they walk, face each other when talking, and turn their backs to watch a TV.
- Movements: stand, sit (bent knees), lie down (floor or couch), walk, run (pumping arms, forward lean), jump (arms up, legs tucked). Changes between them animate.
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
- Cosy 1960s-pastel suburban house: chunky rounded low-poly furniture, ink outlines, a few posters, a plant, lamps. See Production rule 1.
- Living room: flat cream walls `#efe6d2`, yellow curtains `#f2b632`, red couch `#c8332b`, rug with a red border, wood floor.
- Kitchen: yellow walls `#f6d24a`, teal/white checker floor `#25a6a6`, teal cabinets `#62c5c0`, pale-blue fridge with magnets, red wall phone, teal pendant lamp.
- Bedroom (top-down): navy dotted wallpaper, orange headboard, pale bedding.
- Exterior: pale teal house front (flat, no clapboard lines), navy shutters, red door, green lawn, FOR SALE / SOLD sign.
- Light moods:
  - `day`: warm white key through the window.
  - `night`: deep blue ambient with warm practical lamps and a moon in the window.
  - `evening`: orange key.
- Grade: slight saturation boost, soft vignette, fine grain. The renderer applies these in ffmpeg.

## Production rules (set by the user; these override the reference where they differ)

1. **Simplified low-poly geometry.** Sets avoid photorealistic PBR materials and dense surface clutter.
   - Buildings, vehicles and furniture stay clean and geometric, so the flat 2D cutout characters remain the clear focal point.
   - Build from a few chunky rounded `block()`s, cylinders and cones with flat toon colours and ink outlines.
   - Allowed: a bold pattern from the reference, like the kitchen's checker floor, and painted corner shading.
   - Not allowed: wood grain, wallpaper stripes, brick textures, tiny knick-knacks or more than ~6 props per room. If a prop doesn't serve the story or the composition, leave it out.
   - **Real buildings, not stage sets.** Rooms are closed: four thick walls, a ceiling, and doorways and windows with frames. Buildings have insides: an office tower has an entrance, a lobby and an atrium. Things that belong inside a building are inside it; the glass elevator rides up *inside* the atrium, never stuck on the outside. The camera never shows a cut-open wall.
2. **Diegetic 3D data and props.** Numbers, charts and story beats are built into the 3D scenery as physical props, never flat 2D overlays.
   - Examples: stacked check piles, a 19-floor elevator button panel, highlighted skyscraper window bands, coin boards, extruded 3D price tags, physical bar charts.
   - The only 2D overlay allowed is the narration caption.
   - Animate the data with prop `keys`, so the pile grows, the counter counts and the lit band climbs the tower, timed to the word that says it.
3. **Connected multi-zone staging.** Separate locations sit in one continuous 3D coordinate space, all present at once.
   - Example locations: office interior, skyscraper street, glass elevator shaft.
   - Layout: zones sit along shared Z-depth corridors (one behind another, joined by real window openings) and X-axis lanes (side by side, 16 m apart).
   - This lets the camera glide through a window into the next location, or along a lane to the next one. Every location change is a camera move; there are no cuts at all.
   - Plan the world map first, then the beats. Put the locations a story moves between close together and connect them the way real places connect: the kitchen through a doorway next to the living room, the office window looking onto the street, the tower's entrance on that street. Then the camera follows a path a real camera could take.
4. **One continuous take.** No cuts, fades or blur/whip transitions. Smooth camera moves only. See Pacing above.
   - **Screen transitions for far jumps.** When the story jumps somewhere far or to a different environment (office → home, inside → outside), the camera may pull back from, or push into, a TV, laptop, phone, poster, picture frame or billboard showing the other place.
     - For example, the office we were just in turns out to be on the living-room TV.
     - The frame at the swap is identical, so it is still one continuous shot.
     - Use it only for those far jumps; nearby moves glide.

## Story shape (the reference)
1. **Hook (0–3 s).** The whole premise in one sentence ("A man moved into a house where every single night, one couch moved an inch to the left.").
2. **Escalation (3–35 s).** The family notices, the dad loses his mind, the police come and shrug, and the dad stakes out the room at night.
3. **Turn (35–47 s).** The stakeout fails in a funny way: he wakes up, and the thing happened anyway.
4. **Twist (47–58 s).** A reveal recontextualises everything, often a character from before (the previous owner still has a key). The last line is the punchline.
