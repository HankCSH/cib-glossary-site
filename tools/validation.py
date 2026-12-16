"""Read-only preflight for final review files."""
import json
import math
import subprocess
from functools import lru_cache
from pathlib import Path


def unique(pairs):
    result = dict(pairs)
    if len(result) != len(pairs):
        raise ValueError("Duplicate provider code")
    return result


def provider_map(text):
    mapping = json.loads(text, object_pairs_hook=unique)
    languages = ('hk', 'cn', 'it', 'th')
    if set(mapping) != {f'v-{loc}-{n}' for loc in languages for n in '257'}:
        raise ValueError("Expected twelve neutral codes")
    folders = set()
    for loc in languages:
        remaining = {'CosyVoice3', 'ElevenLabs', 'OpenArt'}
        for n in '257':
            entry = mapping[f'v-{loc}-{n}']
            if not isinstance(entry, list) or len(entry) != 2 or entry[0] not in remaining:
                raise ValueError(f"Duplicate or unknown provider for {loc}")
            remaining.remove(entry[0])
            folder = entry[1]
            if folder is None:
                continue
            if (not isinstance(folder, str) or not folder.strip() or Path(folder).is_absolute()
                    or '..' in Path(folder).parts or not Path(folder).name or Path(folder) in folders):
                raise ValueError(f"Invalid or reused source for {loc}")
            folders.add(Path(folder))
    return mapping


@lru_cache(maxsize=512)
def duration(path):
    raw = subprocess.check_output(['ffprobe', '-v', 'error', '-show_streams',
                                   '-show_format', '-of', 'json', str(path)])
    info = json.loads(raw)
    streams = info['streams']
    types = {s['codec_type']: s for s in streams}
    if len(streams) != 2 or set(types) != {'video', 'audio'} or 'mp4' not in info['format']['format_name'].split(','):
        raise ValueError('Expected MP4 with one audio and one video track')
    video, audio = types['video'], types['audio']
    if (video['codec_name'] != 'h264' or video['pix_fmt'] != 'yuv420p'
            or audio['codec_name'] != 'aac' or audio.get('profile') != 'LC'
            or audio['channels'] not in (1, 2)):
        raise ValueError('Expected H.264 4:2:0 and mono/stereo AAC-LC')
    lengths = [float(s['duration']) for s in (video, audio, info['format'])]
    if not all(math.isfinite(x) and x > 0 for x in lengths) or max(lengths)-min(lengths) > 1:
        raise ValueError('Invalid or mismatched track lengths')
    return lengths[0]


@lru_cache(maxsize=1024)
def frame(path, second):
    # Exclude the lower subtitle band. Decode one small grayscale sample in memory.
    data = subprocess.check_output(['ffmpeg', '-nostdin', '-v', 'error', '-threads', '1',
        '-ss', str(second), '-i', str(path), '-frames:v', '1', '-vf',
        'crop=iw:ih*0.75:0:0,scale=48:24,format=gray', '-f', 'rawvideo', '-'])
    if len(data) != 48*24:
        raise ValueError('Missing video frame')
    return data


def validate(path, original, expected):
    length = duration(original)
    if abs(length-expected) > 1 or abs(duration(path)-length) > 1:
        raise ValueError('Duration differs from original or catalog by over one second')
    if path == original:
        return
    for fraction in (0.15, 0.5, 0.85):
        t = round(length*fraction, 2)
        a, b = frame(original, t), frame(path, t)
        if sum(abs(x-y) for x, y in zip(a, b))/len(a) > 12:
            raise ValueError(f'Visual mismatch at {t}s')
