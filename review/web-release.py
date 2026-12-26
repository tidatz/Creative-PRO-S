"""Assemble RC8 web-only release. Pass a verified copy of the RC7 source as argument."""
from pathlib import Path
import shutil,sys
base=Path(sys.argv[1])
out=Path('tmp/web-release')
out.mkdir(parents=True,exist_ok=True)
for f in ['build.mjs','room.js','language.js','community.js','call-check.js','welcome.js','extras.js','terms.js','package.json','package-lock.json','vercel.json','glyph.json','review/preview.mjs','tests/catalog.py','tests/chat_ui.py','tests/security_ui.py']:
 if not Path(f).is_file(): continue
 (out/f).parent.mkdir(exist_ok=True)
 shutil.copyfile(f,out/f)
shutil.copytree('public',out/'public',dirs_exist_ok=True,ignore=shutil.ignore_patterns('*.js','release.json'))
(out/'api').mkdir(exist_ok=True)
for f in ['api/payment.js','api/turn.js']:
 shutil.copyfile(base/f,out/f)
(out/'tmp').mkdir(exist_ok=True)
def sub(s,start,end,text):
 i=s.index(start)
 return s[:i]+text+s[s.index(end,i):]
s=Path('client.js').read_text()
old=(base/'client.js').read_text()
s=sub(s,'function pricing(s)','function details()', '''function pricing(s){
 return s.id===2 && !state.active ? '<p class="deCost">'+tr("Lifetime access · TSh 25,000 · sales not open yet","Bila kikomo · TSh 25,000 · mauzo bado hayajaanza")+'</p>' : "";
}
function checkout(s){
 return "<p>"+tr("This lesson is locked. Separate course purchases are not yet available.","Somo limefungwa. Ununuzi wa kozi pekee bado haujafunguliwa.")+"</p>"+btn("courseBack",tr("All courses","Kozi zote"));
}
''')
s=s.replace('${courseHistory()}','').replace('payoutPanel() + productSettings() + courseHistory(true) + ','')
s=sub(s,'  if(k==="outList"','  if (k === "charge"','')
s=sub(s,'async function reconcile()', 'const endpoint = native',old[old.index('async function reconcile()'):old.index('const endpoint = native')])
s=sub(s,'    if (screen==="welcome" && !PUBLIC_URL.includes','    render();\n  }\n}\nboot();','')
s=s[:s.index('function payoutOwner()')]
s=s.replace('||k.startsWith("buy:")','').replace('if(k==="retryCatalog")return boot();','')
(out/'client.js').write_text(s)
c=Path('catalog.js').read_text()
c=sub(c,'${selected.price?btn','</div></section>','')
c=c.replace('Pay once for lifetime access. Already purchased? Sign in to study.','Lifetime purchases are not open yet. Sign in if you already have access.').replace('Lipa mara moja, soma bila kikomo. Umeshanunua? Ingia usome.','Mauzo ya kozi ya kusoma bila kikomo bado hayajaanza. Kama una ruhusa, ingia usome.').replace('Start learning','Sign in to study').replace('Anza kusoma','Ingia usome')
c=c.replace('Paid courses are separate.','This is a membership fee.').replace('Kozi zenye bei zinauzwa kando.','Hii ni ada ya uanachama.').replace('${price(c)}</strong>', '${price(c)}</strong><small>${tr("Lifetime purchase coming soon","Ununuzi wa kudumu unakuja")}</small>')
(out/'catalog.js').write_text(c)
test=Path('tests/responsive_ui.py').read_text()
test=sub(test,'                transfers=[]','                if width in [390,960,1280]', '                assert not page.locator("#outLedger").count()\n')
(out/'tests/responsive_ui.py').write_text(test)
