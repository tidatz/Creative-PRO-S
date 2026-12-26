import os
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ['DE_CHROMIUM'],args=['--no-sandbox','--disable-gpu'])
 t=b.new_page()
 t.route('https://digital-elites.vercel.app/**',lambda r:r.fulfill(path='public/'+(r.request.url.split('/')[-1] or 'index.html')))
 t.route('https://*.supabase.co/**',lambda r:r.abort())
 t.goto('https://digital-elites.vercel.app/')
 t.wait_for_selector('.deCard img:visible')
 for n in (1,11):
  if n>1:
   t.evaluate("""()=>{const card=document.querySelector('.deCard');for(let i=1;i<11;i++){
    const copy=card.cloneNode(true);copy.querySelector('h2').textContent='Darasa '+i+' '+ 'A'.repeat(35);card.parentNode.append(copy)}}""")
  for w,k in [(320,1),(360,2),(390,2),(600,2),(768,3),(1024,4),(1280,5)]:
   t.set_viewport_size({'width':w,'height':820})
   assert t.evaluate("""k=>{
    const cards=[...document.querySelectorAll('.deCard')],grid=cards[0].parentElement;
    return getComputedStyle(grid).gridTemplateColumns.split(' ').length===k &&
     document.documentElement.scrollWidth<=innerWidth &&
     cards.every(c=>{const i=c.querySelector('img'),r=i.getBoundingClientRect();
      return c.scrollWidth<=c.clientWidth+1 && c.offsetWidth<=grid.clientWidth/k+1 &&
       Math.abs(r.width/r.height-.8)<.02 && getComputedStyle(i).objectFit==='contain'})
   }""",k),(n,w)
  print('PASS grid',n,flush=True)
 b.close()
