// Display settings are independent of the hunter save and its appearance.
const key='kajutou3d_graphics_v1';
export function readGraphics(){try{return localStorage.getItem(key)==='light'?'light':'auto'}catch{return 'auto'}}
export function saveGraphics(value){localStorage.setItem(key,value==='light'?'light':'auto')}
// カメラの距離（％）。100が標準、小さいほど近い
const cameraKey='kajutou3d_camera_v1';
export const CAMERA={min:60,max:160,step:10};
export function readCamera(){try{const v=Number(localStorage.getItem(cameraKey)||100);return v>=CAMERA.min&&v<=CAMERA.max?v:100}catch{return 100}}
export function saveCamera(value){localStorage.setItem(cameraKey,String(value))}
export const cameraText=v=>v+'％'+(v<100?'（近い）':v>100?'（遠い）':'（標準）');
// 自分の攻撃が届く範囲を、地面にうすい色で見せるか（標準は見せる）
const areaKey='kajutou3d_hitarea_v1';
export function readHitArea(){try{return localStorage.getItem(areaKey)!=='off'}catch{return true}}
export function saveHitArea(on){localStorage.setItem(areaKey,on?'on':'off')}
// 敵の攻撃の予告を、地面に赤く見せるか（標準は見せる）
const forecastKey='kajutou3d_forecast_v1';
export function readForecast(){try{return localStorage.getItem(forecastKey)!=='off'}catch{return true}}
export function saveForecast(on){localStorage.setItem(forecastKey,on?'on':'off')}
// 音の大きさ（％）
const soundKey='kajutou3d_sound_v1',percent=(v,normal)=>Number.isInteger(v)&&v>=0&&v<=100?v:normal;
export function readSound(){let v={};try{v=JSON.parse(localStorage.getItem(soundKey))||{}}catch{}return {bgm:percent(v.bgm,60),sfx:percent(v.sfx,80)}}
export function saveSound({bgm,sfx}){try{localStorage.setItem(soundKey,JSON.stringify({bgm,sfx}))}catch{}}
