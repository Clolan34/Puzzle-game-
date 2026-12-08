from browser import click,at,state,swipe
from playwright.sync_api import sync_playwright
import os,subprocess,tempfile,socket,time,json
from urllib.request import build_opener,ProxyHandler
with tempfile.TemporaryDirectory() as d,sync_playwright() as pw:
 sock=socket.socket();sock.bind(('127.0.0.1',0));port=sock.getsockname()[1];sock.close();url='http://127.0.0.1:'+str(port)
 server=subprocess.Popen(['node','--import','tsx','server/http.ts'],env={**os.environ,'PORT':str(port),'DATABASE_PATH':d+'/game.sqlite'})
 try:
  client=build_opener(ProxyHandler({}))
  for i in range(60):
   try:
    if client.open(url+'/api/health',timeout=.5).status==200:break
   except Exception:time.sleep(.1)
  b=pw.chromium.launch(executable_path=os.getenv('CHROME_BIN') or None,args=['--no-sandbox','--disable-gpu','--single-process','--no-zygote']);ctx=b.new_context(viewport={'width':360,'height':740},has_touch=True,is_mobile=True);p=ctx.new_page();errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
  p.goto(url);at(p,'home');click(p,'settings');click(p,'toggle:reduced');click(p,'home');click(p,'camp');click(p,'online');click(p,'connect');p.wait_for_selector('#nick');p.locator('#nick').fill('Ama QA');click(p,'guest');p.wait_for_selector('[data-a=rank]');click(p,'cloud');click(p,'upload');p.wait_for_function("document.querySelector('.paper').textContent.includes('revision 1')");click(p,'restorecloud');click(p,'download');at(p,'home');click(p,'camp');click(p,'online');click(p,'friends');click(p,'newcode');p.wait_for_function("document.querySelector('#code').value.length===10");click(p,'friendplay');p.wait_for_selector('canvas');p.wait_for_timeout(250);r=state(p)['active'];assert r['ticket'] and p.locator('[data-a=ally]').count()==0
  script="import {solve} from './src/content.ts';console.log(JSON.stringify(solve("+json.dumps(r['l'])+").moves))";moves=json.loads(subprocess.check_output(['node','--import','tsx','--input-type=module','-e',script]))
  for a,z in moves:swipe(p,a,z,r['l']['w'],r['l']['h'])
  at(p,'submit');click(p,'send');at(p,'verified');click(p,'scores');at(p,'leader');assert 'Ama QA' in p.locator('.paper').inner_text();click(p,'region:GH');p.wait_for_timeout(150);assert 'Ama QA' in p.locator('.paper').inner_text();p.evaluate('navigator.serviceWorker.ready.then(()=>true)');p.reload();at(p,'home');ctx.set_offline(True);p.reload();at(p,'home');click(p,'play');click(p,'start');p.wait_for_selector('canvas');assert not errors,errors;b.close();print('PASS: live HTTP guest, cloud upload/restore, friend code, ranked touch replay, Ghana board, service-worker offline reload.')
 finally:server.terminate();server.wait(timeout=6)
