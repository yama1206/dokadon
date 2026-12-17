// Display settings are independent of the hunter save and its appearance.
const key='dokadon3d_graphics_v1';
export function readGraphics(){try{return localStorage.getItem(key)==='light'?'light':'auto'}catch{return 'auto'}}
export function saveGraphics(value){localStorage.setItem(key,value==='light'?'light':'auto')}
