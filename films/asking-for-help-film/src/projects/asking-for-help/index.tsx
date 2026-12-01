import React from "react";
import { Composition, Folder } from "remotion";
import { FILM_FRAMES, HelpFilm } from "./Film";
// "Why Some People Hate Asking for Help" (16:9, YouTube). The canvas is 2560x1440; render with --scale=0.75 for 1920x1080.
// The mix (the user's narration + room-tone ambience) lives in the composition.

export const AskingForHelpRoot: React.FC = () => (
  <Folder name="asking-for-help">
    <Composition id="asking-for-help-FILM" component={HelpFilm} width={2560} height={1440} fps={30} durationInFrames={FILM_FRAMES} />
  </Folder>
);
