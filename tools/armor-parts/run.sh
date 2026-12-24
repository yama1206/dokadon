# run.sh SET : raw parts -> near GLBs
set -e; B="/c/Program Files/Blender Foundation/Blender 5.3/blender.exe"
for s in "$@"; do ( python low.py $s; "$B" -b --factory-startup --python-exit-code 1 -P unwrap.py -- $s/low.glb $s/uv.glb >/dev/null 2>&1; python paint.py $s; python fit.py $s ) > $s/run.log 2>&1 && echo $s ok || { echo $s FAILED; tail -5 $s/run.log; } & done; wait
