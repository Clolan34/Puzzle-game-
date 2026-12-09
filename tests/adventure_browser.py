"""Play the shipped offline campaign through Chromium's real input handlers."""
import json, os, sys
from pathlib import Path
from playwright.sync_api import sync_playwright
from browser import at, click, state
BASE='file:///workspace/scratch/86de10ab81d4/Relic-Isles-V3.2-Adventure.html'

def dismiss(page):
    d=page.locator('dialog[open]')
    for _ in range(2):
        if not d.count(): break
        d.locator('button').click()

def touch(cdp, box, a, b, w,h):
    point=lambda i:{'x':box['x']+(i%w+.5)*box['width']/w,'y':box['y']+(i//w+.5)*box['height']/h}
    cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[point(a)]})
    cdp.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[point(b)]})
    cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})

def play(page, cdp, proof, slow=False):
    at(page,'game')
    page.wait_for_selector('#board canvas')
    page.wait_for_timeout(420 if slow else 300)
    n=state(page)['active']['turn']
    for a,b in proof['moves']:
        r=state(page)['active']; assert r is not None,(n,proof)
        rect=page.locator('#board canvas').bounding_box()
        for attempt in range(4):
            touch(cdp,rect,a,b,r['l']['w'],r['l']['h'])
            try:
                page.wait_for_function("""n=>{const r=JSON.parse(localStorage.getItem('relic-isles-expedition-3')).active;
                    return r===null||r.turn>n;}""",arg=n,polling=35,timeout=1100 if not slow else 1700)
                break
            except Exception:
                actual=state(page)['active']
                if actual is None or actual['turn']>n:break
                if attempt==3:
                    print("FAILURE",r['l']['id'],"turn",n,"swap",a,b,"size",rect,"route",page.locator("#app").get_attribute("data-page"),"toast",page.locator("#toast").inner_text())
                    page.screenshot(path='/tmp/ri-adventure-failure.png')
                    raise
                page.wait_for_timeout(220)
        n+=1
        if slow: page.wait_for_timeout(1200)
        else: page.wait_for_timeout(55)
    at(page,'win')
    page.wait_for_timeout(100)

def full():
    proofs=json.loads(Path('data/adventure-proofs.json').read_text()); assert len(proofs)==50
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=os.getenv('CHROME_BIN','/tmp/chromium'),args=['--no-sandbox','--disable-gpu','--single-process','--no-zygote','--disable-dev-shm-usage'])
        c=b.new_context(viewport={'width':390,'height':840},has_touch=True,is_mobile=True,reduced_motion='reduce')
        c.set_offline(True)
        p=c.new_page();errs=[];p.on('pageerror',lambda e:(errs.append(str(e)),print('PAGE ERROR:',e,flush=True)))
        p.goto(sys.argv[1] if len(sys.argv)>1 else BASE);at(p,'home')
        click(p,'play');cdp=c.new_cdp_session(p)
        count=int(os.getenv('RI_TEST_COUNT','50'))
        for i in range(count):
            at(p,'pre');click(p,'start');play(p,cdp,proofs[i]);s=state(p)
            assert s['unlocked']==i+2 and s['stars'][str(i+1)]>=1,(i+1,s['unlocked'])
            dismiss(p)
            print('PASS level',i+1,flush=True)
            if i+1<count:click(p,'next')
        assert not errs,errs
        b.close()
if __name__=='__main__':full()
