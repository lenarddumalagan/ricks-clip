#!/usr/bin/env python3
"""Break a reference video into shots and print its pacing numbers.

usage: python3 analyze_reference.py video.mp4 outdir [--threshold 0.02]

Writes:
  outdir/storyboard.png   one panel per shot (mid frame) with timecodes
  outdir/shots.json       [{shot, start, end, dur}] + summary stats
Use it on a reference to measure cut rhythm, or on your own render to compare.
"""
import json, os, re, subprocess, sys, statistics
from PIL import Image, ImageDraw, ImageFont

def main():
    if len(sys.argv) < 3:
        print(__doc__); sys.exit(1)
    video, out = sys.argv[1], sys.argv[2]
    th = float(sys.argv[sys.argv.index('--threshold') + 1]) if '--threshold' in sys.argv else 0.02
    os.makedirs(out, exist_ok=True)
    probe = json.loads(subprocess.check_output(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries',
        'stream=r_frame_rate,width,height', '-of', 'json', video]))['streams'][0]
    num, den = map(int, probe['r_frame_rate'].split('/')); fps = num / den
    scores = os.path.join(out, 'scores.txt')
    subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-i', video, '-vf',
        f"scale=90:160,select='gte(scene,0)',metadata=print:file={scores}", '-an', '-f', 'null', '-'], check=True)
    arr, t = [], None
    for l in open(scores):
        m = re.search(r'pts_time:([\d.]+)', l)
        if m: t = float(m.group(1))
        m = re.search(r'scene_score=([\d.]+)', l)
        if m: arr.append((t, float(m.group(1))))
    # cut = local peak above threshold, at least 0.4s after the previous cut
    cuts, last = [0], -9
    for i, (t, v) in enumerate(arr):
        win = [x[1] for x in arr[max(0, i - 5):i + 6]]
        if i > 5 and v > th and v == max(win) and t - last > 0.4:
            cuts.append(i); last = t
    N = len(arr)
    bounds = list(zip(cuts, cuts[1:] + [N]))
    shots = [{'shot': k + 1, 'start': round(a / fps, 3), 'end': round(b / fps, 3), 'dur': round((b - a) / fps, 3)} for k, (a, b) in enumerate(bounds)]
    durs = [s['dur'] for s in shots]
    summary = {'fps': fps, 'frames': N, 'duration': round(N / fps, 2), 'shots': len(shots),
               'mean_shot': round(statistics.mean(durs), 2), 'median_shot': round(statistics.median(durs), 2),
               'shortest': min(durs), 'longest': max(durs), 'cuts_per_10s': round(len(shots) / (N / fps) * 10, 1)}
    json.dump({'summary': summary, 'shots': shots}, open(os.path.join(out, 'shots.json'), 'w'), indent=1)

    # storyboard sheet
    frames = os.path.join(out, 'frames'); os.makedirs(frames, exist_ok=True)
    for s, (a, b) in zip(shots, bounds):
        mid = (a + b) // 2
        subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-ss', str(mid / fps), '-i', video,
                        '-frames:v', '1', '-vf', 'scale=240:-2', os.path.join(frames, f"s{s['shot']:03d}.jpg")], check=True)
    font = lambda n, b=True: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans%s.ttf' % ('-Bold' if b else ''), n)
    fw = 240; fh = Image.open(os.path.join(frames, 's001.jpg')).height
    pad, lab, cols, top = 14, 44, 8, 70
    rows = (len(shots) + cols - 1) // cols
    img = Image.new('RGB', (cols * (fw + pad) + pad, top + rows * (fh + lab + pad) + pad), (18, 18, 22))
    d = ImageDraw.Draw(img)
    d.text((pad, 18), f"{os.path.basename(video)}  ·  {len(shots)} shots  ·  {N} frames  ·  {N / fps:.1f}s  ·  median shot {summary['median_shot']}s", font=font(26), fill=(240, 240, 240))
    tc = lambda s: f'{int(s // 60)}:{s % 60:05.2f}'
    for k, s in enumerate(shots):
        r, c = divmod(k, cols); x = pad + c * (fw + pad); y = top + r * (fh + lab + pad)
        img.paste(Image.open(os.path.join(frames, f"s{s['shot']:03d}.jpg")), (x, y))
        d.rectangle([x, y, x + 40, y + 24], fill=(230, 60, 60)); d.text((x + 5, y + 3), f"{s['shot']:02d}", font=font(16), fill='white')
        d.text((x, y + fh + 5), f"{tc(s['start'])} → {tc(s['end'])}", font=font(16), fill=(235, 235, 235))
        d.text((x, y + fh + 25), f"{s['dur']:.2f}s", font=font(13, False), fill=(160, 160, 170))
    img.save(os.path.join(out, 'storyboard.png'))
    print(json.dumps(summary, indent=1))

if __name__ == '__main__':
    main()
