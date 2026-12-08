"""End-to-end checks on the standalone release (no server, no requests)."""
import json, os, subprocess, sys
from playwright.sync_api import sync_playwright
from browser import click, at, state, swipe

def check():
    proof = json.loads(subprocess.check_output(['node','--import','tsx','--input-type=module','-e',
        "import {solve,generate,modes} from './src/content.ts'; const l=generate(37,1,'Guardian trial'); console.log(JSON.stringify({level:l,moves:solve(l).moves,mode:modes.indexOf('Guardian trial')}));"],text=True))
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.getenv('CHROME_BIN') or None,args=['--no-sandbox','--disable-gpu','--no-zygote','--single-process','--disable-dev-shm-usage'])
        ctx=browser.new_context(viewport={"width":390,"height":840},is_mobile=True,has_touch=True, reduced_motion="no-preference")
        if sys.argv[1].startswith('file:'):ctx.set_offline(True)
        p=ctx.new_page();errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
        p.goto(sys.argv[1]);at(p,'home')
        assert p.locator('#app').get_attribute('data-motion-route')=='arrival'
        assert p.locator('.ri-scenic').count()==1
        if os.getenv('MOTION_QA_SHOT'):p.screenshot(path=os.environ['MOTION_QA_SHOT'])
        click(p,'atlas');at(p,'atlas')
        zoom=p.get_by_role('button',name='Zoom in',exact=True)
        zoom.click();assert p.locator('.ri-map-controls').count()==1
        click(p,'island:0');at(p,'levels');click(p,'atlas');click(p,'home')
        click(p,'shop');click(p,'award:daily')
        dialog=p.locator('dialog[open]');dialog.wait_for()
        before=state(p)
        # The same logical reward was committed before the effect. Skipping never replays it.
        for _ in range(2):
            if dialog.count(): dialog.get_by_role('button').click()
        assert dialog.count()==0 and state(p)==before
        assert p.locator('[data-a="award:daily"]').is_disabled()
        click(p,'home');click(p,'camp');click(p,'journal');click(p,'chapter:0');at(p,'story')
        click(p,'storyskip')
        assert 0 not in state(p)['chapters']
        click(p,'storynext');at(p,'restore')
        assert 0 in state(p)['chapters']
        click(p,'camp');click(p,'home');click(p,'settings')
        p.locator('#graphics').select_option('battery')
        assert state(p)['prefs']['quality']=='battery'
        click(p,'toggle:screenShake')
        assert state(p)['prefs']['screenShake'] is False
        click(p,'toggle:reduced')
        assert p.locator('#app').get_attribute('data-motion-quality')=='reduced'
        click(p,'home');click(p,'camp');click(p,'modes');p.locator('#seed').fill('12001');click(p,'mode:2');click(p,'start')
        p.wait_for_selector('canvas');p.wait_for_timeout(380)
        hint=p.locator('[data-a="hint"]')
        hint.evaluate("el => window.qaHint = el");hint.focus()
        p.wait_for_timeout(1250)
        assert hint.evaluate("el => el === window.qaHint && document.activeElement === el")
        mark=state(p)['active']
        hint.click()
        assert state(p)['active']==mark
        click(p,'pause');click(p,'leave');click(p,'quit');at(p,'modes')
        p.locator('#seed').fill('37');click(p,'mode:'+str(proof['mode']));click(p,'start')
        p.wait_for_selector('canvas');p.wait_for_timeout(400)
        assert p.locator('[aria-label="Guardian phase"]').count()==1
        phase_two=False
        for a,z in proof['moves']:
            r=state(p)['active']; swipe(p,a,z,r['l']['w'],r['l']['h'])
            after=state(p)['active']
            if after is None:break
            phase_two |= after['stage']==1
            assert after['turn']==r['turn']+1
        at(p,'win')
        assert phase_two and state(p)['active'] is None
        assert not errors,errors
        print('PASS: offline animation release; map and zoom; reward skip and dedup; story skip and confirmation; quality/motion/shake settings; Timed focus and Hint; Guardian portrait touch win with no extra turns.')
        browser.close()
if __name__=='__main__':check()
