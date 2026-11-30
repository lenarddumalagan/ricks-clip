#!/usr/bin/env python3
"""Time the script's words to the user's narration and build pop-up captions.

usage:
  python3 align_words.py narration.wav script.txt out.json
  python3 align_words.py narration.wav script.txt out.json --words words.json   # exact timings from a transcriber
  python3 align_words.py --no-audio script.txt out.json [--wps 2.8]            # draft timing, no audio yet

Without --words it estimates timings offline: it finds the speech runs with ffmpeg
silencedetect, snaps sentence/comma ends onto the pauses, and spreads the words in
between by syllable count. That is usually within ~0.15s per word, good enough for
one-word captions. If a transcript with word times exists (any tool; a list of
{"word","start","end"} or {"text","start","end"}), pass it with --words.

out.json = {"duration", "words": [{word,start,end}], "captions": [{text,start,end}]}
"""
import json, re, subprocess, sys

FUNCTION = set('a an the to of in on at by for and but or so his her my your our their its is was are be he she it we they i you that this with from as into up'.split())

def syllables(w):
    w = re.sub(r'[^a-z]', '', w.lower())
    if not w: return 1
    n = len(re.findall(r'[aeiouy]+', w))
    if w.endswith('e') and not w.endswith(('le', 'ee')) and n > 1: n -= 1
    return max(1, n)

def duration(path):
    return float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path]).decode().strip())

def speech_runs(path, total):
    log = subprocess.run(['ffmpeg', '-hide_banner', '-i', path, '-af', 'silencedetect=noise=-32dB:d=0.14', '-f', 'null', '-'],
                         capture_output=True, text=True).stderr
    starts = [float(x) for x in re.findall(r'silence_start: ([\d.]+)', log)]
    ends = [float(x) for x in re.findall(r'silence_end: ([\d.]+)', log)]
    runs, cur = [], 0.0
    for s, e in zip(starts, ends + [total] * (len(starts) - len(ends))):
        if s - cur > 0.08: runs.append([cur, s])
        cur = e
    if total - cur > 0.08: runs.append([cur, total])
    return runs or [[0, total]]

def estimate(words, runs):
    wts = [syllables(w) + 0.35 for w in words]
    W = sum(wts)
    speech = [(b - a) for a, b in runs]; S = sum(speech)
    # anchor: punctuation-ended words snap their END to the nearest pause boundary
    run_end_frac, acc = [], 0
    for d in speech[:-1]:
        acc += d; run_end_frac.append(acc / S)
    cum, acc = [], 0
    for w in wts:
        acc += w; cum.append(acc / W)
    anchors = {}  # word index -> speech-time fraction
    used = set()
    for i, w in enumerate(words[:-1]):
        if re.search(r'[.,?!;:—]$', w):
            best = min(range(len(run_end_frac)), key=lambda j: abs(run_end_frac[j] - cum[i]), default=None)
            if best is not None and best not in used and abs(run_end_frac[best] - cum[i]) < 0.07:
                anchors[i] = run_end_frac[best]; used.add(best)
    anchors[len(words) - 1] = 1.0
    # piecewise-linear remap of cumulative weights between anchors
    fr, prev_i, prev_f = [], -1, 0.0
    for i in sorted(anchors):
        seg_w = sum(wts[prev_i + 1:i + 1]); acc = 0
        for j in range(prev_i + 1, i + 1):
            s0 = prev_f + (anchors[i] - prev_f) * (acc / seg_w)
            acc += wts[j]
            s1 = prev_f + (anchors[i] - prev_f) * (acc / seg_w)
            fr.append((s0, s1))
        prev_i, prev_f = i, anchors[i]
    def to_real(f):
        t = f * S
        for (a, b), d in zip(runs, speech):
            if t <= d + 1e-9: return a + t
            t -= d
        return runs[-1][1]
    return [{'word': w, 'start': round(to_real(a), 3), 'end': round(to_real(b) - 0.01, 3)} for w, (a, b) in zip(words, fr)]

def captions(words, gap_hide=0.6):
    """1–3 word pop-ups: short function words ride with the next word, never across punctuation."""
    caps, cur = [], []
    def flush():
        if cur: caps.append({'text': ' '.join(x['word'] for x in cur), 'start': cur[0]['start'], 'end': cur[-1]['end']})
        cur.clear()
    for i, w in enumerate(words):
        cur.append(w)
        bare = re.sub(r'[^a-z\']', '', w['word'].lower())
        ends_phrase = bool(re.search(r'[.,?!;:—]$', w['word']))
        nxt = words[i + 1] if i + 1 < len(words) else None
        joinable = bare in FUNCTION and nxt and not ends_phrase and len(cur) < 3 and len(' '.join(x['word'] for x in cur) + nxt['word']) <= 16
        if not joinable: flush()
    flush()
    for a, b in zip(caps, caps[1:]):  # hold each caption until the next one unless there's a real pause
        a['end'] = b['start'] if b['start'] - a['end'] < gap_hide else a['end'] + 0.25
    caps[-1]['end'] += 0.4
    return caps

def main():
    a = sys.argv[1:]
    if not a or '-h' in a: print(__doc__); sys.exit(0)
    no_audio = '--no-audio' in a
    pos = [x for i, x in enumerate(a) if not x.startswith('--') and (i == 0 or a[i - 1] not in ('--words', '--wps'))]
    if no_audio: script, out = pos[0], pos[1]; audio = None
    else: audio, script, out = pos[0], pos[1], pos[2]
    words = open(script).read().split()
    if '--words' in a:
        raw = json.load(open(a[a.index('--words') + 1]))
        raw = raw.get('words', raw) if isinstance(raw, dict) else raw
        timed = [{'word': r.get('word') or r.get('text'), 'start': r['start'], 'end': r['end']} for r in raw if (r.get('word') or r.get('text', '')).strip()]
        total = duration(audio) if audio else timed[-1]['end'] + 0.5
    elif no_audio:
        wps = float(a[a.index('--wps') + 1]) if '--wps' in a else 2.8
        total = len(words) / wps + 0.6
        timed = estimate(words, [[0.2, total - 0.4]])
    else:
        total = duration(audio)
        timed = estimate(words, speech_runs(audio, total))
    caps = captions(timed)
    json.dump({'duration': round(total, 3), 'words': timed, 'captions': caps}, open(out, 'w'), indent=1)
    print(f'{len(timed)} words, {len(caps)} captions, {total:.2f}s -> {out}')

if __name__ == '__main__':
    main()
