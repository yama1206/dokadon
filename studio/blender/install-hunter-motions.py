"""Convert the selected desktop FBX files into the game hunter's motion assets."""
from pathlib import Path
import sys

SITE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(SITE))

from content import validate_weapon_motion
from mixamo import convert
from motion_library import read_file


# 歩きと走り（walk・jog・run・sprint）は tools/gait-from-mocap.py が作る
SOURCES = {
    'run-stop': '共通の動き/Run To Stop.fbx',
    'walk-stop': '共通の動き/Stop Walking.fbx',
    'roll-moving': '共通の動き/Sprinting Forward Roll.fbx',
    'roll-standing': '共通の動き/Stand To Roll.fbx',
    'death': '共通の動き/Falling Forward Death.fbx',
    'greatsword-draw': '大剣/Draw A Great Sword 2.fbx',
    'greatsword-sheathe': '大剣/Sheath A Great Sword 1.fbx',
    'greatsword-walk': '大剣/Great Sword Walk.fbx',
    'greatsword-cover': '大剣/Great Sword Crouching.fbx',
    'greatsword-slash': '大剣/Great Sword Slash.fbx',
    'sword-draw': '片手剣/Draw Sword 2.fbx',
    'sword-sheathe': '片手剣/Sheath Sword 1.fbx',
    'sword-cover': '片手剣/Sword And Shield Block.fbx',
    'sword-idle': '片手剣/Sword And Shield Idle.fbx',
    'shield-hit': '片手剣/Sword And Shield Impact.fbx',
    'sword-slash': '片手剣/Sword And Shield Slash.fbx',
    'dual-combo': '双剣/Dual Weapon Combo.fbx',
    'dual-charge': '双剣/Sword And Shield Power Up.fbx',
    'hammer-charge': '戦槌/Great Sword Casting.fbx',
    'hammer-combo': '戦槌/Two Hand Club Combo.fbx',
    'spear-shield-idle': '盾槍/Sword And Shield Block Idle.fbx',
    'spear-torch-stab': '盾槍/Standing Torch Melee Attack Stab.fbx',
    'bow-shoot': '弓/Shooting Arrow.fbx',
}


def main():
    target = SITE.parent / 'img/3d/hunter/motions'
    target.mkdir(parents=True, exist_ok=True)
    keys = sys.argv[1:] or SOURCES
    for key in keys:
        raw, suffix = read_file(SOURCES[key])
        if suffix != '.fbx':
            raise ValueError(f'{key}: expected FBX input')
        animation = convert(raw)
        length = validate_weapon_motion(animation)
        output = target / f'{key}.glb'
        temporary = output.with_suffix('.tmp')
        temporary.write_bytes(animation)
        temporary.replace(output)
        print(f'{key}: {length:.2f}s', flush=True)


if __name__ == '__main__':
    main()
