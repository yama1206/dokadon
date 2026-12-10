"""Run the local Mixamo retargeter without touching the user's Blender project."""
import os
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory
from threading import Lock


HERE = Path(__file__).resolve().parent / 'blender'
MAX_FBX = 64_000_000
_CONVERSION = Lock()


def blender_executable():
    configured = os.environ.get('DOKADON_STUDIO_BLENDER')
    if configured and Path(configured).is_file():
        return Path(configured)
    executable = shutil.which('blender')
    if executable:
        return Path(executable)
    programs = Path(os.environ.get('ProgramFiles', r'C:\Program Files'))
    installations = sorted(programs.glob('Blender Foundation/Blender */blender.exe'), reverse=True)
    if installations:
        return installations[0]
    raise ValueError('MixamoのFBX変換にはPC側にBlenderが必要です')


def convert(raw):
    if len(raw) > MAX_FBX:
        raise ValueError('MixamoのFBXは64MB以下にしてください')
    if not raw.startswith(b'Kaydara FBX Binary  \x00\x1a\x00'):
        raise ValueError('MixamoからFBX Binary形式で書き出してください')
    if not _CONVERSION.acquire(blocking=False):
        raise ValueError('別のMixamoモーションを変換中です')
    try:
        with TemporaryDirectory(prefix='dokadon-mixamo-') as temporary:
            source = Path(temporary) / 'animation.fbx'
            result = source.with_suffix('.motion.glb')
            source.write_bytes(raw)
            command = [str(blender_executable()), '--background', str(HERE / 'hunter-attack.blend'),
                       '--disable-autoexec', '--threads', '2', '--python-exit-code', '1', '--python',
                       str(HERE / 'convert-mixamo.py'), '--', str(source), str(result)]
            process = subprocess.run(command, capture_output=True, timeout=90,
                                     creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
            if process.returncode or not result.is_file():
                details = process.stderr.decode('utf-8', errors='replace')
                if 'no longer than 10 seconds' in details:
                    raise ValueError('10秒以内のMixamoモーションを選んでください')
                if 'Mixamo joint is missing' in details or 'one Mixamo FBX action' in details:
                    raise ValueError('Mixamoの人型キャラクターのモーションをWithout Skinで書き出してください')
                raise ValueError('MixamoのFBXを変換できませんでした')
            return result.read_bytes()
    except subprocess.TimeoutExpired as error:
        raise ValueError('Mixamoの変換が時間内に完了しませんでした') from error
    finally:
        _CONVERSION.release()
