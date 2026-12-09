"""Expose the checked-in game rig to Studio without booting the game or its saves."""
from pipeline import ROOT


def rig_source():
    source = (ROOT / 'hunt3d.html').read_text(encoding='utf-8')

    def block(start, end):
        begin = source.index(start)
        return source[begin:source.index(end, begin)]

    return '\n'.join([
        "import * as T from 'three';",
        'const V=(x,y,z)=>new T.Vector3(x,y,z), clamp=T.MathUtils.clamp;',
        "const H={skinned:true,drawn:false,ph:0,spd:0};",
        block('function joint(', 'function setAct('),
        block('const HN=', 'function buildHunter('),
        block('const hp0=', '// ===== 本物の3Dモデル'),
        block('const SK=', 'function loadImg('),
        block('function projMat(', '// 絵のカメラから'),
        block('function loadTex(', 'function threeViewArmorMaterial('),
        block('function fitHunterPart(', 'async function loadHunterPart('),
        block('function hunterLining(', 'function readHunterEquip('),
        block(" const o=new T.Group(),pivot=joint('pivot',o,0,0.6,0),body=joint('body',pivot,0,-0.6,0),J={},jp=",
              " const response=await fetch('img/3d/hunter/catalog.json'").join(
            ['function makeRig(){\n', '\nreturn {o,pivot,body,J,seg,skel,rig:{J,names:HN,n:HN.length},bx:0,by:-0.6,bz:0};\n}']),
        block('function hLoco(', 'function hStart('),
        'const gtex=null;',
        """function animateRig(character, mode, seconds, dt, pose) {
          Object.assign(H,{rig:character.rig,spd:mode==='run'?6.4:0});
          if(mode==='attack') sample(HC.atk1,seconds%HC.atk1.dur,pose);
          else hLoco(pose,dt);
          applyPose(character,pose);
        }""",
        'export { makeRig, mkHunterClips, animateRig, applyPose, fitHunterPart, loadTex, projMat, hunterLining, P, STAND };',
    ])
