"""Local allowlist editor and authenticated Tailscale desktop launcher."""
import argparse
import base64
import ctypes
from ctypes import wintypes
from html import escape
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import hmac
import json
import os
from pathlib import Path
import re
import subprocess
import sys
from threading import Lock
from urllib.parse import parse_qs, urlsplit
from uuid import uuid4

import launcher

PORT = 8720
ROUTE = '/desktop-launch/'
CONFIG = launcher.DATA / 'desktop-launch-apps.json'
TAILSCALE = Path(os.environ.get('ProgramFiles', 'C:/Program Files')) / 'Tailscale/tailscale.exe'
BUILTINS = {
    'studio': ('DOKADON Studio', None),
    'chatgpt': ('ChatGPT（デスクトップ）', r'shell:AppsFolder\OpenAI.Codex_2p2nqsd0c76g0!App'),
    'chatgpt-web': ('ChatGPT（Webアプリ）', r'shell:AppsFolder\chatgpt.com-A170E4B6_ch69rtgtz055j!App'),
}


def configured():
    try:
        return json.loads(CONFIG.read_bytes())
    except FileNotFoundError:
        return {}


def save_config(rows):
    CONFIG.parent.mkdir(parents=True, exist_ok=True)
    temp = CONFIG.with_suffix('.tmp')
    temp.write_text(json.dumps(rows, ensure_ascii=False, indent=2), encoding='utf-8')
    temp.replace(CONFIG)


def password():
    # Reuse the Studio credential protected by Windows for this user.
    class Blob(ctypes.Structure):
        _fields_ = [('size', wintypes.DWORD), ('data', ctypes.POINTER(ctypes.c_ubyte))]

    data = bytes.fromhex((launcher.DATA / 'tailscale-password.dpapi').read_text(encoding='utf-8-sig').strip())
    buffer = (ctypes.c_ubyte * len(data)).from_buffer_copy(data)
    source, result = Blob(len(data), buffer), Blob()
    if not ctypes.windll.crypt32.CryptUnprotectData(ctypes.byref(source), None, None, None, None,
                                                  0x01, ctypes.byref(result)):
        raise ctypes.WinError()
    try:
        return ctypes.string_at(result.data, result.size).decode('utf-16le')
    finally:
        ctypes.memset(result.data, 0, result.size)
        ctypes.windll.kernel32.LocalFree(ctypes.cast(result.data, ctypes.c_void_p))


def tailscale_host():
    result = subprocess.run([str(TAILSCALE), 'status', '--json'], check=True, capture_output=True,
                            creationflags=subprocess.CREATE_NO_WINDOW, timeout=8)
    host = json.loads(result.stdout)['Self']['DNSName'].rstrip('.').lower()
    if not re.fullmatch(r'[a-z0-9-]+\.[a-z0-9-]+\.ts\.net', host):
        raise ValueError('TailscaleのHTTPS接続先を確認できません')
    return host


class AppLauncher:
    def __init__(self, host, secret):
        if len(secret) < 16:
            raise ValueError('Studioの認証設定を確認してください')
        self.host = host
        self.origin = 'https://' + host
        self.authorization = 'Basic ' + base64.b64encode(('studio:' + secret).encode()).decode()
        self.secret = secret
        self.lock = Lock()
        self.studio_process = None

    def open_app(self, key):
        if key == 'studio':
            with self.lock:
                if launcher.endpoint(launcher.STUDIO + '/api/alive').get('studio'):
                    return
                if self.studio_process and self.studio_process.poll() is None:
                    return
                env = {**os.environ, 'DOKADON_STUDIO_TAILSCALE_HOST': self.host,
                       'DOKADON_STUDIO_PASSWORD': self.secret}
                with (launcher.DATA / 'remote-start.log').open('ab') as log:
                    self.studio_process = subprocess.Popen(
                        [sys.executable, str(launcher.BASE / 'launcher.py'), '--no-browser'],
                        cwd=launcher.BASE, env=env, stdin=subprocess.DEVNULL, stdout=log,
                        stderr=subprocess.STDOUT, creationflags=subprocess.CREATE_NO_WINDOW)
            return
        if key in BUILTINS:
            os.startfile(BUILTINS[key][1])
            return
        entry = configured().get(key)
        path = Path(entry['path']) if entry else None
        if path is None or not path.is_absolute() or path.suffix.lower() not in ('.exe', '.lnk') or not path.is_file():
            raise ValueError('PCで登録したアプリの起動先を確認してください')
        os.startfile(str(path))


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *_args):
        pass

    def respond(self, status, body='', extra=None):
        data = body.encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'text/html; charset=utf-8')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Frame-Options', 'DENY')
        self.send_header('Referrer-Policy', 'no-referrer')
        self.send_header('Content-Length', str(len(data)))
        for key, value in (extra or {}).items():
            self.send_header(key, value)
        self.end_headers()
        self.wfile.write(data)

    def authorized(self):
        app = self.server.apps
        host = self.headers.get('Host')
        local_hosts = {f'127.0.0.1:{PORT}', f'localhost:{PORT}'}
        trusted_proxy = (self.client_address[0] == '127.0.0.1'
                         and self.headers.get('X-Forwarded-Proto') == 'https'
                         and (host == app.host or host in local_hosts and
                              self.headers.get('X-Forwarded-Host') == app.host))
        if not trusted_proxy:
            self.respond(403)
            return False
        actual = self.headers.get('Authorization', '')
        if not hmac.compare_digest(actual.encode(), app.authorization.encode()):
            self.respond(401, extra={'WWW-Authenticate': 'Basic realm="DOKADON Studio", charset="UTF-8"'})
            return False
        return True

    def page(self, message='', waiting=False, status=200):
        rows = {**{key: entry[0] for key, entry in BUILTINS.items()},
                **{key: row['name'] for key, row in configured().items() if key not in BUILTINS}}
        buttons = ''.join(f'<button name="app" value="{escape(key)}">{escape(name)}</button>'
                          for key, name in rows.items())
        refresh = '<meta http-equiv="refresh" content="2">' if waiting else ''
        self.respond(status, f'''<!doctype html><html lang="ja"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">{refresh}
<title>PCのアプリを起動</title><style>
html{{color-scheme:dark}}body{{font:1rem system-ui;margin:2rem auto;padding:0 1rem;max-width:30rem}}
button,a{{display:block;font:inherit;padding:.8rem;margin:.6rem 0}}button{{width:100%;min-height:44px}}
</style><main><h1>PCのアプリを起動</h1><p role="status">{escape(message)}</p>
<form method="post" action="{ROUTE}open">{buttons}</form><a href="/">Studioを開く</a></main></html>''')

    def do_GET(self):
        if not self.authorized():
            return
        location = urlsplit(self.path)
        if location.path not in ('/', ROUTE.rstrip('/'), ROUTE):
            return self.respond(404)
        if location.query == 'starting=studio':
            if launcher.endpoint(launcher.STUDIO + '/api/alive').get('studio'):
                return self.respond(303, extra={'Location': '/'})
            process = self.server.apps.studio_process
            if process and process.poll() is None:
                return self.page('PCでStudioを起動しています。', waiting=True)
            return self.page('Studioの起動を確認できませんでした。PCの起動ログを確認してください。')
        self.page()

    def do_POST(self):
        if not self.authorized():
            return
        if self.path not in ('/open', ROUTE + 'open'):
            return self.respond(404)
        if self.headers.get('Origin') != self.server.apps.origin:
            return self.respond(403)
        try:
            length = int(self.headers.get('Content-Length', '0'))
            if not 0 < length <= 96 or self.headers.get_content_type() != 'application/x-www-form-urlencoded':
                raise ValueError('登録済みのアプリを選んでください')
            fields = parse_qs(self.rfile.read(length).decode(), max_num_fields=1, strict_parsing=True)
            key, = fields.get('app', [])
            if key not in BUILTINS and not re.fullmatch(r'[a-f0-9]{32}', key):
                raise ValueError('登録済みのアプリを選んでください')
            self.server.apps.open_app(key)
            if key == 'studio':
                return self.respond(303, extra={'Location': ROUTE + '?starting=studio'})
            self.page('PCでアプリを開く操作を送信しました。')
        except (OSError, ValueError):
            self.page('PCで登録したアプリの起動先を確認してください。', status=400)


def edit_apps():
    import tkinter as tk
    from tkinter import filedialog, messagebox, simpledialog

    root = tk.Tk()
    root.title('スマホから起動するアプリを登録')
    root.geometry('520x340')
    rows = configured()
    items = tk.Listbox(root)
    items.pack(fill='both', expand=True, padx=12, pady=12)

    def redraw():
        items.delete(0, 'end')
        for row in rows.values():
            items.insert('end', row['name'])

    def add():
        chosen = filedialog.askopenfilename(parent=root, filetypes=[('アプリとショートカット', '*.exe *.lnk')])
        if not chosen:
            return
        path = Path(chosen)
        if path.suffix.lower() not in ('.exe', '.lnk') or not path.is_file():
            return messagebox.showerror('アプリの登録', '実行ファイルかショートカットを選んでください。', parent=root)
        name = simpledialog.askstring('表示名', 'スマホで表示する名前', initialvalue=path.stem, parent=root)
        if name and name.strip():
            rows[uuid4().hex] = {'name': name.strip()[:80], 'path': str(path.resolve())}
            save_config(rows)
            redraw()

    def remove():
        if items.curselection():
            rows.pop(list(rows)[items.curselection()[0]])
            save_config(rows)
            redraw()

    bar = tk.Frame(root)
    bar.pack(pady=(0, 12))
    tk.Button(bar, text='アプリを追加', command=add).pack(side='left', padx=6)
    tk.Button(bar, text='一覧から外す', command=remove).pack(side='left', padx=6)
    redraw()
    root.mainloop()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--edit', action='store_true')
    args = parser.parse_args()
    if args.edit:
        return edit_apps()
    with ThreadingHTTPServer(('127.0.0.1', PORT), Handler) as server:
        server.apps = AppLauncher(tailscale_host(), password())
        server.serve_forever()


if __name__ == '__main__':
    main()
