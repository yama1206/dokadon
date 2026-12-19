// Fit by cut, not by character or by save index. Independent fringe/rear selections
// use the corresponding section of the same recipe. Units on lifts/ends are metres.
// [clear the eyes, lock width, crown lift]; [raise tips, volume, lock width].
export const SCULPT={
 short:      {front:[.047,.91,.76],rear:[.046,.70,.91]},
 swept:      {front:[.045,1.03,.83],rear:[.038,.78,.96]},
 tied:       {front:[.047,.93,.78],rear:[0,.89,1.02]},
 long:       {front:[.038,.99,.74],rear:[.012,.76,1.15],flow:[.012,.018]},
 cropped:    {front:[.039,.83,.75],rear:[.025,.62,.87]},
 bob:        {front:[.047,1.20,.74],rear:[.008,.91,1.15],blunt:true},
 twin:       {front:[.046,.95,.80],rear:[0,.83,.82]},
 braid:      {front:[.054,1.12,.80],rear:[0,.79,1.02]},
 hime:       {front:[.039,1.18,.71],rear:[.013,.78,1.17],flow:[.003,.018],blunt:true},
 sidebraid:  {front:[.039,1.04,.83],rear:[0,.82,.94]},
 highbun:    {front:[.036,.95,.73],rear:[0,.72,1.00]},
 updraft:    {front:[.020,.94,.78],rear:[.022,.78,.89],spike:[.84,.84]},
 scruff:     {front:[.040,1.04,.72],rear:[.018,.82,.94],spike:[.82,.78]},
 sunspike:   {front:[.013,.87,.72],rear:[.022,.79,.91],spike:[.83,.66]},
 silverfall: {front:[.028,1.04,.70],rear:[.014,.68,1.17],flow:[.004,.035]},
 scout:      {front:[.021,.95,.75],rear:[.024,.76,.90],spike:[.83,.73]},
 ridgeknot:  {front:[.008,.96,.65],rear:[0,.68,.82]},
};
// Individual pieces only offered outside the main preset list; indices stay fixed.
export const FRINGE_SCULPT={
 12:{front:[.010,.96,.76]},13:{front:[.012,.99,.73]},14:{front:[.039,1.03,.78],cover:1},
 15:{front:[.034,1.16,.74],blunt:true},16:{front:[.046,.96,.85]},17:{front:[.045,1.03,.83]},
};
export const REAR_SCULPT={
 12:{rear:[.013,.72,1.10]},13:{rear:[0,.79,.96]},14:{rear:[0,.82,.86]},
 15:{rear:[.014,.70,1.10],flow:[.026,.031]},16:{rear:[0,.72,.86]},
};
