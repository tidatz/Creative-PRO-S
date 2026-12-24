from playwright.sync_api import sync_playwright
import os
import json,base64,time
def enc(x):return base64.urlsafe_b64encode(json.dumps(x).encode()).decode().rstrip('=')
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ["DE_CHROMIUM"],args=['--no-sandbox','--disable-gpu'])
 for w,admin in [(390,False),(390,True),(320,False),(320,True)]:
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
    else:data=dict(me=dict(name='Asha Said',admin=admin),sessions=[],members=[dict(name='Asha',id='u')],payments=[order],active=admin or order['status']=='Imethibitishwa')
   elif url.endswith('/user'):data=u
   elif url.endswith('/factors'):data=dict(id='fa',type='totp',totp=dict(qr_code='data:image/svg+xml,%3Csvg%3E%3C/svg%3E',secret='EXAMPLE'))
   elif url.endswith('/challenge'):data=dict(id='test')
   elif url.endswith('/verify'):u['factors']=[factor];data=session("aal2")
   elif '/token?' in url:data=session('aal1')
   else:seen.append(url.split('/')[-1].split('?')[0]);data={}
   r.fulfill(json=data,headers={'Access-Control-Allow-Origin':'*'})
  t.route('https://*.supabase.co/**',respond)
  t.set_default_timeout(5000)
  t.goto('https://creativepros.invalid/index.html')
  def click(k):t.locator('[data-action="'+k+'"]').first.click()
  def submit():t.locator('form button:not([type])').first.click()
  def login():
   click("login");t.fill('[name=email]',u['email']);t.fill('[name=password]','testpass')
   t.uncheck('[name=remember]');submit()
  order=dict(id='1',member='u',name='Asha',status='Inasubiri',ref='fixture123',sent='2026-12-24T03:20:00Z',method='Snippe')
  posted=[]
  def service(r):
   if r.request.method=='POST':
    posted.append(r.request.post_data_json)
    order['status']='Imekataliwa' if 'ref' in posted[-1] else 'Imethibitishwa'
   r.fulfill(json=dict(status=order['status'] if posted else 'ready'),headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type'})
  t.route('https://digital-elites.vercel.app/api/payment',service)
  login()
  t.locator('.stats' if admin else '.passcard').first.wait_for()
  def snap(name):
   assert t.evaluate('document.documentElement.scrollWidth<=innerWidth'),name
   if w==390:t.screenshot(path=name+'382.png')
  snap('admin' if admin else 'member')
  if not admin:
   click('pay')
   t.locator('[data-action=check]').first.wait_for()
   t.locator('[name=phone]').wait_for()
   assert posted==[dict(ref='fixture123')],posted
   assert 'Retry payment' in t.inner_text('body')
   snap('pay')
   t.fill('[name=phone]','123');t.locator('.checkout button').click()
   assert t.locator('.payError').is_visible() and len(posted)==1
   t.fill('[name=phone]','+255 712 345 678');t.locator('.checkout button').click()
   t.locator('.paid').wait_for()
   assert posted[-1]==dict(first='Asha',last='Said',phone='255712345678') and len(posted)==2
  assert not errors,errors
  print('PASS',w,admin,flush=True)
  t.close()
