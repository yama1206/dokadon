export PYTHONIOENCODING=utf-8
python fit.py felgnas_m felgnas_fb >g/s1.log 2>&1 & python fit.py crimson_serpent_m crimson_serpent_fa >g/s2.log 2>&1 & python fit.py volcano_dragon_m volcano_dragon_fa >g/s3.log 2>&1 & wait
grep -h -A3 "Error" g/s?.log; bash i6.sh
