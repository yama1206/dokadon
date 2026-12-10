"""Start the local Studio and the installed ComfyUI backend on demand."""
import ctypes
import json
import os
from pathlib import Path
import subprocess
import sys
from threading import Lock, Timer
import time
import traceback
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen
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


def background(args, cwd, log_name, env=None):
    with (DATA / log_name).open('ab') as log:
        return subprocess.Popen([str(arg) for arg in args], cwd=cwd, stdout=log, stderr=subprocess.STDOUT,
                                stdin=subprocess.DEVNULL, env=env, creationflags=subprocess.CREATE_NO_WINDOW)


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
    env = {key: value for key, value in os.environ.items() if key != 'DOKADON_STUDIO_PASSWORD'}
    process = background(args, cwd, 'comfy.log', env)
    wait_for(COMFY + '/system_stats', 'system', process, 150)


def close_studio():
    request = Request(STUDIO + '/api/shutdown', data=b'{}',
                      headers={'Content-Type': 'application/json', 'Origin': STUDIO})
    try:
        with urlopen(request, timeout=4) as response:
            if not json.load(response).get('ok'):
                raise RuntimeError('Studioの終了を確認できませんでした。')
    except HTTPError as error:
        if error.code == 404:
            raise RuntimeError('旧版のStudioが動いています。一度終了してから開き直してください。') from error
        try:
            message = json.load(error).get('error')
        except (OSError, ValueError):
            message = None
        raise RuntimeError(message or 'Studioを終了できませんでした。') from error
    except URLError as error:
        if not isinstance(error.reason, ConnectionRefusedError):
            raise RuntimeError('Studioと通信できません。接続を確認してから閉じてください。') from error


def open_studio_window():
    try:
        import webview
    except ImportError as error:
        raise RuntimeError('Studioのウィンドウを開くには studio/requirements.txt の依存ライブラリが必要です。') from error
    webview.settings['ALLOW_DOWNLOADS'] = True
    window = webview.create_window('DOKADON Studio', STUDIO + '/', width=1220, height=850,
                                   min_size=(460, 420))
    window_state = Lock()
    loaded = closed = browser_opened = False

    def open_browser_if_needed():
        nonlocal browser_opened
        with window_state:
            if loaded or closed or browser_opened:
                return
            browser_opened = webbrowser.open(STUDIO + '/')
        if not browser_opened:
            log_launcher_error('Studioの既定ブラウザーを開けませんでした')

    def on_loaded():
        nonlocal loaded
        with window_state:
            loaded = True
        fallback.cancel()

    def show_warning(message):
        handle = ctypes.c_void_p(window.native.Handle.ToInt64())
        ctypes.windll.user32.MessageBoxW(handle, message, 'DOKADON Studio', 0x30)

    def on_closing():
        nonlocal closed
        with window_state:
            if browser_opened:
                return True
        try:
            close_studio()
        except (RuntimeError, OSError, ValueError) as error:
            show_warning(str(error))
            return False
        with window_state:
            closed = True
        fallback.cancel()
        return True

    def start_backend():
        try:
            if 'system' not in endpoint(COMFY + '/system_stats'):
                start_comfy()
        except (OSError, RuntimeError) as error:
            show_warning(str(error))

    window.events.closing += on_closing
    window.events.loaded += on_loaded
    fallback = Timer(18, open_browser_if_needed)
    fallback.daemon = True
    fallback.start()
    try:
        webview.start(start_backend, gui='edgechromium', private_mode=False, storage_path=str(DATA / 'desktop-webview'))
    finally:
        fallback.cancel()
    open_browser_if_needed()


def log_launcher_error(message):
    try:
        with (DATA / 'launcher.log').open('a', encoding='utf-8') as log:
            log.write(time.strftime('%Y-%m-%d %H:%M:%S ') + message + '\n')
    except OSError:
        pass


def studio_environment():
    env = os.environ.copy()
    if not env.get('DOKADON_STUDIO_TAILSCALE_HOST') and (DATA / 'tailscale-password.dpapi').is_file():
        from remote_launch import password, tailscale_host
        try:
            host, secret = tailscale_host(), password()
        except (OSError, ValueError, KeyError, subprocess.SubprocessError):
            return env
        if len(secret) >= 16:
            env.update(DOKADON_STUDIO_TAILSCALE_HOST=host, DOKADON_STUDIO_PASSWORD=secret)
    return env


def main():
    DATA.mkdir(parents=True, exist_ok=True)
    if 'studio' not in endpoint(STUDIO + '/api/alive'):
        process = background([sys.executable, '-u', BASE / 'server.py'], BASE, 'studio.log', studio_environment())
        wait_for(STUDIO + '/api/alive', 'studio', process, 25)
    if '--no-browser' in sys.argv:
        if 'system' not in endpoint(COMFY + '/system_stats'):
            start_comfy()
        return
    try:
        open_studio_window()
    except Exception:
        log_launcher_error(traceback.format_exc())
        if not webbrowser.open(STUDIO + '/'):
            raise RuntimeError(f'Studioをブラウザーで開いてください。\n{STUDIO}/') from None


if __name__ == '__main__':
    try:
        main()
    except Exception as error:
        log_launcher_error(traceback.format_exc())
        message = f'{error}\n{DATA}'
        if '--no-browser' in sys.argv:
            raise
        ctypes.windll.user32.MessageBoxW(None, message, 'DOKADON Studio', 0x10)
