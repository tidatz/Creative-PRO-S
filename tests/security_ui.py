from playwright.sync_api import sync_playwright
import os
import json,base64,time
def enc(x):return base64.urlsafe_b64encode(json.dumps(x).encode()).decode().rstrip('=')
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ["DE_CHROMIUM"],args=['--no-sandbox','--disable-gpu'])
 for w in [390,320]:
  t=b.new_page(viewport={'width':w,'height':860},is_mobile=True)
  errors=[];t.on('pageerror',lambda e:errors.append(str(e)))
  t.route('https://creativepros.invalid/*',lambda r:r.fulfill(path='public/'+r.request.url.split('/')[-1]))
  t.on("dialog",lambda d:d.accept())
  seen=[]
  factor=dict(id="fa",factor_type="totp",status="verified",friendly_name="Digital Elites example")
  u=dict(id='u',email='asha@example.org',user_metadata={},factors=[])
  def session(aal):
   return dict(access_token=enc({"alg":"HS256"})+'.'+enc(dict(exp=int(time.time())+3600,aal=aal))+'.YWJj',refresh_token="fixture",token_type="bearer",expires_in=3600,user=u)
  def respond(r):
   url=r.request.url
   if '/rpc/' in url:
    op=r.request.post_data_json['op'];seen.append(op)
    if op in ('security','disconnect'):data=[dict(sid=str(i),device='Android',started='2026-12-22T12:30Z',seen='2026-12-24T02:10Z',here=i==0,valid=not i or op=='security') for i in range(2)]
    else:data=dict(me=dict(name='Asha',admin=False),sessions=[],payments=[],active=True)
   elif url.endswith('/user'):data=u
   elif url.endswith('/factors'):data=dict(id='fa',type='totp',totp=dict(qr_code='data:image/svg+xml,%3Csvg%3E%3C/svg%3E',secret='EXAMPLE'))
   elif url.endswith('/challenge'):data=dict(id='test')
   elif url.endswith('/verify'):u['factors']=[factor];data=session("aal2")
   elif '/token?' in url:data=session('aal1')
   else:seen.append(url.split('/')[-1].split('?')[0]);data={}
   r.fulfill(json=data,headers={'Access-Control-Allow-Origin':'*'})
  t.route('https://*.supabase.co/**',respond)
  t.set_default_timeout(16000)
  t.goto('https://creativepros.invalid/index.html')
  def click(k):t.locator('[data-action="'+k+'"]').first.click()
  def submit():t.locator('form button:not([type])').first.click()
  def login():
   t.wait_for_function("!document.querySelector('[aria-busy=true]') && document.querySelector('[name=password]')")
   t.fill('[name=email]',u['email']);t.fill('[name=password]','testpass')
   t.uncheck('[name=remember]');submit()
  assert not t.locator('.welcome').count()
  click("login")
  click('privacy');click('close');click('emailCheck')
  t.fill('[name=email]',u['email']);submit();t.locator('aside').wait_for()
  click('login');click("forgot");t.fill('[name=email]',u['email']);submit()
  t.locator('[name=password]').wait_for()
  t.fill('[name=email]',u['email']);t.fill('[name=password]','testpass');t.uncheck('[name=remember]');submit()
  t.locator('nav').wait_for()
  assert t.evaluate('Object.keys(sessionStorage).some(k=>k.endsWith("auth-token")) && !Object.keys(localStorage).some(k=>k.endsWith("auth-token"))')
  click('me');click('security');t.locator('.device').first.wait_for()
  if w==390:t.screenshot(path="security38.png")
  click('end:1');t.locator('[data-action="end:1"]').wait_for(state='detached')
  click('removeSelf');assert t.locator('[data-action=eraseSelf]').is_disabled();click('close')
  click('enable2');t.fill('[name=code]','123456');submit()
  t.locator('[data-action=disable2]').wait_for()
  click('language')
  if w==390:t.screenshot(path="securitysw38.png")
  click('me');click('logout');click('login');login()
  t.locator('[name=code]').wait_for();assert not t.locator('nav').count()
  t.fill('[name=code]','123456');submit();t.locator('nav').wait_for()
  assert not errors,errors
  print('PASS',w,seen,flush=True);t.close()
