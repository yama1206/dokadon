python texlift.py crystal_king_fb 14 19 64;python fit.py centipede_mc crystal_king_fb >/dev/null; bash inst.sh centipede=centipede_mc,centipede_fb crystal_king=crystal_king_m,crystal_king_fb
python near.py v.png centipede:male centipede_mc </dev/null; python near.py v2.png crystal_king:female crystal_king_fb </dev/null
