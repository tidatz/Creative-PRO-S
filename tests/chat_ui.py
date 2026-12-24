"""Local fixtures. Two isolated browser contexts, actual WebRTC with synthetic capture."""
from playwright.sync_api import sync_playwright
import os, time, base64, json
from pathlib import Path
def enc(v):return base64.urlsafe_b64encode(json.dumps(v).encode()).decode().rstrip("=")
msg=[dict(id=1,sender="b",name="Amina",body="Tukutane saa ngapi?",sent="2026-12-24T12:00Z")]
peers={};signal={};errors=[];votes={};ops=[]
def respond(route):
    r=route.request;url=r.url
    user=dict(id="a",email="test@example.org",user_metadata={},factors=[])
    v={}
    if "/token?" in url:
        token=enc({"alg":"HS256"})+"."+enc({"exp":int(time.time())+3600,"aal":"aal1"})+".YWJj"
        v=dict(access_token=token,refresh_token="test",token_type="bearer",expires_in=3600,user=user)
    elif "/cp_messages" in url:v=msg[::-1]
    elif "/cp_app" in url:v=dict(me=dict(name="Juma",admin=False,expires="2099-01-01"),active=True,sessions=[],payments=[])
    elif "/de_chat" in url:
        op=r.post_data_json["op"];d=r.post_data_json["data"];p=d.get("peer");ops.append(op)
        if op=="join":peers[p]=dict(id=p,name="Juma")
        if op=="leave":peers.pop(p,None)
        if op=="signal":signal.setdefault(d["to"],{})[p]=d["payload"]
        v=dict(peers=list(peers.values()),signals=signal.get(p,{}))
        if op=="post":
            msg.append(dict(id=len(msg)+1,name="Juma",sender="a",sent="2026-12-24T12:01Z",reply_to=d.get("reply"),revision=0,**d))
            v=len(msg)
        if op=="vote":
            votes[d["id"]]={"counts":{str(d["choice"]):1},"mine":d["choice"]}
            msg[int(d["id"])-1]["revision"]+=1
        if op=="results":v=votes
    elif "/object/" in url:v={"Key":"fixture"}
    route.fulfill(json=v,headers={"Access-Control-Allow-Origin":"*"})
def page(w):
    t=b.new_page(viewport={"width":w,"height":850})
    t.on("pageerror",lambda e:errors.append(str(e)))
    t.set_default_timeout(12000)
    t.route("https://creativepros.invalid/*",lambda r:r.fulfill(path="public/"+r.request.url.split("/")[-1]))
    t.route("https://*.supabase.co/**",respond)
    t.route("https://digital-elites.vercel.app/api/turn",lambda r:r.fulfill(json={"iceServers":[]},headers={"Access-Control-Allow-Origin":"*"}))
    t.route_web_socket("**/*",lambda ws:None)
    t.add_init_script("localStorage.setItem('de:intro','seen')")
    t.goto("https://creativepros.invalid/index.html")
    t.fill("[name=email]","test@example.org");t.fill("[name=password]","testpass")
    t.locator("form button:not([type])").first.click()
    t.locator("nav [data-action=chat]").click()
    t.wait_for_selector("#msg-1")
    return t
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ["DE_CHROMIUM"],args=["--no-sandbox","--disable-gpu","--allow-loopback-in-peer-connection","--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream","--autoplay-policy=no-user-gesture-required"])
    a=page(390)
    def click(k):a.locator('[data-chat="'+k+'"]').first.click()
    click("reply:1");a.fill(".writeRow textarea","Saa nne asubuhi");click("send")
    a.wait_for_selector("#msg-2 .quoted")
    click("more");click("poll")
    a.fill("dialog input","Tuanze lini?");a.fill("dialog textarea","Leo\nKesho");a.click("#postPoll")
    click("vote:3:0");a.wait_for_selector('.vote[aria-pressed=true]')
    click("more")
    with a.expect_file_chooser() as chooser:click("file")
    chooser.value.set_files(dict(name="ratiba.pdf",mimeType="application/pdf",buffer=b"fixture"))
    click("send");a.wait_for_selector("#msg-4 .fileLink")
    print("PASS replies, poll, vote and attachment",flush=True)
    click("mic");a.wait_for_function("document.querySelector('.writeRow textarea').placeholder.includes('0:01')")
    click("mic");a.wait_for_selector("#pendingFile audio");click("send");a.wait_for_selector("#msg-5 .fileLink")
    print("PASS voice capture, preview and upload",flush=True)
    a.screenshot(path="tmp/community.png")
    for w in [320,390,600,960,1280]:
        a.set_viewport_size(dict(width=w,height=850))
        assert a.evaluate("document.documentElement.scrollWidth<=innerWidth && [...document.querySelectorAll('#community,.bubble,.writeRow')].every(n=>n.scrollWidth<=n.clientWidth+1)"),w
    click("video");a.wait_for_selector("#hang")
    c=page(390);c.wait_for_selector("#room [data-chat=phone]");c.click("#room [data-chat=phone]")
    c.wait_for_selector("#hang")
    try:
        c.wait_for_function("document.querySelectorAll('.participants>div').length===2")
        a.wait_for_function("document.querySelectorAll('.participants>div').length===2")
        if os.environ.get("DE_REQUIRE_MEDIA")=="1":
            for t in [a,c]:t.wait_for_function("document.querySelector('.participants div:nth-child(2) small')?.textContent.includes('Live')",timeout=30000)
            print("PASS peer-to-peer media connection")
        else:
            c.wait_for_function("document.querySelector('.participants div:nth-child(2) small')?.textContent.includes('Live') || document.querySelector('.participants div:nth-child(2) small')?.textContent.includes('No media route')",timeout=25000)
            print("Testing room controls only. Live media not asserted.")
        a.click("#mute");assert a.inner_text("#mute")=="Unmute"
        a.click("#camera");a.wait_for_function("document.querySelector('#camera').textContent==='Camera on'")
        if a.is_visible("#screen"):
            a.click("#screen");a.wait_for_function("document.querySelector('#screen').textContent==='Stop sharing'")
            a.click("#screen")
            print("PASS synthetic display capture")
        a.click("#hang");c.click("#hang")
        assert not errors,errors
        print("PASS group controls and cleanup; errors:",errors)
    finally: print(ops[-22:],errors, [v["sdp"].count("a=candidate") for dic in signal.values() for v in dic.values()],a.locator("#room").inner_text(), c.locator("#room").inner_text(),flush=True)
