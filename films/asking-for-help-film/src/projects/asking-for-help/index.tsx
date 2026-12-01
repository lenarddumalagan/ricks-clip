import React from "react";
import { Composition, Folder } from "remotion";
import { FILM_FRAMES, HelpFilm } from "./Film";
// "Why Some People Hate Asking for Help" (9:16, Shorts/Reels). The canvas is 1080x1920; render without --scale.
// The mix (the user's narration + room-tone ambience) lives in the composition.

export const AskingForHelpRoot: React.FC = () => (
  <Folder name="asking-for-help">
    <Composition id="asking-for-help-FILM" component={HelpFilm} width={1080} height={1920} fps={30} durationInFrames={FILM_FRAMES} />
  </Folder>
);
