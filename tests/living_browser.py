"""Real 30-second no-input idle render and offline touch regression for Living Isles."""
import hashlib, io, json, os, sys, time
from PIL import Image, ImageChops
from playwright.sync_api import sync_playwright
from browser import click, at, state, swipe
url=sys.argv[1]
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv("CHROME_BIN","/tmp/chromium"),args=['--no-sandbox','--disable-gpu','--single-process','--no-zygote','--disable-dev-shm-usage'])
    out=os.getenv("RI_MOTION_RECORD")
    args=dict(viewport={"width":390,"height":840},is_mobile=True,has_touch=True,reduced_motion="no-preference")
    if out: args.update(record_video_dir=out,record_video_size={"width":390,"height":840})
    ctx=b.new_context(**args)
    if url.startswith("file:"):ctx.set_offline(True)
    p=ctx.new_page();errors=[];p.on("pageerror",lambda e:errors.append(str(e)))
    p.goto(url);at(p,"home");p.wait_for_selector(".living-isles canvas")
    p.wait_for_timeout(1100)
    poll=lambda: p.eval_on_selector_all('.living-isles canvas', 'xs=>xs.map(x=>x.toDataURL())')
    layers=[]; shots=[];frame=[]; start=time.monotonic()
    for i in range(7):
        data=poll();assert len(data)==3 and all(d.startswith('data:image') for d in data)
        layers.append([hashlib.sha256(d.encode()).hexdigest() for d in data])
        frame.append(int(p.locator(".living-isles").get_attribute("data-frames")))
        if i in (0,6):
            shot=Image.open(io.BytesIO(p.screenshot())).convert("RGB")
            shots.append(shot.crop((55,213,342,536)))
        if i<6:p.wait_for_timeout(5070)
    total=time.monotonic()-start
    assert total>=30 and all(a<b for a,b in zip(frame,frame[1:])),(total,frame)
    assert all(len({h[i] for h in layers})==7 for i in range(3)),layers
    diff=ImageChops.difference(*shots).convert("L");pixels=sum(1 for v in diff.getdata() if v>=10)
    assert pixels>1400,pixels
    print(json.dumps({"offline_idle_seconds":round(total,2),"mount_frame_delta":frame[-1]-frame[0],"moving_layer_hash_count":[len({h[i] for h in layers}) for i in range(3)],"visible_pixels_changed_in_sample":pixels}),flush=True)
    click(p,"atlas");at(p,"atlas");click(p,"island:0");at(p,"levels")
    click(p,"level:1");at(p,"pre");click(p,"start");at(p,"game")
    p.wait_for_selector('#board canvas');p.wait_for_timeout(550)
    swipe(p,1,7,6,6);p.wait_for_timeout(800)
    assert state(p)['active'] is None or state(p)['active']['turn']==1
    p.wait_for_timeout(650)
    if p.locator("#app").get_attribute("data-page")=="game":
        click(p,"pause");click(p,"home");at(p,"home")
    else:
        click(p,"levels");click(p,"atlas");click(p,"home");at(p,"home")
    video=p.video
    ctx.close()
    if video:print("LIVING_VIDEO="+str(video.path()))
    b.close()
    b=pw.chromium.launch(executable_path=os.getenv("CHROME_BIN","/tmp/chromium"),args=['--no-sandbox','--disable-gpu','--single-process','--no-zygote','--disable-dev-shm-usage'])
    reduced=b.new_context(viewport={"width":390,"height":840},is_mobile=True,has_touch=True,reduced_motion="reduce")
    rp=reduced.new_page();rp.on("pageerror",lambda e:errors.append(str(e)))
    if url.startswith("file:"):reduced.set_offline(True)
    rp.goto(url);at(rp,"home");rp.wait_for_timeout(350)
    scene=rp.locator(".living-isles");assert scene.get_attribute("data-running")=="false"
    n=scene.get_attribute("data-frames");rp.wait_for_timeout(1000);assert scene.get_attribute("data-frames")==n
    click(rp,"settings");at(rp,"settings")
    rp.locator('#musicVolume').evaluate("el=>{el.value=35;el.dispatchEvent(new Event('input'));el.dispatchEvent(new Event('change'));}")
    rp.locator('#effectVolume').evaluate("el=>{el.value=50;el.dispatchEvent(new Event('input'));el.dispatchEvent(new Event('change'));}")
    rp.locator('#hapticStrength').evaluate("el=>{el.value=25;el.dispatchEvent(new Event('input'));el.dispatchEvent(new Event('change'));}")
    assert all(state(rp)['prefs'][k]==v for k,v in [('musicVolume',35),('effectVolume',50),('hapticStrength',25)])
    assert not errors,errors
    print("PASS: mobile transitions, offline touch swap, reduced motion still, independent audio/haptics settings.")
    b.close()
