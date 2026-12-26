from playwright.sync_api import sync_playwright
import base64,json,time,os
def enc(v):return base64.urlsafe_b64encode(json.dumps(v).encode()).decode().rstrip('=')
user=dict(id='u',email='example@example.org',user_metadata={},factors=[])
token=enc(dict(alg='HS256'))+'.'+enc(dict(exp=int(time.time())+3500,aal='aal1'))+'.YWJj'
calls=[]
def api(route):
 r=route.request
 if '/token?' in r.url: result=dict(access_token=token,refresh_token='fixture',token_type='bearer',expires_in=3600,user=user)
 elif '/user' in r.url:result=user
 elif '/rpc/cp_app' in r.url:
  purchased=bool(os.getenv("DE_ACTIVE"))
  item=dict(id=2,title='AI AGENT',series='VIBE CODING',part=1,replay=True,starts='2026-01-01T12:00Z')
  if purchased:item['url']='https://example.org/authorized'
  orders=[] if not calls else [dict(member='u',ref='tx_course',amount=25000,status='Imethibitishwa' if purchased else 'Inasubiri')]
  result=dict(me=dict(id='u',name='Asha',admin=False),active=purchased,sessions=[item],orders=orders,payments=[],viewing={})
 elif '/api/payment?course=1' in r.url:
  calls.append(r.post_data_json)
  result=dict(status='Inasubiri' if len(calls)==1 else 'Imethibitishwa')
 else:result={}
 route.fulfill(json=result,headers={'Access-Control-Allow-Origin':'*'})
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ['DE_CHROMIUM'],args=['--no-sandbox','--disable-gpu'])
 t=b.new_page(viewport={'width':360,'height':820})
 t.on('dialog',lambda d:d.accept())
 errors=[]
 t.on('pageerror',lambda e:errors.append(str(e)))
 t.set_default_timeout(5000)
 t.route('https://digital-elites.vercel.app/**',lambda r:r.fulfill(path='public/'+(r.request.url.split('/')[-1].split('?')[0] or 'index.html')))
 t.route('https://*.supabase.co/**',api)
 t.route('https://digital-elites.vercel.app/api/**',api)
 t.goto('https://digital-elites.vercel.app/?course=2')
 t.click('[data-action="study:2"]')
 t.fill('[name=email]',user['email']);t.fill('[name=password]','example-pass');t.click('form button:not([type])')
 t.locator(".study h1").wait_for()
 assert not t.locator(".deBuy,[data-action^='buy:'],[data-action='courseBuy']").count()
 assert not calls and not errors
 assert bool(t.locator("[href*=authorized]").count())==bool(os.getenv("DE_ACTIVE"))
 print("PASS existing direct access",bool(os.getenv("DE_ACTIVE")))
