from playwright.sync_api import sync_playwright
from pathlib import Path
import os
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ['DE_CHROMIUM'],args=['--no-sandbox','--disable-gpu'])
 for w in (320,390,768,1280):
  t=b.new_page(viewport={'width':w,'height':850})
  t.set_default_timeout(5000)
  errors=[]
  t.on('pageerror',lambda e:errors.append(str(e)))
  t.route('https://digital-elites.vercel.app/**',lambda r:r.fulfill(path='public/'+(r.request.url.split('/')[-1].split('?')[0] or 'index.html')))
  t.route('https://*.supabase.co/**',lambda r:r.abort())
  t.goto('https://digital-elites.vercel.app/')
  assert t.locator('.deCard').count()==1 and not t.locator('[name=password]').count()
  assert not t.locator('video,[data-cover]').count()
  for stage in ('all','detail'):
   if stage=='detail':t.click('[data-action="view:2"]')
   assert t.evaluate('document.documentElement.scrollWidth<=innerWidth'),(stage,w)
   t.wait_for_selector('img.deOriginal:visible')
   assert t.eval_on_selector('img.deOriginal','i=>i.naturalWidth===736&&i.naturalHeight===920&&getComputedStyle(i).objectFit==="contain"&&i.getBoundingClientRect().right<=innerWidth')
   if w==390:t.screenshot(path='tmp/'+stage+'.png',full_page=True)
  t.reload()
  t.click('[data-action=language]')
  assert 'TSh 25,000' in t.inner_text('.deDetail')
  t.click('[data-action="study:2"]')
  t.wait_for_selector('[name=email]')
  t.click('[data-action=start]')
  t.click('[data-action=communityInfo]')
  assert '2,000' in t.inner_text('.dePitch')
  t.click('[data-action=joinCommunity]')
  t.wait_for_selector('[name=email]')
  assert not errors,errors
  print('catalog PASS',w,flush=True)
  t.close()
