export PYTHONIOENCODING=utf-8
for a in "a felgnas:male felgnas_m" "b felgnas:female felgnas_fb" "c crimson_serpent:male crimson_serpent_m" "d crimson_serpent:female crimson_serpent_fa" "e volcano_dragon:male volcano_dragon_m" "f volcano_dragon:female volcano_dragon_fa"; do set -- $a; timeout 60 python near.py $1.png $2 $3 0 1 </dev/null 2>&1 | tail -1; done
