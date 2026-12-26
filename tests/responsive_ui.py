"""Responsive regression checks with a fictional member and mocked Supabase.
Run after building with fixture publishable key; no live account or data is used.
"""
import base64
import datetime as dt
import json
import os
from pathlib import Path
import time
from playwright.sync_api import sync_playwright

# Tiny synthetic, silent WebM fixture. No external media or account is used.
VIDEO = base64.b64decode("GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQJChYECGFOAZwEAAAAAAAKYEU2bdLpNu4tTq4QVSalmU6yBoU27i1OrhBZUrmtTrIHWTbuMU6uEElTDZ1OsggEjTbuMU6uEHFO7a1OsggKC7AEAAAAAAABZAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAVSalmsCrXsYMPQkBNgIxMYXZmNjEuNy4xMDNXQYxMYXZmNjEuNy4xMDNEiYhAlNgAAAAAABZUrmvIrgEAAAAAAAA/14EBc8WIzQVlTrj/EWmcgQAitZyDdW5kiIEAhoVWX1ZQOYOBASPjg4QJ7yGq4JCwgaC6gVqagQJVsIRVuYEBElTDZ0B/c3OfY8CAZ8iZRaOHRU5DT0RFUkSHjExhdmY2MS43LjEwM3Nz2mPAi2PFiM0FZU64/xFpZ8ilRaOHRU5DT0RFUkSHmExhdmM2MS4xOS4xMDEgbGlidnB4LXZwOWfIoUWjiERVUkFUSU9ORIeTMDA6MDA6MDEuMzM0MDAwMDAwAB9DtnVA1OeBAKOugQAAgIJJg0IACfAFlgA4JBwYSgAAMGAAAHi5//9+1j//wX//6cHP0uj+9S4sAKOVgQCnAIYAQJKcAFAAAAMgAABZ+Ybgo5WBAU0AhgBAkpwATuAAAyAAAFn5huCjlYEB9ACGAECSnABQAAADIAAAWfmG4KOVgQKbAIYAQJKcAE1AAAMgAABZ+Ybgo5WBA0EAhgBAkpwAUAAAAyAAAFn5huCjlYED6ACGAECSnABO4AADIAAAWfmG4KOVgQSPAIYAQJKcAFAAAAMgAABZ+YbgHFO7a5G7j7OBALeK94EB8YIBqPCBAw==")

def enc(value):
    return base64.urlsafe_b64encode(json.dumps(value).encode()).decode().rstrip("=")

def iso(hours):
    return (dt.datetime.now(dt.timezone.utc) + dt.timedelta(hours=hours)).isoformat()

def fixture(admin):
    user = dict(id="u", email="demo@example.org", user_metadata={}, factors=[])
    sessions = [
        dict(id=10, title="Live masterclass: Building practical products for digital entrepreneurs", starts=iso(27), replay=False, url="https://example.org/live"),
        dict(id=11, title="An extremely long lesson title for responsive card layout and accessibility", starts=iso(-25), replay=True, video="example/first.webm", series="Professional product design and development", part=1, instructor="Asha Mwangi"),
        dict(id=12, title="Lesson two: practical project work and review", starts=iso(-10), replay=True, video="example/second.webm", series="Professional product design and development", part=2, instructor="Asha Mwangi"),
        dict(id=13, title="Business strategy, customer discovery and building an excellent sustainable network", starts=iso(-40), replay=True, url="https://example.org/video", series="Founder skills", part=1),
        dict(id=14, title="Short introductory workshop", starts=iso(-20), replay=True, url="https://example.org/video2"),
    ]
    me = dict(id="u", name="Asha Example", admin=admin, expires=iso(120), owner=admin)
    members = [me] + [dict(id=str(n), name="Member " + str(n), expires=iso(120), admin=False) for n in range(1,4)]
    payments = [dict(member="u", name="Asha Example", ref="TEST-REFERENCE-2026", status="Imethibitishwa", sent=iso(-3), reviewed=iso(-2), method="T") for _ in range(4)]
    data = dict(me=me, sessions=sessions, active=True, members=members, payments=payments, viewing={})
    return user, data

def check_layout(page, label):
    result = page.evaluate("""() => {
      const width = document.documentElement.clientWidth;
      const issues = [];
      if (document.documentElement.scrollWidth > width + 1) issues.push('horizontal overflow');
      for (const card of document.querySelectorAll('.grid article,.panels article,.stats article,.study article,.security article')) {
        if (card.hidden || !card.getClientRects().length) continue;
        const r = card.getBoundingClientRect();
        if (r.left < -1 || r.right > width + 1 || card.scrollWidth > card.clientWidth + 2) issues.push(card.className || card.textContent.slice(0,50));
      }
      const cards = [...document.querySelectorAll('.grid article,.stats article,.panels > article')].filter(c => !c.hidden).map(c => c.getBoundingClientRect());
      for (let i=0;i<cards.length;i++) for(let j=i+1;j<cards.length;j++) {
        const a=cards[i], b=cards[j];
        if (Math.min(a.right,b.right)-Math.max(a.left,b.left)>1 && Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1) issues.push('overlapping cards');
      }
      return issues;
    }""")
    assert not result, (label, result)

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ["DE_CHROMIUM"], args=["--no-sandbox","--disable-gpu"])
    for width in [320, 390, 600, 768, 960, 1280]:
        for admin in [False, True]:
            user, data = fixture(admin)
            token = enc({"alg":"HS256"}) + "." + enc(dict(exp=int(time.time())+3600,aal="aal1")) + ".YWJj"
            session = dict(access_token=token, refresh_token="fixture", token_type="bearer", expires_in=3600, user=user)
            seen, errors = [], []
            page = browser.new_page(viewport={"width":width,"height":900}, is_mobile=width<600)
            page.set_default_timeout(12000)
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.add_init_script("localStorage.setItem('de:intro','seen')")
            def static(route):
                filepath = Path("public") / route.request.url.split("/")[-1].split("?")[0]
                route.fulfill(path=filepath) if filepath.is_file() else route.fulfill(status=404)
            def respond(route):
                url = route.request.url
                if "/rpc/" in url:
                    op = route.request.post_data_json["op"]
                    seen.append(op)
                    answer = [] if op=="security" else data
                elif "/token?" in url: answer = session
                elif url.endswith("/user"): answer = user
                elif "/object/sign/" in url and route.request.method == "POST":
                    answer = {"signedURL":"/object/sign/de-recordings/fixture.webm?token=fixture"}
                elif "/object/sign/" in url:
                    route.fulfill(body=VIDEO, content_type="video/webm", headers={"Access-Control-Allow-Origin":"*","Accept-Ranges":"bytes"})
                    return
                else: answer = {}
                route.fulfill(json=answer,headers={"Access-Control-Allow-Origin":"*"})
            page.route("https://creativepros.invalid/*",static)
            page.route("https://*.supabase.co/**",respond)
            page.route("https://digital-elites.vercel.app/api/payment", lambda r:r.fulfill(json={"status":"ready"},headers={"Access-Control-Allow-Origin":"*"}))
            page.goto("https://creativepros.invalid/index.html")
            page.click("[data-action=login]")
            def click(action): page.locator('[data-action="'+action+'"]').first.click()
            page.fill("[name=email]",user["email"])
            page.fill("[name=password]","fixture-pass")
            page.locator("form button:not([type])").first.click()
            page.locator("nav").wait_for()
            check_layout(page, (width,admin,"dashboard"))
            assert page.locator("h1").first.inner_text() in ("Courses","Kozi")
            assert page.locator(".grid article").count()>0
            if admin:
                click("admin")
                page.locator(".stats").wait_for()
                assert page.locator(".stats article").count()==3
                transfers=[]
                limits=[0]
                def payout(route):
                    payload=route.request.post_data_json
                    if payload['op'] in ['save','settings']:
                        if payload['op']=='save':
                            assert payload['revision']==len(limits)-1
                            limits.append(payload['limit'])
                        return route.fulfill(json=dict(limit=limits[-1],revision=len(limits)-1,remaining=limits[-1],mobile=True,bank=True))
                    if payload['op']=='send':
                        transfers.append(payload)
                    route.fulfill(json=[dict(request_id=x['id'],amount=x['amount'],channel=x['channel'],suffix='0000',ref='test_transfer',status='pending',created_at=iso(0)) for x in transfers])
                page.route("**/api/payout",payout)
                page.locator("summary",has_text="Payout").click()
                click("outList")
                page.fill("#outLedger [name=limit]","10000")
                assert not page.locator("form[data-op=outSend]").count()
                page.once("dialog",lambda dlg:dlg.accept())
                page.click("form[data-op=outSave] button")
                page.wait_for_selector("form[data-op=outSend]")
                assert limits==[0,10000]
                for field,value in [('name','Fixture'),('account','255700000000'),('amount','5000')]:
                    page.fill("#outLedger [name="+field+"]",value)
                check_layout(page,(width,"payout"))
                page.once("dialog",lambda dlg:dlg.dismiss())
                page.click("form[data-op=outSend] button")
                assert not transfers
                page.once("dialog",lambda dlg:dlg.accept())
                page.click("form[data-op=outSend] button")
                page.locator("#outLedger [data-action^=outCheck]").wait_for()
                assert len(transfers)==1 and transfers[0]['confirm']==transfers[0]['id']
                assert not page.locator("form[data-op=outSend]").count()
                page.locator("summary",has_text="Payout").click()
                if width in [390,960,1280] and os.environ.get("DE_SCREENSHOTS"):
                    page.screenshot(path=f"tmp/admin-{width}.png",full_page=True)
            click("home")
            page.locator(".panels").wait_for()
            assert page.locator("[data-countdown]").count() >= 1
            check_layout(page, (width,admin,"home"))
            if width in [390,960,1280] and not admin and os.environ.get("DE_SCREENSHOTS"):
                page.screenshot(path=f"tmp/home-{width}.png",full_page=True)
            click("sessions")
            click("replays")
            page.locator(".openCourse").first.wait_for()
            assert page.locator(".openCourse").count()==3
            check_layout(page, (width,admin,"courses"))
            click("lesson:11")
            page.locator("#playbackRate").wait_for()
            page.wait_for_function("document.querySelector('video')?.readyState >= 1")
            page.select_option("#playbackRate","1.5")
            assert page.locator("video").evaluate("(v) => v.playbackRate") == 1.5
            page.check("#playNext")
            assert page.evaluate("localStorage.getItem('de:playNext')") == "1"
            check_layout(page, (width,admin,"player"))
            if width in [390,960,1280] and not admin and os.environ.get("DE_SCREENSHOTS"):
                page.screenshot(path=f"tmp/player-{width}.png",full_page=True)
            # Play an actual short, silent fixture from the mocked private URL.
            # The last clip can finish and be re-rendered between Playwright polls.
            # Capture actual playing events before the first lesson starts.
            page.evaluate("""() => {
              window.playedLessons = [];
              document.addEventListener("playing", e => {
                if (e.target.matches(".screenbox video"))
                  window.playedLessons.push(document.querySelector(".study h1").textContent);
              }, true);
            }""")
            page.locator("video").evaluate("v => v.play()")
            page.wait_for_function("document.querySelector('.study h1')?.textContent.includes('Lesson two')")
            page.wait_for_function("document.querySelector('video')?.readyState >= 1")
            assert page.locator("video").evaluate("(v) => v.playbackRate") == 1.5
            page.wait_for_function("window.playedLessons.some(title => title.includes('Lesson two'))")
            if admin:
                click("admin")
                click("new")
                page.locator("#publish").wait_for()
                check_layout(page,(width,admin,"studio"))
                movie=page.locator('[name="movie"]').first
                page.locator('[name="url"]').first.fill("https://example.org/large-video")
                movie.set_input_files({"name":"wrong.txt","mimeType":"text/plain","buffer":b"wrong"})
                assert "50 MiB" in page.locator(".fileStatus.invalid").inner_text()
                assert page.locator('[name="url"]').first.input_value()=="https://example.org/large-video"
                movie.set_input_files({"name":"lesson.webm","mimeType":"video/webm","buffer":VIDEO})
                assert "Ready" in movie.locator("..").locator(".fileStatus").inner_text()
                assert page.locator('[name="url"]').first.input_value()==""
            click("pay")
            page.locator(".billing").wait_for()
            check_layout(page, (width,admin,"billing"))
            click("language")
            check_layout(page, (width,admin,"billing-sw"))
            click("home")
            check_layout(page, (width,admin,"home-sw"))
            page.locator(".panels").wait_for()
            page.wait_for_function("!document.querySelector('[aria-busy=true]')")
            if admin:
                data["me"]["admin"]=False
                data["me"]["owner"]=False
                page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
            elif width == 320:
                page.evaluate("Date.now=()=>new Date().getTime()+365*86400000")
            elif width == 390:
                page.evaluate("window.dispatchEvent(new Event('offline'))")
            else:
                page.route("https://*.supabase.co/rest/v1/rpc/cp_active",lambda r:r.fulfill(json=False,headers={"Access-Control-Allow-Origin":"*"}))
                page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
            page.wait_for_function("!document.querySelector('[data-kind=membership]') && document.body.innerText.includes('Huduma zimesitishwa')")
            assert not page.locator('a[href="https://example.org/live"],video,.stats').count()
            assert not errors, (width, admin, errors)
            print("PASS",width,"admin" if admin else "member",flush=True)
            page.close()
    browser.close()
