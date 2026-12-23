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
