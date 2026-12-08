"""Run against a built export to exercise two independent online players."""
import json
import os
import socket
import subprocess
import tempfile
import time
from urllib.request import ProxyHandler, build_opener

from playwright.sync_api import sync_playwright

from browser import at, click, state, swipe


def open_guest(browser, url, name, errors):
    context = browser.new_context(viewport={"width": 360, "height": 740}, has_touch=True, is_mobile=True)
    page = context.new_page()
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(url)
    at(page, "home")
    for button in ["settings", "toggle:reduced", "home", "camp", "online", "connect"]:
        click(page, button)
    page.locator("#nick").fill(name)
    click(page, "guest")
    page.wait_for_selector('[data-a="crewView"]')
    return page


def submit_guardian(page):
    click(page, "crewplay")
    page.wait_for_selector("canvas")
    page.wait_for_timeout(250)
    active = state(page)["active"]
    assert active["event"] == "Crew expedition"
    script = "import {solve} from './src/content.ts';console.log(JSON.stringify(solve(" + json.dumps(active["l"]) + ").moves))"
    moves = json.loads(subprocess.check_output(["node", "--import", "tsx", "--input-type=module", "-e", script]))
    for a, b in moves:
        swipe(page, a, b, active["l"]["w"], active["l"]["h"])
    at(page, "submit")
    click(page, "send")
    at(page, "verified")


def main():
    with tempfile.TemporaryDirectory() as state_dir, sync_playwright() as pw:
        with socket.socket() as listener:
            listener.bind(("127.0.0.1", 0))
            port = listener.getsockname()[1]
        url = "http://127.0.0.1:" + str(port)
        server = subprocess.Popen(["node", "--import", "tsx", "server/http.ts"], env={
            **os.environ, "PORT": str(port), "DATABASE_PATH": state_dir + "/game.sqlite",
        })
        try:
            opener = build_opener(ProxyHandler({}))
            for _ in range(60):
                try:
                    with opener.open(url + "/api/health", timeout=.5) as response:
                        assert response.status == 200
                    break
                except OSError:
                    time.sleep(.1)
            else:
                raise RuntimeError("Game server never started")
            browser = pw.chromium.launch(
                executable_path=os.getenv("CHROME_BIN") or None,
                args=["--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage"],
            )
            errors = []
            first = open_guest(browser, url, "Ama QA", errors)
            other = open_guest(browser, url, "Kojo QA", errors)
            click(first, "crewView")
            first.locator("#crewname").fill("Lagoon Guard")
            click(first, "crewCreate")
            first.wait_for_selector('[data-a="crewplay"]')
            crew = first.evaluate("async () => (await (await fetch('/api/crew', {headers: {Authorization: 'Bearer '+sessionStorage.getItem('ri-token')}})).json()).crew")
            click(other, "crewView")
            other.locator("#crewcode").fill(crew["code"])
            click(other, "crewJoin")
            other.wait_for_selector('[data-a="crewplay"]')
            submit_guardian(first)
            submit_guardian(other)
            # Verify the resulting shared state and personal reward over the same API
            # that the UI reads; the simulator does not mutate browser saves or scores.
            cleared = other.evaluate("async () => (await (await fetch('/api/crew', {headers: {Authorization: 'Bearer '+sessionStorage.getItem('ri-token')}})).json()).crew")
            assert cleared["cleared"] and cleared["contributors"] == 2
            assert cleared["ownDamage"] > 0
            with first.expect_navigation():
                first.reload()
            at(first, "home")
            click(first, "camp")
            click(first, "online")
            click(first, "connect")
            first.wait_for_selector('[data-a="crewView"]')
            first.locator("details summary").click()
            click(first, "deleteonline")
            at(first, "deleteonline")
            click(first, "deleteaccount")
            first.wait_for_selector('[data-a="guest"]')
            assert first.evaluate("sessionStorage.getItem('ri-token')") is None
            assert state(first)["unlocked"] == 1
            assert not errors, errors
            browser.close()
            print("PASS: mobile online account, crew invite and join, two server-verified guardian replays, shared weekly clear, account deletion and retained local save.")
        finally:
            server.terminate()
            server.wait(timeout=6)


if __name__ == "__main__":
    main()
