const select=document.getElementById('room-boss');
for(const link of document.querySelectorAll('main > section a[href^="hunt3d.html"]')){
  const url=new URL(link.href);
  select.add(new Option(link.textContent,url.searchParams.get('enemy')||'meadow_bull'));
}
const hunt=(mode,options)=>{location.href='hunt3d.html?'+new URLSearchParams({mode,...options})};
document.getElementById('room-host').onclick=()=>hunt('host',{enemy:select.value});
document.getElementById('room-mock').onclick=()=>hunt('mock',{enemy:select.value});
document.getElementById('room-join').onsubmit=event=>{
  event.preventDefault();
  hunt('guest',{code:document.getElementById('room-code').value.trim()});
};
