"""Record actual timed canvas play (not a generated animation)."""
import json, os, subprocess, sys
from pathlib import Path
from playwright.sync_api import sync_playwright
from adventure_browser import touch
from browser import at, click, state
args=[sys.argv[1],os.environ.get('RI_TAPE_DIR','/tmp/ri-v32-record')]
Path(args[1]).mkdir(parents=True,exist_ok=True)
data=json.loads(subprocess.check_output(['node','--import','tsx','--input-type=module','-e',
  "import {fresh} from './src/state.ts';const s=fresh();s.unlocked=45;s.prefs.quality='high';s.prefs.reduced=false;console.log(JSON.stringify(s));"],text=True))
proof=json.loads(Path('data/adventure-proofs.json').read_text())[44]
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROME_BIN','/tmp/chromium'),args=['--no-sandbox','--disable-gpu','--single-process','--no-zygote','--disable-dev-shm-usage'])
 c=b.new_context(viewport={'width':390,'height':840},has_touch=True,is_mobile=True,record_video_dir=args[1],
    record_video_size={'width':390,'height':840},reduced_motion='no-preference')
 c.set_offline(True);p=c.new_page();errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)));p.add_init_script("localStorage.setItem('relic-isles-expedition-3',"+json.dumps(json.dumps(data))+")")
 p.goto(args[0]);at(p,'home');click(p,'play');at(p,'pre');assert 'Phoenix' in p.locator('.paper').inner_text()
 p.wait_for_timeout(650);click(p,'start');at(p,'game');p.wait_for_selector('#board canvas');p.wait_for_timeout(620)
 cdp=c.new_cdp_session(p);seen=set();ally=False
 for n,(a,z) in enumerate(proof['moves']):
   r=state(p)['active']; seen.add(r['stage'])
   rect=p.locator('#board canvas').bounding_box()
   for retry in range(5):
     touch(cdp,rect,a,z,r['l']['w'],r['l']['h'])
     try:
       p.wait_for_function("""n=>{const r=JSON.parse(localStorage.getItem('relic-isles-expedition-3')).active;return !r||r.turn>n;}""",arg=n,polling=35,timeout=1600);break
     except Exception:
       actual=state(p)['active']
       if actual is None or actual['turn']>n:break
       if retry==4:raise
       p.wait_for_timeout(360)
   p.wait_for_timeout(400)
   if n==2 and p.locator('[data-a="ally"]').is_enabled():
     click(p,'ally');p.wait_for_timeout(350)
     s=state(p);ally=s['active']['cool']>0 and s['adventureTraining']['active']['charge']==0
   if state(p)['active'] is None:break
 at(p,'win');assert state(p)['unlocked']==46 and not errors,errors
 assert seen==set(range(5)),seen
 assert ally,'charged companion was not used'
 p.wait_for_timeout(1800)
 video=p.video;c.close();b.close()
 print("RELIC_VIDEO="+str(video.path()))
