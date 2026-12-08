"""Play a complete Guardian Trial on the shipped web build, with network off."""
import json, os, subprocess, sys
from playwright.sync_api import sync_playwright
from browser import click, at, state, swipe

def play():
    script = """
    import { generate, solve, modes } from './src/content.ts';
    const l=generate(37,1,'Guardian trial');
    console.log(JSON.stringify({mode:modes.indexOf('Guardian trial'),moves:solve(l).moves}));
    """
    path=json.loads(subprocess.check_output(['node','--import','tsx','--input-type=module','-e',script],text=True))
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=os.getenv('CHROME_BIN') or None,args=['--no-sandbox','--disable-gpu','--no-zygote','--single-process','--disable-dev-shm-usage'])
        context=b.new_context(viewport={'width':320,'height':568},is_mobile=True,has_touch=True)
        if sys.argv[1].startswith('file:'): context.set_offline(True)
        p=context.new_page()
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.goto(sys.argv[1])
        at(p,'home')
        click(p,'settings')
        click(p,'toggle:reduced')
        click(p,'home')
        click(p,'camp')
        click(p,'relicvault')
        assert p.get_by_text('Booster workshop',exact=True).count()==1
        click(p,'camp')
        click(p,'modes')
        p.locator('#seed').fill('37')
        click(p,'mode:'+str(path['mode']))
        click(p,'start')
        p.wait_for_selector('canvas')
        p.wait_for_timeout(350)
        assert p.locator('.guardian-panel').get_by_text('GUARDIAN 1 / 2').count()==1
        assert p.locator('#info').bounding_box()['y']+p.locator('#info').bounding_box()['height']<=569
        initial=state(p)['active']
        click(p,'hint')
        assert state(p)['active']==initial
        saw_second=False
        for a,z in path['moves']:
            r=state(p)['active']
            swipe(p,a,z,r['l']['w'],r['l']['h'])
            if p.locator('#app').get_attribute('data-page')=='win': break
            if state(p)['active']['stage']==1 and not saw_second:
                saw_second=True
                assert p.locator('.guardian-panel').get_by_text('GUARDIAN 2 / 2').count()==1
                snap=state(p)['active']
                click(p,'pause')
                click(p,'home')
                p.reload()
                at(p,'home')
                click(p,'play')
                p.wait_for_selector('canvas')
                p.wait_for_timeout(360)
                assert state(p)['active']==snap
        at(p,'win')
        assert saw_second and state(p)['active'] is None
        click(p,'modes')
        click(p,'camp')
        click(p,'home')
        click(p,'events')
        assert p.get_by_text('Expedition missions',exact=True).count()==1
        assert p.get_by_text('Free adventure track',exact=True).count()==1
        assert not errors,errors
        print('PASS: standalone 320px touch; both Guardian phases; non-mutating hint; save/reload; offline victory; vault and missions.')
        b.close()
if __name__=='__main__': play()
