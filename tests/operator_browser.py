"""Exercise actual localhost operator UI and game API with transient QA tokens."""
import hashlib
import json
import os
import socket
import subprocess
import tempfile
import time
from urllib.error import HTTPError
from urllib.request import ProxyHandler, build_opener

from playwright.sync_api import expect, sync_playwright


def request(opener, url, method="GET", data=None, token=None):
    import urllib.request
    headers = {"Content-Type": "application/json"} if data is not None else {}
    if token:
        headers["Authorization"] = "Bearer " + token
    req = urllib.request.Request(url, method=method, headers=headers,
                                 data=json.dumps(data).encode() if data is not None else None)
    try:
        with opener.open(req, timeout=3) as response:
            return response.status, json.loads(response.read())
    except HTTPError as response:
        return response.code, json.loads(response.read())


def unlock(page, token, expected_role):
    page.get_by_label("Operator token").fill(token)
    page.get_by_role("button", name="Unlock console").click()
    expect(page.locator("#identity")).to_contain_text(expected_role)
    page.locator("#stats dd").first.wait_for()
    assert page.get_by_label("Operator token").input_value() == ""
    cdp = page.context.new_cdp_session(page)
    cdp.send("DOMStorage.enable")
    base = page.url.removesuffix("/operator")
    for local in (True, False):
        result = cdp.send("DOMStorage.getDOMStorageItems", {"storageId":{"securityOrigin":base,"isLocalStorage":local}})
        assert not result["entries"]
    cdp.detach()


def main():
    roles = ("viewer", "editor", "owner")
    tokens = {role: "rla_" + letter * 43 for role, letter in zip(roles, "ABC")}
    settings = [{"name": role + "-qa", "role": role, "sha256": hashlib.sha256(token.encode()).hexdigest()}
                for role, token in tokens.items()]
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        port = listener.getsockname()[1]
    url = "http://127.0.0.1:" + str(port)
    opener = build_opener(ProxyHandler({}))
    with tempfile.TemporaryDirectory() as d, sync_playwright() as pw:
        server = subprocess.Popen(["node", "--import", "tsx", "server/http.ts"], env={
            **os.environ,"PORT": str(port),"BIND_HOST": "127.0.0.1",
            "DATABASE_PATH": d+"/game.sqlite","RELIC_ADMIN_ACCOUNTS": json.dumps(settings),
        })
        try:
            for _ in range(40):
                try:
                    assert request(opener,url+"/api/health") == (200,{"version":2})
                    break
                except OSError:
                    time.sleep(.1)
            else:
                raise AssertionError("Server did not start.")
            browser = pw.chromium.launch(executable_path=os.getenv("CHROME_BIN") or None,
                args=["--no-sandbox","--disable-gpu","--disable-dev-shm-usage"])
            p = browser.new_page(viewport={"width": 800, "height": 650})
            errors=[]
            p.on("pageerror", lambda error: errors.append(str(error)))
            response=p.goto(url+"/operator")
            assert response and response.status==200 and response.headers.get("cache-control")=="no-store"
            assert "frame-ancestors 'none'" in response.headers.get("content-security-policy","")
            assert p.get_by_role("heading", name="Expedition control").is_visible()
            assert request(opener,url+"/operator/api/stats")[0]==401
            unlock(p,tokens["viewer"],"viewer")
            assert not p.get_by_role("button",name="Save announcement").is_visible()
            assert not p.get_by_role("heading",name="Level drafts").is_visible()
            assert not p.get_by_role("heading",name="Operator audit").is_visible()
            p.get_by_role("button",name="Lock console").click()
            unlock(p,tokens["editor"],"editor")
            p.get_by_label("Title").fill("Voyage bulletin")
            p.get_by_label("Message").fill("Bring a lantern to Friday’s expedition.")
            p.get_by_label("Publish announcement").check()
            p.get_by_role("button",name="Save announcement").click()
            expect(p.locator("#status")).to_have_text("Announcement saved.")
            status,note=request(opener,url+"/api/announcements")
            assert status==200 and note["announcement"]["title"]=="Voyage bulletin"
            assert "Bring a lantern" in note["announcement"]["body"]
            draft=subprocess.check_output(["node","--import","tsx","--input-type=module","-e",
                'import {makeWorkshop} from "./src/interactive-extras.ts";console.log(JSON.stringify(makeWorkshop()));']).decode()
            p.get_by_label("Draft ID").fill("route-proof")
            p.get_by_label("Workshop JSON").fill(draft)
            p.get_by_role("button",name="Validate and save draft").click()
            expect(p.locator("#status")).to_contain_text("Validated level draft saved")
            assert p.get_by_role("button",name="route-proof · r1").is_visible()
            p.get_by_role("button",name="Lock console").click()
            unlock(p,tokens["owner"],"owner")
            p.get_by_role("button",name="Pause New weekly tournaments").click()
            p.get_by_role("button",name="Enable New weekly tournaments").wait_for()
            expect(p.locator("#status")).to_have_text("Feature switch saved.")
            _,guest=request(opener,url+"/api/guest","POST",{"name":"Test Crew","region":"GH"})
            assert request(opener,url+"/api/attempts","POST",{},guest["token"])[0]==503
            audit=p.locator("#audit").inner_text()
            assert "toggle-feature" in audit and "create-level-draft" in audit and "publish-announcement" in audit
            assert "rla_" not in audit
            p.get_by_role("button",name="Enable New weekly tournaments").click()
            p.get_by_role("button",name="Pause New weekly tournaments").wait_for()
            assert request(opener,url+"/api/attempts","POST",{},guest["token"])[0]==200
            p.reload()
            assert p.get_by_label("Operator token").is_visible()
            assert not errors,errors
            browser.close()
            print("PASS: local protected operator UI, viewer/editor/owner permissions, public announcement, validated draft, owner flag enforced in real game API, audit history, no stored credentials")
        finally:
            server.terminate()
            server.wait(timeout=6)


if __name__ == "__main__":
    main()
