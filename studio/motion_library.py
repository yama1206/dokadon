"""Read animation files from the user's desktop motion folder."""
import ctypes
import os
from pathlib import Path, PurePosixPath
from uuid import UUID

from mixamo import MAX_FBX


LIMITS = {'.fbx': MAX_FBX, '.glb': 250_000}


def desktop():
    if os.name == 'nt':
        guid = (ctypes.c_uint8 * 16).from_buffer_copy(UUID('B4BFCC3A-DB2C-424C-B029-7FE99A87C641').bytes_le)
        path = ctypes.c_void_p()
        result = ctypes.windll.shell32.SHGetKnownFolderPath(ctypes.byref(guid), 0, None, ctypes.byref(path))
        if result == 0:
            try:
                return Path(ctypes.wstring_at(path.value))
            finally:
                ctypes.windll.ole32.CoTaskMemFree(path)
    return Path.home() / 'Desktop'


def folder():
    return desktop() / 'もんだんモーション'


def catalog():
    root = folder()
    rows = []
    for location, subfolders, files in os.walk(root, followlinks=False):
        parent = Path(location)
        subfolders[:] = [name for name in subfolders if not (parent / name).is_symlink()
                         and not (parent / name).is_junction()]
        for name in files:
            path = parent / name
            limit = LIMITS.get(path.suffix.lower())
            if limit is None or path.is_symlink():
                continue
            try:
                size = path.stat().st_size
            except OSError:
                continue
            rows.append({'path': path.relative_to(root).as_posix(), 'size': size, 'limit': limit})
    return {'exists': root.is_dir(), 'files': sorted(rows, key=lambda row: row['path'].casefold())}


def read_file(relative):
    if not isinstance(relative, str) or not relative or '\\' in relative:
        raise ValueError('モーションファイルを選んでください')
    parts = PurePosixPath(relative)
    if parts.is_absolute() or '..' in parts.parts or any(':' in part for part in parts.parts):
        raise ValueError('もんだんモーションのフォルダ内のファイルを選んでください')
    root = folder().resolve()
    target = (root / Path(*parts.parts)).resolve()
    suffix = target.suffix.lower()
    limit = LIMITS.get(suffix)
    if limit is None or not target.is_relative_to(root) or not target.is_file():
        raise ValueError('モーションファイルが見つかりません。一覧を更新してください')
    with target.open('rb') as stream:
        raw = stream.read(limit + 1)
    if not raw:
        raise ValueError('モーションファイルが空です')
    if len(raw) > limit:
        raise ValueError(f'モーションファイルの上限は{limit / 1_000_000:g}MBです')
    return raw, suffix
