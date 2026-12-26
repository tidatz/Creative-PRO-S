from playwright.sync_api import sync_playwright
import base64,json,time,os
def enc(v):return base64.urlsafe_b64encode(json.dumps(v).encode()).decode().rstrip('=')
user=dict(id='u',email='example@example.org',user_metadata={},factors=[])
token=enc(dict(alg='HS256'))+'.'+enc(dict(exp=int(time.time())+3500,aal='aal1'))+'.YWJj'
import subprocess
from contextlib import contextmanager
@contextmanager
def fixture():
 with subprocess.Popen(['node','courses.test.mjs'],env=dict(os.environ,DE_MARKET_UI='1'),
  stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True) as db:
  assert db.stdout.readline().strip()=='ready'
  try: yield db
  finally: db.stdin.close()
errors=[]
uploads=[]
progress=[]
video=subprocess.check_output(['ffmpeg','-loglevel','error','-f','lavfi','-i','testsrc2=size=160x90:rate=10','-t','8','-c:v','libvpx','-threads','1','-f','webm','pipe:1'])
def readable(who,file):
 db.stdin.write(json.dumps(dict(who=who,fn='can_read_fixture',data=dict(file=file)))+'\n')
 db.stdin.flush()
 return json.loads(db.stdout.readline())['value']
def login(who,action='login'):
 t=b.new_page(viewport={'width':360,'height':820})
 t.on('dialog',lambda d:d.accept())
 t.on('pageerror',lambda e:errors.append(str(e)))
 t.set_default_timeout(5000)
 actor=dict(user,id='00000000-0000-4000-8000-00000000000'+str(who))
 def api(route):
  r=route.request
  if '/token?' in r.url: result=dict(access_token=token,refresh_token='fixture',token_type='bearer',expires_in=3600,user=actor)
  elif '/user' in r.url:result=actor
  elif '/storage/v1/object/de-recordings/' in r.url and r.method=='POST':
   file=r.url.split('/')[-1]
   uploads.append(file)
   if len(uploads)==2:
    route.fulfill(status=400,json={'message':'Interrupted fixture'},headers={'Access-Control-Allow-Origin':'*'})
    return
   db.stdin.write(json.dumps(dict(who=who,fn='storage_fixture',data=dict(file=file,mime='video/webm' if file.endswith('.webm') else 'image/jpeg')))+'\n')
   db.stdin.flush()
   result=json.loads(db.stdout.readline())['value']
  elif '/storage/v1/object/sign/de-recordings/' in r.url:
   file=r.url.split('/')[-1].split('?')[0]
   assert readable(who,file)
   if r.method=='GET':
    route.fulfill(body=video,content_type='video/webm',headers={'Access-Control-Allow-Origin':'*','Accept-Ranges':'bytes'})
    return
   result={'signedURL':'/object/sign/de-recordings/'+file+'?token=fixture'}
  elif '/storage/v1/object/sign/' in r.url:result=[]
  elif '/rpc/' in r.url:
   fn=r.url.split('/rpc/')[1].split('?')[0]
   db.stdin.write(json.dumps(dict(who=who,fn=fn,**(r.post_data_json or {})))+'\n')
   db.stdin.flush()
   reply=json.loads(db.stdout.readline())
   if 'error' in reply: errors.append(reply['error'])
   result=reply.get('value')
   if (r.post_data_json or {}).get('op')=='progress' and result: progress.append(r.post_data_json['data']['seconds'])
  else:result={}
  route.fulfill(json=result,headers={'Access-Control-Allow-Origin':'*'})
 t.route('**/*',lambda r:r.abort())
 t.route('https://digital-elites.vercel.app/**',lambda r:r.fulfill(path='public/'+(r.request.url.split('/')[-1].split('?')[0] or 'index.html')))
 t.route('https://*.supabase.co/**',api)
 t.route('https://digital-elites.vercel.app/api/**',lambda r:r.fulfill(status=404,body=''))
 t.goto('https://digital-elites.vercel.app/')
 click(t,action)
 t.fill('[name=email]',user['email']);t.fill('[name=password]','example-pass');t.click('form button:not([type])')
 t.wait_for_selector('.workspaces')
 return t
def click(t,k):t.locator('[data-action="'+k+'"]').first.click()
def fits(t):assert t.evaluate('document.documentElement.scrollWidth <= innerWidth')
with fixture() as db,sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ['DE_CHROMIUM'],args=['--no-sandbox','--disable-gpu'])
 creator=login(2,'teach')
 creator.fill('[name=bio]','I teach programming')
 creator.click('form[data-op="market:apply"] button')
 creator.wait_for_selector('.marketBox strong')
 fits(creator)
 owner=login(1)
 click(owner,'space:admin')
 owner.locator('.marketBox summary').first.click()
 owner.locator('[data-action^="market:creator_review:"][data-action$="approved"]').click()
 owner.wait_for_selector('[data-action^="market:creator_review:"]',state='detached')
 creator.reload()
 creator.wait_for_selector('.marketStats')
 fits(creator)
 for space in ['student','home','saved','sessions','studio']:
  click(creator,'space:'+space)
  fits(creator)
 creator.locator('details.marketBox summary').first.click()
 form=creator.locator('form[data-op="market:submit"]')
 for k,v in dict(title='Open class',price='0',category='Design',description='Study design together',titles='First lesson').items():
  form.locator('[name='+k+']').fill(v)
 for name,ext,mime in [('art','jpg','image/jpeg'),('videos','webm','video/webm')]:
  form.locator('[name='+name+']').set_input_files(dict(name='test.'+ext,mimeType=mime,buffer=video if name=='videos' else b'fixture'))
 click(creator,'refresh')
 assert form.locator('[name=title]').input_value()=='Open class'
 form.locator('button').click()
 creator.wait_for_selector('form[data-op="market:submit"] [role=status]:has-text("faili zilizopakiwa"),form[data-op="market:submit"] [role=status]:has-text("Retry here")')
 form.locator('button').click()
 creator.get_by_text('Open class',exact=True).first.wait_for()
 assert len(uploads)==3 and uploads[1]==uploads[2] and uploads[0]!=uploads[1],uploads
 click(owner,'space:admin')
 approve=owner.locator('[data-action^="market:course_review:"][data-action$="approved"]')
 approve.wait_for(state='attached')
 if not approve.is_visible(): owner.locator('.marketBox summary').first.click()
 approve.click()
 approve.wait_for(state='detached')
 member=login(3)
 assert not member.locator('[data-action="space:admin"]').count()
 click(member,'space:home')
 fits(member)
 click(member,'communityCourses')
 member.wait_for_selector('[data-action=communityCourses].dark')
 assert not member.locator('.openCourse').count()
 click(member,'space:sessions')
 member.locator('.openCourse').filter(has_text='Open class').first.click()
 assert not readable(3,uploads[-1])
 member.locator('[data-action^="market:enroll:"]').click()
 member.wait_for_function("document.querySelector('.screenbox video')?.readyState >= 1")
 assert readable(3,uploads[-1])
 member.locator('.screenbox video').evaluate("v=>v.play()")
 member.wait_for_function("document.querySelector('.screenbox video').currentTime>1.1")
 with member.expect_response(lambda r:'/rpc/cp_app' in r.url and (r.request.post_data_json or {}).get('op')=='progress'):
  member.locator('.screenbox video').evaluate("v=>v.pause()")
 assert progress[-1]>=1
 for page,selector in [(creator,'.marketStats'),(member,'.screenbox video')]:
  page.route('**/release.json',lambda r:r.fulfill(json={'release':'b'*36}))
  click(page,'refresh')
  page.wait_for_url('**/?build='+'b'*36)
  page.wait_for_selector(selector)
 member.wait_for_function("document.querySelector('.screenbox video')?.currentTime >= 1")
 for page in (creator,owner,member):page.wait_for_load_state("networkidle")
 b.close()
 assert not errors,errors
 print('PASS Chromium + in-memory SQL, creator application, owner review, studio, workspace switch, member navigation draft protection, refresh restoration and interrupted upload recovery, catalog isolation, free course submission, review and enrollment, playback, progress and resume (fixture storage)')
