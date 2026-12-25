# inst.sh SET=MALE,FEMALE ... : gather and install without far models
for a in "$@"; do s=${a%%=*};r=${a#*=};mkdir -p $s;cp ${r%,*}/near-male.glb $s/;cp ${r#*,}/near-female.glb $s/;done;python install.py $(for a in "$@";do echo ${a%%=*};done) --nofar 2>&1 | grep -i error
