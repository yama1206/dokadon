"""Prepare the stage 2 stag beetle in the Studio's editable boss format."""
import argparse
from pathlib import Path

from PIL import Image

import boss_projects as studio
from server import ASSETS, JOBS, identifier, read
from boss_asset_builder import oval, shell_texture, start_project, tube


ENEMY = 'stag_beetle'
NAME = '古森の大顎クワガタ'
VIEW_BOXES = {
    'front': (5, 325, 298, 520),
    'side': (280, 326, 726, 518),
    'back': (732, 325, 995, 520),
    'top': (994, 129, 1268, 595),
}
SHELL = (75, 43, 33)
LEGS = (86, 49, 37)
IVORY = (221, 179, 113)


def create_project(sheet):
    project, part = start_project(sheet, ENEMY, NAME, VIEW_BOXES, 'insect')
    abdomen = shell_texture(sheet, (1051, 385, 1208, 555), (.92, .96))
    thorax = shell_texture(sheet, (1062, 312, 1196, 369), (.92, .93))
    head_shell = shell_texture(sheet, (1076, 253, 1185, 308), (.93, .92))
    white = (255,255,255)
    body = part('胴・上翅', 'body', '', (0,1.26,0), [
        oval((0,-.11,-.70), (1.92,.85,2.79), SHELL),
        oval((0,.14,-.66), (2.04,1.06,2.93), white, abdomen),
        oval((0,.03,.72), (1.82,.94,1.13), white, thorax),
    ], radius=.98)
    head = part('頭・赤い複眼', 'head', body, (0,-.08,1.42), [
        oval((0,0,0), (1.42,.68,.92), white, head_shell),
        *[oval((side*.59,.08,.16), (.28,.20,.31), (188,36,20)) for side in (-1,1)],
        *[tube([(side*.53,.07,.23),(side*.80,.13,.32),(side*.96,.29,.56),
                (side*.99,.37,.70)], [.067,.042,.033,.055], SHELL) for side in (-1,1)],
    ], radius=.68)

    jaws = []
    legs = []
    for side, label in ((-1,'左'),(1,'右')):
        def mirrored(points):
            return [(side*x,y,z) for x,y,z in points]

        curve = mirrored([(0,0,0),(.23,-.04,.24),(.36,-.04,.53),
                          (.34,-.01,.83),(.22,.03,1.08),(.04,.08,1.27)])
        teeth = [tube(mirrored([(x,-.025,z),(x-.13,0,z+.02),(x-.22,.02,z+.12)]),
                      [.102,.069,.013], IVORY, .73) for x,z in ((.34,.51),(.32,.80))]
        jaws.append((side, part(label+'大顎', 'joint', head, (side*.43,-.14,.28),
                                [tube(curve,[.16,.17,.152,.125,.087,.013],IVORY,.74), *teeth],
                                axis=(0,side,0))))

        for i, (z, reach) in enumerate(((.72,.42),(.04,-.10),(-.68,-.61))):
            knee = (side*.65,.13,reach*.62)
            femur = part(label+f'脚{i+1}・腿', 'leg', body, (side*.73,-.28,z),
                         [tube([(0,0,0),(side*.29,.12,reach*.28),knee],
                               [.16,.15,.11], LEGS)], axis=(0,1,0))
            ankle = (side*.31,-.88,reach*.65)
            foot = part(label+f'脚{i+1}・脛と爪', 'foot', femur, knee, [
                tube([(0,0,0),(side*.15,-.42,reach*.35),ankle], [.12,.105,.066], LEGS),
                *[tube([ankle,(ankle[0]+side*.13,-.97,ankle[2]+delta),
                        (ankle[0]+side*.23,-1.08,ankle[2]+delta*1.75)],
                       [.06,.049,.014], SHELL) for delta in (-.12,.10)],
            ], axis=(0,0,side))
            legs.append((i,side,femur,foot))

    clips = project['clips']
    for motion, duration in dict(idle=2, breath=3, walk=1.15, run=.68, turn=.95,
                                 roar=1.6, attack=1.12, flinch=.55, fall=.86, defeat=2.2).items():
        tracks = {}

        def track(key, *angles):
            tracks[key] = [[duration*i/(len(angles)-1), angle] for i, angle in enumerate(angles)]

        def event(kind, when, length, radius, damage, z, y=-.18):
            return dict(part=head, time=when, length=length, kind=kind,
                        radius=radius, damage=damage, offset=[0,y,z])

        events = []
        if motion in ('walk','run','turn'):
            stride = 25 if motion == 'run' else 15
            for i, side, femur, foot in legs:
                phase = stride * (-1 if (i+(side==1))%2 else 1)
                track(femur, 0, phase, 0, -phase, 0)
                track(foot, 0, max(0,phase)*.7, 0, max(0,-phase)*.7, 0)
            if motion == 'run':
                for _, jaw in jaws:
                    track(jaw, 0, 11, -11, 0, 0)
                events.append(event('hit',.08,.50,1.05,32,1.24))
        if motion in ('idle','breath','roar','attack'):
            jaw_angles = {'idle': (0,4,0,-2,0), 'breath': (0,7,0,-3,0),
                          'roar': (0,26,29,11,0), 'attack': (0,28,22,-19,0)}
            for _, jaw in jaws:
                track(jaw, *jaw_angles[motion])
        if motion == 'attack':
            track(head, 0,-13,-18,9,0)
            events.extend([event('hit',.71,.21,1.12,34,1.26),
                           event('dust',.76,.10,.53,0,1.26,-.7)])
        if motion == 'flinch':
            track(head, 0,-22,9,0,0)
        if motion in ('fall','defeat'):
            track(body, 0,16,49,77,82 if motion=='defeat' else 0)
            for _, _, femur, foot in legs:
                track(femur, 0,11,24,31,28 if motion=='defeat' else 0)
                track(foot, 0,16,22,36,29 if motion=='defeat' else 0)
        clips[motion] = dict(duration=duration, tracks=tracks, events=events)
    return studio.save(project, ASSETS, JOBS, read, identifier)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('sheet', type=Path)
    args = parser.parse_args()
    with Image.open(args.sheet) as image:
        project = create_project(image)
    studio.publish(project, JOBS, trial=True)
    print(project['id'])
