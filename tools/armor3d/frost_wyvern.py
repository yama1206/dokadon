"""Build Frost Wyvern's fitted ice plates as colored, closed 3D meshes."""
from hashlib import sha256
from pathlib import Path

import numpy as np
import trimesh

from generate import CACHE

OUTPUT = Path(__file__).resolve().parents[2] / 'img/3d/hunter'
IRON = (0.055, 0.086, 0.153)
STEEL = (0.25, 0.35, 0.49)
ICE = (0.050, 0.32, 0.61)
PALE = (0.46, 0.61, 0.77)
EYE = (0.012, 0.96, 1.0)


class Armor:
    def __init__(self):
        self.vertices = []
        self.colors = []

    def triangle(self, a, b, c, color):
        self.vertices.extend((a, b, c))
        rgb = np.clip(np.rint(np.array(color) * 255), 0, 255).astype(np.uint8)
        self.colors.extend([(*rgb, 255)] * 3)

    def plate(self, outline, ridge, direction, color=ICE, thickness=0.033):
        """Build a raised faceted face and a beveled rim around a recessed back."""
        points = np.asarray(outline, dtype=float)
        direction = np.asarray(direction, dtype=float)
        normal = np.cross(points, np.roll(points, -1, axis=0)).sum(axis=0)
        if np.dot(normal, direction) < 0:
            points = points[::-1]
        center = points.mean(axis=0)
        rim = points + (center - points) * 0.095 + direction * thickness * 0.36
        back = points - direction * thickness
        tint = np.asarray(color)
        for i, point in enumerate(points):
            j = (i + 1) % len(points)
            gradient = (0.83, 1.07, 0.93, 1.12)[i % 4]
            self.triangle(rim[i], rim[j], ridge, tint * gradient)
            self.triangle(point, points[j], rim[j], tint * 0.50 + np.asarray(PALE) * 0.48)
            self.triangle(point, rim[j], rim[i], tint * 0.50 + np.asarray(PALE) * 0.48)
            self.triangle(points[j], point, back[i], tint * 0.37)
            self.triangle(points[j], back[i], back[j], tint * 0.37)
            self.triangle(back[j], back[i], center - direction * thickness, tint * 0.42)

    def band(self, rings, color=IRON, sides=16):
        """Loft rings given as height, width radius, depth radius, depth center."""
        angles = np.arange(sides) * (2 * np.pi / sides)
        rows = [np.column_stack((width * np.cos(angles), np.full(sides, y),
                                center + depth * np.sin(angles)))
                for y, width, depth, center in rings]
        tint = np.asarray(color)
        for low, high in zip(rows, rows[1:]):
            for i in range(sides):
                j = (i + 1) % sides
                tone = tint * (0.84 if i % 2 else 1)
                self.triangle(low[i], high[i], high[j], tone)
                self.triangle(low[i], high[j], low[j], tone)
        for row, reverse in ((rows[0], False), (rows[-1], True)):
            center = row.mean(axis=0)
            step = -1 if reverse else 1
            for i in range(sides):
                self.triangle(row[i], row[(i + step) % sides], center, tint * 0.55)

    def radial_plate(self, angle, y, width, length, root_radius, tip_radius, color=ICE, sweep=0):
        """Place a tapered scale tangent to the rounded suit."""
        radial = np.array((np.sin(angle), 0, np.cos(angle)))
        tangent = np.array((np.cos(angle), 0, -np.sin(angle)))

        def point(x, height, radius):
            return tangent * x + radial * radius + (0, height, 0)

        outline = [point(-width, y, root_radius), point(width, y, root_radius),
                   point(width * 0.83, y - length * 0.51, tip_radius),
                   point(width * sweep, y - length, tip_radius + 0.022),
                   point(-width * 0.82, y - length * 0.51, tip_radius)]
        ridge = point(width * sweep * 0.35, y - length * 0.39,
                      max(root_radius, tip_radius) + 0.055)
        self.plate(outline, ridge, radial, color)

    def mask(self, profile, ridge, color, z_sign=1):
        self.plate([(x, y, z * z_sign) for x, y, z in profile],
                   (ridge[0], ridge[1], ridge[2] * z_sign), (0, 0, z_sign), color)

    def mesh(self):
        vertices = np.asarray(self.vertices)
        triangles = vertices.reshape(-1, 3, 3)
        area = np.linalg.norm(np.cross(triangles[:, 1]-triangles[:, 0],
                                       triangles[:, 2]-triangles[:, 0]), axis=1)
        mask = np.repeat(area > 1e-8, 3)
        vertices = vertices[mask]
        return trimesh.Trimesh(vertices, np.arange(len(vertices)).reshape(-1, 3),
                               vertex_colors=np.asarray(self.colors)[mask], process=False)


def helmet():
    armor = Armor()
    armor.band([(-.39,.23,.25,0),(-.27,.35,.36,.01),(-.07,.40,.38,0),
                (.15,.39,.40,-.035),(.29,.335,.36,-.040),
                (.40,.25,.275,-.05),(.45,.112,.15,-.055)], sides=24)
    armor.mask([(-.24,-.045,.31),(0,.04,.346),(.24,-.045,.31),(.18,-.27,.31),
                (0,-.48,.38),(-.18,-.27,.31)], (0,-.17,.435), IRON)
    for side in (-1, 1):
        def face(profile, ridge, color):
            armor.mask([(x*side,y,z) for x,y,z in profile],
                       (ridge[0]*side,ridge[1],ridge[2]),color)
        face([(.034,-.043,.469),(.113,-.012,.486),(.242,.059,.425),
              (.193,-.018,.457),(.075,-.081,.470)], (.118,-.030,.504), EYE)
        face([(0,.05,.41),(.16,.12,.385),(.31,.25,.26),(.28,.095,.35),
              (.10,-.015,.44),(0,-.165,.442)], (.125,.087,.47), STEEL)
        face([(.12,-.067,.417),(.28,.095,.29),(.34,-.015,.17),(.24,-.151,.33),
              (.193,-.365,.36),(.10,-.19,.415)], (.212,-.084,.437), PALE)
        # Each crown and cheek crystal sweeps backward in profile.
        for x,y,z, tip_x,tip_y,tip_z, color in (
            (.24,.25,.16,.40,.47,-.24,ICE),
            (.31,.10,.12,.49,.25,-.30,PALE),
            (.32,-.05,.09,.47,.10,-.39,ICE),
            (.29,-.18,.045,.43,-.08,-.46,STEEL),
        ):
            armor.plate([(side*(x-.095),y+.01,z+.085),(side*(x+.035),y-.10,z+.04),
                         (side*tip_x,tip_y,tip_z),(side*(x-.11),y+.11,z-.12)],
                        (side*(x+.035),y+.045,z-.045),(side*.82,.4,.24),color)
    armor.mask([(-.055,-.23,.424),(0,-.154,.45),(.055,-.23,.424),(0,-.445,.42)],
               (0,-.277,.472), STEEL)
    armor.mask([(-.10,.245,.295),(0,.51,.155),(.10,.245,.295),(0,.087,.395)],
               (0,.268,.426), ICE)
    for height,depth in ((.32,.26),(.17,.35),(.02,.39),(-.15,.37)):
        armor.mask([(-.27,height,depth*.72), (0,height+.05,depth+.04),(.27,height,depth*.72),
                    (.22,height-.12,depth*.83),(0,height-.23,depth+.047),
                    (-.22,height-.12,depth*.83)],(0,height-.08,depth+.086),STEEL,-1)
    return armor


def cuirass():
    armor = Armor()
    armor.band([(-.47,.29,.28,0),(-.25,.315,.29,0),(.03,.36,.32,0),
                (.27,.42,.36,0),(.40,.37,.325,0),(.47,.24,.23,0)], sides=24)
    for direction in (-1,1):
        for y,width,depth in ((-.27,.29,.305),(-.10,.32,.33),(.075,.38,.367),(.25,.43,.405)):
            for side in (-1,1):
                armor.mask([(0,y+.039,depth), (side*width*.61,y+.113,depth*.94),
                            (side*width,y+.10,depth*.72), (side*width*.92,y-.015,depth*.82),
                            (side*width*.37,y-.118,depth*1.03), (0,y-.143,depth*1.05)],
                           (side*width*.40,y-.019,depth+.064),
                           PALE if y>.20 else STEEL,direction)
        armor.mask([(-.068,.224,.437),(0,.373,.386),(.068,.224,.437),(0,.106,.465)],
                   (0,.232,.518), ICE,direction)
    for side in (-1,1):
        # Three articulated-looking lames wrap over the shoulder instead of sticking out sideways.
        for y,x,edge in ((.39,.43,.15),(.28,.47,.17),(.18,.48,.18)):
            armor.plate([(side*.285,y+.02,edge),(side*.28,y+.035,-edge),
                         (side*x,y-.035,-edge*.95),(side*(x+.036),y-.115,-.035),
                         (side*x,y-.09,edge)],(side*(x-.013),y+.034,.02),
                        (side*.74,.61,.1), ICE if y>.32 else STEEL, .026)
    return armor


def upper_arm():
    armor = Armor()
    armor.band([(-.45,.32,.29,0),(-.15,.35,.33,0),(.15,.34,.36,0),
                (.34,.29,.32,0),(.45,.19,.20,0)])
    for y, root in ((-.07,.325),(.13,.352),(.32,.353),(.43,.28)):
        for index in range(6):
            angle=index*np.pi/3
            armor.radial_plate(angle,y,.175,.29,root,.385 if y>.1 else .356,
                               ICE if index%2==0 else STEEL)
    return armor


def gauntlet():
    armor = Armor()
    armor.band([(-.45,.19,.22,0),(-.28,.30,.34,0),(-.15,.34,.31,0),
                (.08,.26,.26,0),(.27,.34,.31,0),(.40,.37,.34,0)])
    for y,width,length,root,tip in ((.42,.20,.36,.33,.35),(.19,.17,.27,.29,.30),
                                   (-.041,.192,.19,.30,.34)):
        for i in range(6):
            armor.radial_plate(i*np.pi/3,y,width,length,root,tip,
                               ICE if (i+y*10)%2<1 else STEEL)
    for offset in (-.22,-.073,.073,.22):
        for sign in (-1,1):
            armor.mask([(offset-.059,-.22,.29),(offset+.059,-.22,.29),
                        (offset+.057,-.35,.315),(offset,-.49,.325),
                        (offset-.057,-.35,.315)],(offset,-.32,.397),PALE,sign)
    return armor


def fauld():
    armor = Armor()
    armor.band([(-.32,.33,.275,0),(-.12,.345,.275,0),
                (.15,.325,.285,0),(.33,.31,.268,0)], sides=20)
    armor.band([(.257,.328,.29,0),(.336,.329,.291,0),(.38,.31,.274,0)], STEEL, 20)
    for index in range(8):
        angle = (index + .5) * np.pi/4
        for y,length,root,tip in ((-.01,.40,.337,.43),(.14,.32,.324,.396),(.29,.275,.309,.365)):
            armor.radial_plate(angle,y,.153,length,root,tip,ICE if index%3==0 else STEEL,
                               sweep=-.24 if index%2 else .24)
    armor.mask([(-.112,.32,.304),(.112,.32,.304),(.103,.06,.39),
                (.075,-.28,.419),(0,-.50,.458),(-.075,-.28,.419),(-.103,.06,.39)],
               (0,-.035,.483),STEEL)
    armor.mask([(-.062,.30,.362),(0,.37,.354),(.062,.30,.362),(0,.205,.4)],(0,.298,.432),ICE)
    return armor


def greave():
    armor = Armor()
    armor.band([(-.47,.30,.35,.135),(-.407,.325,.38,.115),(-.32,.325,.37,.10),
                (-.14,.25,.225,-.035),(.09,.267,.219,-.056),(.35,.309,.278,-.045),
                (.45,.232,.22,-.036)], sides=24)
    armor.band([(-.482,.313,.358,.129),(-.423,.331,.386,.118)], STEEL, 24)
    for angle in (0, .83, -.83, 2.25, -2.25, np.pi):
        armor.radial_plate(angle,.18,.136,.34,.227,.243,STEEL,.12)
        armor.radial_plate(angle,.42,.16,.336,.282,.301,ICE if abs(angle)<1 else STEEL)
        armor.radial_plate(angle,-.097,.147,.237,.232,.282,STEEL)
    armor.mask([(-.26,-.284,.31),(0,-.252,.364),(.26,-.284,.31),
                (.277,-.409,.45),(0,-.457,.508),(-.277,-.409,.45)],(0,-.35,.49),PALE)
    armor.mask([(-.137,.293,.271),(0,.48,.262),(.137,.293,.271),(0,.105,.287)],
               (0,.30,.37),ICE)
    return armor


PARTS = {'head': helmet, 'body': cuirass, 'upperArmL': upper_arm, 'upperArmR': upper_arm,
         'armL': gauntlet, 'armR': gauntlet, 'waist': fauld, 'legL': greave, 'legR': greave}


def prepare_frost_part(name):
    part = name.removeprefix('frost_wyvern_')
    digest = sha256(Path(__file__).read_bytes()).hexdigest()[:16]
    CACHE.mkdir(exist_ok=True)
    path = CACHE / f'{name}-sculpt-{digest}.glb'
    if not path.is_file():
        PARTS[part]().mesh().export(path)
    return path


def main():
    for part in PARTS:
        name = f'frost_wyvern_{part}'
        (OUTPUT / f'{name}.glb').write_bytes(prepare_frost_part(name).read_bytes())


if __name__ == '__main__':
    main()
