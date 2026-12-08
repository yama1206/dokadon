"""Exercise the Studio UI with an existing generation result and installed Edge."""
import argparse
import json
from pathlib import Path
import tempfile
from playwright.sync_api import expect, sync_playwright


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('job', help='ID of a completed Studio job')
    parser.add_argument('--url', default='http://127.0.0.1:8719')
    parser.add_argument('--screenshot', type=Path)
    parser.add_argument('--all', action='store_true', help='Fit every completed mesh available in Studio')
    args = parser.parse_args()
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel='msedge', args=[
            '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
        ])
        errors = []
        page = browser.new_page(viewport={'width': 1280, 'height': 920}, accept_downloads=True)
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(args.url + '/#armor')
        page.get_by_role('button', name='暴角の三面図を読み込む').click()
        expect(page.locator('#reference')).to_be_visible()
        page.locator('#view').select_option('side')
        expect(page.locator('#crop-box')).to_be_visible()
        page.locator('#finished').select_option(args.job)
        expect(page.locator('#viewport')).to_have_attribute('data-loaded', args.job, timeout=40_000)
        expect(page.locator('#preview-message')).to_contain_text('装着済み')
        page.locator('#pose').select_option('run')
        page.get_by_role('button', name='側面', exact=True).click()
        page.locator('#pose').select_option('attack')
        page.get_by_role('button', name='背面', exact=True).click()
        page.locator('#pose').select_option('idle')
        page.get_by_role('button', name='正面', exact=True).click()
        expect(page.locator('#fit')).to_be_visible()
        if args.screenshot:
            page.locator('#viewport').screenshot(path=args.screenshot)
        with page.expect_download() as glb:
            page.get_by_role('link', name='GLBを保存').click()
        with tempfile.TemporaryDirectory() as folder:
            target = Path(folder) / 'verify.glb'
            glb.value.save_as(target)
            with target.open('rb') as stream:
                assert stream.read(4) == b'glTF'
            page.locator('#fit-values input').nth(1).fill('0.04')
            with page.expect_download() as fitted:
                page.get_by_role('button', name='装着位置付きGLB').click()
            fitted.value.save_as(target)
            data = target.read_bytes()
            size = int.from_bytes(data[12:16], 'little')
            header = json.loads(data[20:20+size])
            positions = header['meshes'][0]['primitives'][0]['attributes']['POSITION']
            assert header['accessors'][positions]['min'][1] > 1.4
            assert header['materials'][0]['pbrMetallicRoughness']['baseColorTexture']
        if args.all:
            rows = page.request.get(args.url + '/api/jobs').json()
            kind = next(row.get('mode', 'hunyuan') for row in rows if row['id'] == args.job)
            latest = {row['part']: row['id'] for row in rows if row['status'] == 'done' and row.get('mode', 'hunyuan') == kind}
            assert len(latest) == 9, latest
            for key in latest.values():
                page.locator('#finished').select_option(key)
                expect(page.locator('#viewport')).to_have_attribute('data-loaded', key)
            assert set(page.locator('#viewport').get_attribute('data-worn').split()) == set(latest)
            for angle in ['正面', '側面', '背面']:
                page.get_by_role('button', name=angle, exact=True).click()
                for mode in ['idle', 'run', 'attack']:
                    page.locator('#pose').select_option(mode)
            if args.screenshot:
                page.locator('#pose').select_option('idle')
                page.get_by_role('button', name='側面', exact=True).click()
                page.locator('#viewport').screenshot(path=args.screenshot.with_stem(args.screenshot.stem + '-full-side'))
        page.set_viewport_size({'width': 390, 'height': 844})
        page.get_by_role('link', name='ステージ工房', exact=True).click()
        page.locator('[name=template]').select_option('7')
        expect(page.locator('[name=boss]')).to_have_value('ice_ape')
        page.locator('#stage-map').click(position={'x': 140, 'y': 75})
        expect(page.locator('#props-list li')).to_have_count(1)
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'Mobile layout overflows'
        page.get_by_role('link', name='生成履歴', exact=True).click()
        expect(page.locator('#jobs')).to_contain_text('完了')
        assert not errors, errors
        browser.close()
    print('Studio UI, rig, GLB download, stage preview, and mobile-width layout passed.')


if __name__ == '__main__':
    main()
