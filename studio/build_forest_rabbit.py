"""Build the stage 2 forest rabbit for the Studio boss editor."""
import argparse
from pathlib import Path

from PIL import Image

import boss_projects as studio
from boss_asset_builder import oval, shell_texture, start_project, tube
from server import ASSETS, JOBS, identifier, read


ENEMY = 'forest_rabbit'
NAME = '古森の跳ね兎'
VIEW_BOXES = {
    'front': (17, 110, 252, 552),
    'side': (268, 101, 709, 554),
    'back': (725, 111, 992, 553),
    'top': (1003, 66, 1263, 615),
}
WHITE = (255, 255, 255)
CREAM = (223, 207, 188)
PALE = (241, 228, 209)
GRAY = (140, 126, 126)
PINK = (178, 112, 102)


def create_project(sheet):
    project, part = start_project(sheet, ENEMY, NAME, VIEW_BOXES, 'hopper')
    coat = shell_texture(sheet, (1051, 314, 1210, 550), (.94, .98))
    body = part('胴・胸毛', 'body', '', (0, 1.40, 0), [
        oval((0, .07, -.24), (1.76, 1.66, 2.73), WHITE, coat),
        oval((0, .04, .78), (1.38, 1.50, 1.17), CREAM),
        *[tube([(x,.45,1.03), (x*1.08,.07,1.28), (x*.73,-.48,1.17)],
               [width,width*.8,.014], color, .68)
          for x,width,color in ((-.40,.30,CREAM),(0,.33,PALE),(.40,.30,CREAM))],
    ], radius=1.02)
    face = [
        oval((0,.06,.18), (1.36,1.13,1.30), CREAM),
        oval((0,-.17,.57), (.92,.61,.88), PALE),
        oval((0,-.14,1.00), (.24,.14,.13), (112,73,68)),
    ]
    for side in (-1,1):
        face.extend([
            oval((side*.53,.13,.65), (.33,.23,.30), (79,45,37)),
            oval((side*.61,.14,.72), (.20,.16,.18), (171,68,39)),
            oval((side*.65,.16,.79), (.11,.13,.075), (40,26,25)),
            oval((side*.67,.20,.82), (.042,.045,.023), PALE),
            tube([(side*.38,.32,.59),(side*.68,.28,.24),(side*.82,.12,-.27)],
                 [.26,.23,.015], PALE, .77),
            tube([(side*.42,-.03,.51),(side*.64,-.19,.26),(side*.74,-.38,-.11)],
                 [.22,.19,.015], CREAM, .78),
        ])
    head = part('頭・頬毛', 'head', body, (0,.54,1.02), face, radius=.72)
    tail = part('尾', 'tail', body, (0,.18,-1.47), [
        oval((0,.13,-.16), (.75,.79,.69), PALE),
        oval((0,.30,-.28), (.57,.61,.53), CREAM),
    ])
    ears, front, rear = [], [], []
    for side, label in ((-1,'左'),(1,'右')):
        ears.append(part(label+'耳', 'joint', head, (side*.36,.44,.05), [
            tube([(0,0,0),(side*.10,.47,-.16),(side*.17,1.10,-.36),
                  (side*.15,1.62,-.58),(side*.08,1.95,-.72)],
                 [.15,.26,.31,.21,.018], CREAM, .38),
            tube([(side*.02,.18,.10),(side*.10,.53,-.05),(side*.17,1.10,-.22),
                  (side*.15,1.57,-.47),(side*.09,1.79,-.60)],
                 [.066,.17,.215,.135,.01], PINK, .19),
        ]))
        upper = part(label+'前脚・肩', 'leg', body, (side*.56,.11,.85), [
            oval((side*.07,-.30,.04), (.69,1.05,.78), CREAM),
        ])
        forepaw = part(label+'前脚・足先', 'foot', upper, (side*.06,-.64,.11), [
            tube([(0,.07,-.08),(side*.03,-.36,-.11),(side*.02,-.64,.20)],
                 [.23,.20,.16], CREAM),
            oval((side*.02,-.70,.28), (.52,.31,.76), PALE),
        ])
        thigh = part(label+'後脚・腿', 'leg', body, (side*.62,.10,-.71), [
            oval((side*.17,-.14,.02), (.99,1.39,1.31), GRAY),
        ])
        hindpaw = part(label+'後脚・足先', 'foot', thigh, (side*.23,-.55,-.17), [
            tube([(0,.03,.06),(side*.06,-.28,-.20),(side*.045,-.73,.22)],
                 [.26,.23,.18], GRAY),
            oval((side*.043,-.78,.43), (.68,.36,1.11), CREAM),
        ])
        front.append((upper, forepaw))
        rear.append((thigh, hindpaw))

    for motion, duration in dict(idle=2, breath=3, walk=1.12, run=.75, turn=.9,
                                 roar=1.6, attack=1.30, flinch=.55, fall=.86, defeat=2.2).items():
        tracks = {}

        def track(key, *angles):
            tracks[key] = [[duration*i/(len(angles)-1), angle] for i, angle in enumerate(angles)]

        clip = dict(duration=duration, tracks=tracks, events=[])
        if motion in ('idle','breath','roar'):
            track(head, 0,-6,-10,-4,0)
            track(ears[0], 0,10,-8,5,0)
            track(ears[1], 0,-4,13,-8,0)
        if motion in ('walk','run','turn','attack'):
            running = motion in ('attack','run')
            stride = 34 if running else 15
            landing = .86 if motion == 'attack' else .55
            if running:
                clip['lift'] = [[0,0], [.15,0], [.31,.92], [landing,0], [duration,0]]
            track(body, 0,-stride*.38,-stride*.17,stride*.31,0)
            track(head, 0,-stride*.35,0,stride*.29,0)
            track(tail, 0,14,21,-11,0)
            for ear in ears:
                track(ear, 0,12,25,10,0)
            for upper, paw in front:
                track(upper, 0,-stride*.8,-stride,stride*.22,0)
                track(paw, 0,stride*.40,stride*.52,-stride*.34,0)
            for thigh, paw in rear:
                track(thigh, 0,stride*.85,-stride,-stride*.3,0)
                track(paw, 0,-stride*.55,stride*.57,stride*.55,0)
            if running:
                clip['events'].extend([
                    dict(part=head,time=landing-.025,length=.18,kind='hit',
                         radius=1.18,damage=32,offset=[0,-.46,.56]),
                    dict(part=body,time=landing,length=.08,kind='dust',
                         radius=.78,damage=0,offset=[0,-1.28,1.03]),
                ])
        if motion == 'flinch':
            track(head, 0,-26,11,0,0)
        if motion in ('fall','defeat'):
            track(body, 0,17,56,76,84 if motion=='defeat' else 0)
            for ear in ears:
                track(ear, 0,22,38,32,32 if motion=='defeat' else 0)
        project['clips'][motion] = clip
    return studio.save(project, ASSETS, JOBS, read, identifier)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('sheet', type=Path)
    args = parser.parse_args()
    with Image.open(args.sheet) as image:
        project = create_project(image)
    studio.publish(project, JOBS, trial=True)
    print(project['id'])
