"""BGM をくり返し用に書き出す：PeriTune の「_loop」のファイルを、音の大きさをそろえて snd/bgm/*.mp3 にする。

使い方：python tools/build-music.py 曲のフォルダー [作り直す曲の名前…]   （ffmpeg が要る。曲は snd/SOURCES.md の配布ページの zip をほどいた物）
前後に 0.1 秒ずつ、曲の終わりと始めを足してある。sound.js はその内がわだけをくり返すので、つなぎ目で途切れない。
"""
import json, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

SRC, OUT = Path(sys.argv[1]), Path(__file__).resolve().parent.parent/'snd'/'bgm'
RATE, EDGE = 32000, 3200
SONGS = '''Sakuya Otogi4 Spirit_Steeds Endless_Woods Misty_Hollow Limpid_Water Black_Crystal OverWorld_Folk Morning_Snowfields Foreboding Desert6 Legacy_Ruins
Ancient_Gust Depthborn Kengeki Ametsuchi Amenoshita2 Amenoshita3 EpicBattle_J Thunderclap Raid_Ethnic EpicBattle_Deity'''.split()

def run(*args, data=None): return subprocess.run(['ffmpeg', '-hide_banner', *args], input=data, capture_output=True, check=True)
def build(name):
    path = next((p for kind in ('_loop.ogg', '.ogg') for p in sorted(SRC.rglob(f'*{name}{kind}'))), None)
    if not path: raise SystemExit(f'{name} が見つかりません')
    heard = json.loads(run('-i', path, '-af', 'loudnorm=print_format=json', '-f', 'null', '-').stderr.decode().rsplit('{', 1)[1].join(('{', '')))
    gain = min(-17-float(heard['input_i']), 6)
    raw = run('-v', 'error', '-i', path, '-af', f'volume={gain}dB,alimiter=limit=.89:level=0:latency=1,aresample={RATE}', '-ac', '2', '-f', 's16le', '-').stdout
    size = len(raw)//4; wrapped = raw[-EDGE*4:]+raw+raw[:EDGE*4]
    file = OUT/f'{name.lower()}.mp3'
    run('-v', 'error', '-y', '-f', 's16le', '-ar', str(RATE), '-ac', '2', '-i', '-', '-b:a', '96k', '-map_metadata', '-1',
        '-metadata', f'title={name}', '-metadata', 'artist=PeriTune', '-metadata', 'comment=CC BY 4.0 https://peritune.com/', file, data=wrapped)
    print(f"{name.lower()}: {size/RATE:.4f},  // {path.name} {float(heard['input_i']):.1f}LUFS {gain:+.1f}dB {file.stat().st_size/1e6:.2f}MB", flush=True)

OUT.mkdir(parents=True, exist_ok=True)
with ThreadPoolExecutor(4) as pool: list(pool.map(build, sys.argv[2:] or SONGS))
