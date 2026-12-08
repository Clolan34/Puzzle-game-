"""Exercise the downloadable game in Chromium, then check four viewport sizes."""
import sys,os,json
from pathlib import Path
from playwright.sync_api import sync_playwright
def click(p,k):p.locator('[data-a="'+k+'"]').first.click(timeout=6000)
def at(p,k):p.wait_for_selector('#app[data-page="'+k+'"]',timeout=7000)
def state(p):return p.evaluate("JSON.parse(localStorage.getItem('relic-isles-expedition-3'))")
def swipe(p,a,b,w,h):
 z=p.locator('#board canvas').bounding_box();point=lambda i:dict(x=z['x']+(i%w+.5)*z['width']/w,y=z['y']+(i//w+.5)*z['height']/h);c=p.context.new_cdp_session(p);c.send('Input.dispatchTouchEvent',dict(type='touchStart',touchPoints=[point(a)]));c.send('Input.dispatchTouchEvent',dict(type='touchMove',touchPoints=[point(b)]));c.send('Input.dispatchTouchEvent',dict(type='touchEnd',touchPoints=[]));c.detach();p.wait_for_timeout(220)
if __name__=='__main__':
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path=os.getenv('CHROME_BIN') or None,args=['--no-sandbox','--disable-gpu','--no-zygote','--single-process','--disable-dev-shm-usage'])
  p=b.new_page(viewport=dict(width=360,height=740),has_touch=True,is_mobile=True);errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.goto(sys.argv[1]);at(p,'home');click(p,'settings');click(p,'toggle:reduced');click(p,'lang');assert p.locator('html').get_attribute('lang')=='fr';click(p,'lang');click(p,'home');click(p,'play');click(p,'start');p.wait_for_selector('canvas');p.wait_for_timeout(350)
  swipe(p,0,1,6,6);assert state(p)['active']['moves']==10
  path=json.loads(Path('docs/solutions.json').read_text())[0]['moves'];swipe(p,*path[0],6,6);click(p,'pause');click(p,'home');p.reload();at(p,'home');click(p,'play');p.wait_for_selector('canvas');p.wait_for_timeout(270)
  for a,z in path[1:]:swipe(p,a,z,6,6)
  at(p,'win');assert state(p)['unlocked']==2;click(p,'levels');assert p.locator('[data-a="level:3"]').is_disabled();click(p,'atlas');click(p,'home');click(p,'camp');click(p,'journal');click(p,'chapter:0');click(p,'storynext');click(p,'storynext');click(p,'storynext');at(p,'restore');click(p,'build:0');click(p,'decor:Coral');assert state(p)['towns']['0']['decor']=='Coral'
  click(p,'camp');click(p,'allies');click(p,'equip:0');click(p,'up:0');assert state(p)['up'][0]==2;
  while p.locator('dialog[open]').count():p.locator('dialog[open] button').click()
  click(p,'camp');click(p,'modes');p.locator('#seed').fill('12001');click(p,'mode:2');click(p,'start');p.wait_for_selector('canvas');p.wait_for_timeout(300);assert state(p)['active']['deadline']>0;click(p,'ally');p.locator('#board').tap(position={'x':60,'y':60});p.wait_for_timeout(220)
  if state(p)['active']:assert state(p)['active']['cool']>0
  if p.locator('#app').get_attribute('data-page')=='win':click(p,'next');click(p,'mode:3');click(p,'start');p.wait_for_selector('canvas')
  for w,h in [(320,568),(360,740),(768,1024),(1366,768)]:
   p.set_viewport_size(dict(width=w,height=h));p.wait_for_timeout(90);z=p.locator('#board').bounding_box();foot=p.locator('#info').bounding_box();assert z['width']>150 and z['x']+z['width']<=w+1 and foot['y']+foot['height']<=h+1,(w,h,z,foot)
  assert not errors,errors;print('PASS: mobile touch, invalid swap, winning replay, reload, level unlocking, story, restoration, companion upgrade/use, timed start, language toggle and four responsive viewports');b.close()
