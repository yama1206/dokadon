"""Start the local Studio and the installed ComfyUI backend on demand."""
import ctypes
import json
import os
from pathlib import Path
import subprocess
import sys
import time
from urllib.request import urlopen
import webbrowser

BASE = Path(__file__).resolve().parent
DATA = Path(os.environ.get('DOKADON_STUDIO_DATA', Path(os.environ['LOCALAPPDATA']) / 'DOKADON Studio'))
STUDIO = 'http://127.0.0.1:8719'
COMFY = 'http://127.0.0.1:8188'


def endpoint(url):
    try:
        with urlopen(url, timeout=2) as response:
            return json.load(response)
    except (OSError, ValueError):
        return {}


def background(args, cwd, log_name):
    with (DATA / log_name).open('ab') as log:
        return subprocess.Popen([str(arg) for arg in args], cwd=cwd, stdout=log, stderr=subprocess.STDOUT,
                                stdin=subprocess.DEVNULL, creationflags=subprocess.CREATE_NO_WINDOW)


def wait_for(url, key, process, seconds):
    end = time.monotonic() + seconds
    while time.monotonic() < end:
        if key in endpoint(url):
            return
        if process.poll() is not None:
            break
        time.sleep(1)
    raise RuntimeError('起動ログを確認してください。')


def comfy_command(port=8188):
    install = Path(os.environ['LOCALAPPDATA']) / 'Comfy-Desktop'
    home = install / 'ComfyUI-Installs/ComfyUI/ComfyUI'
    python = home / '.venv/Scripts/python.exe'
    shared = install / 'ComfyUI-Shared'
    models = shared / 'models/checkpoints/hunyuan_3d_v2.1.safetensors'
    if not all(path.is_file() for path in (python, home / 'main.py', models)):
        raise RuntimeError('Comfy DesktopまたはHunyuan3D 2.1の既存インストールが見つかりません。')
    user = DATA / 'comfy-user'
    user.mkdir(exist_ok=True)
    config = DATA / 'comfy-models.yaml'
    config.write_text('studio:\n  base_path: ' + json.dumps(shared.joinpath('models').as_posix(), ensure_ascii=False)
                      + '\n  checkpoints: checkpoints/\n', encoding='utf-8')
    args = [python, '-s', home / 'main.py', '--listen', '127.0.0.1', '--port', str(port),
            '--offline', '--disable-all-custom-nodes', '--lowvram', '--extra-model-paths-config', config,
            '--user-directory', user, '--input-directory', shared / 'input', '--output-directory', shared / 'output']
    return args, home.parent


def start_comfy():
    args, cwd = comfy_command()
    process = background(args, cwd, 'comfy.log')
    wait_for(COMFY + '/system_stats', 'system', process, 150)


def main():
    DATA.mkdir(parents=True, exist_ok=True)
    if 'studio' not in endpoint(STUDIO + '/api/alive'):
        process = background([sys.executable, '-u', BASE / 'server.py'], BASE, 'studio.log')
        wait_for(STUDIO + '/api/alive', 'studio', process, 25)
    if '--no-browser' not in sys.argv:
        webbrowser.open(STUDIO + '/')
    if 'system' not in endpoint(COMFY + '/system_stats'):
        start_comfy()


if __name__ == '__main__':
    try:
        main()
    except (OSError, RuntimeError) as error:
        message = f'{error}\n{DATA}'
        if '--no-browser' in sys.argv:
            raise
        ctypes.windll.user32.MessageBoxW(None, message, 'DOKADON Studio', 0x10)
