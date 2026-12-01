"""Forced-align a known script to a narration with pocketsphinx (offline, model ships with the pip package).
usage: python3 align.py narration.wav script.txt transcript.json
Writes the transcript format scripts/cues.py reads: [{s, e, t, words:[{w, s, e}]}], keeping the script's own
spelling and punctuation on each word (the captions show them)."""
import json, re, subprocess, sys
from pocketsphinx import Decoder

wav, script, out = sys.argv[1:4]
raw = subprocess.run(["ffmpeg", "-v", "error", "-i", wav, "-ac", "1", "-ar", "16000", "-f", "s16le", "-"], capture_output=True, check=True).stdout
tokens = open(script).read().split()                              # as written: You're, floors., "I'll
norm = [re.sub(r"[^a-z']", "", t.lower().replace("’", "'")).strip("'") for t in tokens]
d = Decoder(samprate=16000, bestpath=False, beam=1e-120, wbeam=1e-100, pbeam=1e-120, lpbeam=1e-100, lponlybeam=1e-100)
missing = [w for w in set(norm) if not d.lookup_word(w)]
if missing: sys.exit(f"not in the pronouncing dictionary: {missing}")
d.set_align_text(" ".join(norm))
d.start_utt(); d.process_raw(raw, full_utt=True); d.end_utt()
hyp = d.hyp()
if hyp is None: sys.exit("alignment failed (the audio may not match the script)")
seg = [w for w in d.seg() if w.word not in ("<sil>", "<s>", "</s>", "[NOISE]") and not w.word.startswith("(")]
if len(seg) != len(norm): sys.exit(f"alignment returned {len(seg)} words for {len(norm)} in the script")
words = [{"w": tok, "s": round(a.start_frame / 100, 2), "e": round((a.end_frame + 1) / 100, 2)} for tok, a in zip(tokens, seg)]
json.dump([{"s": words[0]["s"], "e": words[-1]["e"], "t": " ".join(tokens), "words": words}], open(out, "w"), indent=1)
print(f"-> {out}: {len(words)} words, {words[0]['s']}–{words[-1]['e']} s")
