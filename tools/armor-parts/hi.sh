# hi.sh SET ... : the pictures are already sharp, so *_hi.png is a copy
for s in "$@"; do for f in $s/*/{front,left,back}.png; do [ -f ${f%.png}_hi.png ] || cp $f ${f%.png}_hi.png; done; done
