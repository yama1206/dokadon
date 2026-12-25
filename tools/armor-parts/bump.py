import subprocess,sys
a,b=sys.argv[1:3];n=0
for f in subprocess.check_output(['git','grep','-lF',a,'--','*.js','*.html','*.py']).decode().split():
  d=open(f,'rb').read();open(f,'wb').write(d.replace(a.encode(),b.encode()));n+=1
print(n)
