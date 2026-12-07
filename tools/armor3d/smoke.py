"""Smoke-test the hunter page with a local server and Chromium."""
import argparse

from playwright.sync_api import sync_playwright


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url', help='URL of hunt3d.html')
    parser.add_argument('--channel', help='Installed Chromium channel, for example msedge')
    args = parser.parse_args()
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            channel=args.channel, args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
        )
        errors = []
        page = browser.new_page(viewport={'width': 390, 'height': 780}, is_mobile=True, has_touch=True)
        page.on('pageerror', lambda error: errors.append(error))
        page.on('console', lambda message: errors.append(message.text) if 'Shader Error' in message.text else None)
        page.on('response', lambda response: errors.append(response.url) if response.status >= 400 else None)
        page.add_init_script('window.HUNT_MANUAL=true')
        page.goto(args.url)
        page.wait_for_function('window.HUNT?.H.skinned', timeout=90000)
        page.evaluate("""async ()=>{
            const {H,applyEquip,step,K,holdSword,R,render}=HUNT;
            const slots=['head','body','arm','waist','leg'];
            for(const set of ['none',...Object.keys(H.sets),'mixed']){
                await Promise.all(slots.map((slot,j)=>applyEquip(slot,set==='mixed'?(j%2?'frost_wyvern':'bull'):set)));
                for(const [j,slot] of slots.entries()){
                    const expected=set==='mixed'?(j%2?'frost_wyvern':'bull'):set;
                    if(H.equip[slot]!==expected)throw Error('Equip: '+slot);
                    const count=expected==='none'?0:slot==='arm'?4:slot==='leg'?2:slot==='body'&&Object.hasOwn(H.sets[expected].parts,'shoulderL')?3:1;
                    if(H.active[slot].length!==count)throw Error('Part count: '+slot);
                    if(H.active[slot].some(asset=>asset.meshes.some(mesh=>!mesh.visible || !mesh.parent)))
                        throw Error('Invisible part: '+slot);
                }
                if(set==='frost_wyvern'){
                    if(!slots.every(slot=>H.active[slot].every(asset=>asset.meshes[0].geometry.hasAttribute('color'))))
                        throw Error('Frost Wyvern is missing sculpted facet colors');
                    render();
                }
                if(!H.base.meshes[0].visible)throw Error('Base hidden');
                if(set==='none' && H.base.meshes[0].geometry.drawRange.count!==H.base.meshes[0].geometry.index.count)
                    throw Error('Unequipped base has hidden triangles');
            }
            const original=H.z;
            K.KeyW=true; for(let i=0;i<30;i++)step(1/60); K.KeyW=false;
            if(H.z===original)throw Error('Locomotion did not move');
            HUNT.setAct(H,'roll',0); for(let i=0;i<12;i++)step(1/60);
            HUNT.setAct(H,'atk1',0); for(let i=0;i<12;i++)step(1/60);
            holdSword(true);
            if(H.sword.parent!==H.J.handR)throw Error('Weapon hand');
            holdSword(false);
            if(H.sword.parent!==H.J.chest)throw Error('Weapon back');
            render();
            if(!R.info.render.triangles)throw Error('Empty WebGL render');
        }""")
        expected = page.evaluate('JSON.stringify(HUNT.H.equip)')
        page.reload()
        page.wait_for_function('window.HUNT?.H.skinned', timeout=90000)
        assert page.evaluate('JSON.stringify(HUNT.H.equip)') == expected
        page.locator('#pz').wait_for(state='hidden')
        page.get_by_text('メニュー', exact=True).tap()
        page.locator('#eq').wait_for(state='visible')
        head = page.locator('[data-slot="head"]')
        await_head = 'head => HUNT.H.equip.head===head'
        head.tap()
        page.get_by_role('button', name='戻る', exact=True).tap()
        head.tap()
        page.locator('[data-armor="frost_wyvern"]').tap()
        assert page.evaluate('HUNT.H.equip.head') != 'frost_wyvern'
        page.get_by_role('button', name='装備する', exact=True).tap()
        page.wait_for_function(await_head, arg='frost_wyvern')
        head.wait_for()
        head.tap()
        page.locator('[data-armor="none"]').tap()
        page.get_by_role('button', name='外す', exact=True).tap()
        page.wait_for_function(await_head, arg='none')
        head.wait_for()
        page.reload()
        page.wait_for_function('window.HUNT?.H.skinned', timeout=90000)
        assert page.evaluate('HUNT.H.equip.head') == 'none'
        assert not errors, errors
        browser.close()
    print('PASS: base, all registered sets, mixed, locomotion, weapon, saved loadout and touch equip')


if __name__ == '__main__':
    main()
