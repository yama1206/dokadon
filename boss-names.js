// ===== 大型獣の名前と強さ =====
// ステージ5から先は data/world.json の bosses に書く（ここは直さなくてよい）
import {WORLD} from './world.js?v=0.149.0';

// height：体の高さ(m)、windup：突進の構えの長さ、dashSpeed：突進の速さ(m/秒)、money：討伐の報酬(文)、set：防具の3Dの組（IDと違う時だけ）
export const BOSS_STATS = WORLD.bosses;
export const BOSS_NAMES = {meadow_bull:'草原の暴角獣', boar:'轟牙の大猪', rhino:'草原の鎧犀', wolf:'古狼', stag_beetle:'古森の大顎クワガタ', forest_rabbit:'古森の跳ね兎',
  giant_frog:'毒ガエル', swamp_croc:'沼喰いワニ', mushroom:'沼冠の菌王', turtle:'水瀑の大亀', thunderEel:'雷鳴の大鯰', aquarios:'蒼海竜アクアリオス',
  ...Object.fromEntries(Object.entries(BOSS_STATS).map(([id, boss]) => [id, boss.name]))};
