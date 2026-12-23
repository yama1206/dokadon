"""Every hairstyle, the saved choice from the workshop to the hunt, and old saves."""
import argparse,json
from playwright.sync_api import sync_playwright
parser=argparse.ArgumentParser()
parser.add_argument('--origin',default='http://127.0.0.1:18782')
parser.add_argument('--channel',default='msedge')
parser.add_argument('--shot',help='write a picture of the moving hair here')
args=parser.parse_args()
KEY='kajutou3d_appearance_v1';errors=[]
CHECK='''()=>{
 const c=wardrobeTest.people[0].clothes,h=c.stage.children.find(o=>o.name==='hair');if(!h)return null;
 const g=h.geometry,w=g.attributes.skinWeight.array,p=g.attributes.position.array;
 let ok=p.every(Number.isFinite);
 for(let i=0;i<w.length;i+=4)if(Math.abs(w[i]+w[i+1]+w[i+2]+w[i+3]-1)>.001)ok=false;
 return {ok,uuid:g.uuid,tri:(g.index?g.index.count:p.length/3)/3,names:c.stage.children.map(o=>o.name)};
}'''
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel=args.channel,args=['--mute-audio'])
    page=browser.new_page(viewport={'width':1300,'height':1000})
    page.on('pageerror',lambda e:errors.append(str(e)))
    ready=lambda:page.wait_for_function("window.wardrobeTest?.people.length&&document.querySelector('#notice').textContent.includes('装着済み')",timeout=30000)
    # The numbered fitting links select matching hair, face and colour without saving.
    for i,style in enumerate(('skyBob','plait','sweep','halfUp','raven','petal','indigo','coil','wave','violetBun')):
        page.goto(f'{args.origin}/wardrobe.html?closeup&style={style}');ready()
        assert page.evaluate("k=>localStorage.getItem(k)",KEY) is None
        ids=[int(page.input_value('#look-'+k)) for k in ('face','hair','hairColor')]
        assert ids==[[49,50,51,52,53,56,57,58,59,60][i],25+i,25+i],(style,ids)
        assert page.evaluate(CHECK)['ok']
    for sex in ('female','male'):
        page.goto(f'{args.origin}/wardrobe.html?set=sea_dragon&sex={sex}');ready()
        page.select_option('#look-helm','1');ready()
        for lod in ('near','far'):
            page.select_option('#lod',lod);ready()
            ids=page.locator('#look-hair option').evaluate_all('os=>os.map(o=>Number(o.value))')
            assert ids==([*range(11),*range(25,35)] if sex=='female' else [*range(8),*range(11,17)]),ids
            seen=set()
            for i in ids:
                page.select_option('#look-hair',str(i));ready();page.wait_for_timeout(60)
                r=page.evaluate(CHECK);print(sex,lod,i,r and r['tri'],flush=True)
                assert r and r['uuid'] not in seen,(sex,lod,i,r)
                seen.add(r['uuid'])
                assert r['ok'] and r['tri']<(16000 if lod=='near' else 6000),(sex,lod,i,r)
    # With the headgear shown the armour keeps its own hair.
    page.select_option('#look-helm','0');ready();page.wait_for_timeout(100);assert page.evaluate(CHECK) is None
    # Female cloth cap uses the selected hair; male and closed headgear are unchanged.
    page.goto(f'{args.origin}/wardrobe.html?set=cloth&sex=female');ready()
    assert page.locator('#look-hair option').count()==21
    for lod in ('near','far'):
        page.select_option('#lod',lod);ready()
        for i in ('8','9','10','25','29','32'):
            page.select_option('#look-hair',i);ready()
            r=page.evaluate(CHECK)
            assert r and r['ok'] and any('head' in n for n in r['names']),(lod,i,r)
    # Head coverage controls whether the chosen hair can be rendered.
    for set_id,sex,style,expected in (
        ('cloth','male','3',True),('leather','female','9',True),('leather','male','3',True),
        ('forest_rabbit','female','9',False),('thunder_eel','male','3',False)):
        page.goto(f'{args.origin}/wardrobe.html?set={set_id}&sex={sex}');ready()
        page.select_option('#look-helm','0');ready()
        for lod in ('near','far'):
            page.select_option('#lod',lod);ready()
            page.select_option('#look-hair',style);ready()
            r=page.evaluate(CHECK)
            assert bool(r)==expected,(set_id,sex,lod,r)
            if r: assert r['ok'] and any('head' in n for n in r['names']),(set_id,sex,lod,r)
    if args.shot:
        import io
        from PIL import Image
        page.goto(f'{args.origin}/wardrobe.html?set=sea_dragon&sex=female');ready()
        page.select_option('#look-helm','1');ready();tiles=[]
        for hair in ('2','3','6','7'):
            page.select_option('#look-hair',hair);ready()
            for move in ('idle','run','greatsword-slash','roll-moving','jump','crouch'):
                page.select_option('#motion',move);page.locator('#angles button').nth(2).click();page.wait_for_timeout(600)
                tiles.append(Image.open(io.BytesIO(page.locator('canvas').first.screenshot())).convert('RGB').crop((120,60,815,900)).resize((348,420)))
        sheet=Image.new('RGB',(348*6,420*4))
        for i,t in enumerate(tiles):sheet.paste(t,(348*(i%6),420*(i//6)))
        sheet.save(args.shot)
    # Choose, save, and meet the same look in the hunt.
    page.goto(f'{args.origin}/wardrobe.html?set=cloth&sex=female');ready()
    want={'face':'60','hair':'34','hairColor':'34','helm':'1'}
    for k,v in want.items():page.select_option('#look-'+k,v);ready()
    page.get_by_role('button',name='この見た目をゲームで使う').click();page.wait_for_timeout(300)
    saved=json.loads(page.evaluate('k=>localStorage.getItem(k)',KEY));print('saved',saved)
    assert all(saved[k]==int(v) for k,v in want.items()),saved
    def hunt():
        page.goto(args.origin+'/hunt3d.html?quest=min_goblin',wait_until='domcontentloaded')
        page.wait_for_selector('#ld',state='hidden',timeout=30000);page.wait_for_timeout(1500)
        return page.evaluate("(()=>{let n=0;HUNT.scene.traverse(o=>{if(o.name==='hair'&&o.isMesh)n++});return {look:HUNT.H.appearance,hair:n}})()")
    got=hunt();print('hunt',got);assert all(got['look'][k]==int(v) for k,v in want.items()) and got['hair']
    # Retired styles fall back without changing the portrait or the hair palette.
    page.evaluate("k=>localStorage.setItem(k,JSON.stringify({face:59,sex:'female',hair:24,hairColor:24,helm:1}))",KEY)
    got=hunt();assert got['hair'] and got['look']['hair']==0 and got['look']['face']==59 and got['look']['hairColor']==24,got
    # A save from before hairstyles.
    page.evaluate("k=>localStorage.setItem(k,JSON.stringify({face:2,sex:'male',hair:99}))",KEY)
    got=hunt();print('old save',got);assert got['look']['hair']==0 and got['look']['helm']==0 and got['look']['sex']=='male'
    browser.close()
assert not errors,errors
print('全部成功')
