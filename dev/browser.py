"""Clicks through the whole site in a real browser. Run: python3 dev/browser.py"""
import subprocess, time, os, sys, re
from playwright.sync_api import sync_playwright
root=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); out=os.environ.get('SHOTS','/tmp/shots'); os.makedirs(out,exist_ok=True)
def serve(env,port): return subprocess.Popen(['node',f'{root}/dev/server.mjs',env],env={**os.environ,'PORT':str(port)},stdout=subprocess.DEVNULL)
procs=[serve('live',8091),serve('test',8092)]; time.sleep(1.2); L='http://localhost:8091'; bad=[]
def ok(name,cond): print('ok  ' if cond else 'FAIL',name); cond or bad.append(name)
try:
  with sync_playwright() as p:
    b=p.chromium.launch()
    def ctx(w,h=844,when='2027-01-05T12:00:00+05:30'):
        c=b.new_context(viewport={'width':w,'height':h},timezone_id='Europe/London'); c.route(re.compile('googleapis|gstatic|ytimg|youtube'),lambda r:r.abort()); g=c.new_page(); g.clock.set_fixed_time(when); g.errs=[]; g.on('pageerror',lambda e:g.errs.append(str(e))); g.on('console',lambda m:'Content Security' in m.text and g.errs.append(m.text)); return g
    g=ctx(390); g.goto(L); g.wait_for_selector('.show')
    bar=lambda g:[x.strip() for x in g.locator('nav.menu > .item > .pill').all_inner_texts()]
    ok('phone menu: three and ☰',bar(g)==['হোম','নাট্যপঞ্জি','টিকিট','']); g.screenshot(path=out+'/home-phone.png',full_page=True)
    g.click('[data-open=more]'); ok('☰ holds the other six',g.locator('.panel > .item').count()==6); g.screenshot(path=out+'/menu-phone.png')
    g.click('.panel [data-open]'); ok('gallery years open inside ☰',g.locator('.panel .drop:not([hidden]) a').count()==4); g.click('.panel .drop a >> nth=1'); ok('gallery year opens',g.url.endswith('/gallery/2026') and '২০২৬' in g.inner_text('#page h2'))
    g.click('[data-open="1"]'); g.click('.drop:not([hidden]) a >> nth=0'); ok('archive year opens',g.locator('.line-item').count()==7)
    g.click('[data-lang]'); ok('English',g.inner_text('h1')=='Festival archive' and bar(g)[:3]==['Home','Archive','Tickets']); g.reload(); g.wait_for_selector('h1'); ok('language remembered',g.inner_text('h1')=='Festival archive')
    g.goto(L+'/show/binodini-opera'); g.wait_for_selector('h1'); ok('Shyampur time shown abroad','5:30 pm' in g.inner_text('.facts')); g.click('[data-showform]'); g.fill('[name=name]','<b>Rita</b>'); g.fill('[name=phone]','12'); g.click('form .btn'); g.wait_for_selector('.error:not([hidden])'); ok('bad phone explained','10-digit' in g.inner_text('.error'))
    g.fill('[name=phone]','98765 43210'); g.screenshot(path=out+'/show-phone.png',full_page=True); g.click('form .btn'); g.wait_for_selector('.notice'); ok('request sent','Thank you' in g.inner_text('.notice'))
    g.goto(L+'/support'); g.click('[data-kind=sponsor]'); g.fill('[name=name]','S'); g.fill('[name=phone]','9876543211'); g.fill('[name=message]','hello'); g.click('form .btn.full'); g.wait_for_selector('.notice'); ok('offer sent',True)
    for x in ['','archive','tickets','gallery','journey','vision','team','support','contact','login','privacy','terms','nope','show/inochi']:
        for w in (320,390,820,1280):
            g.set_viewport_size({'width':w,'height':800}); g.goto(f'{L}/{x}'); g.wait_for_selector('#page h1'); wide=g.evaluate('document.documentElement.scrollWidth'); 
            if wide>w: ok(f'/{x} fits {w} (is {wide})',False)
    for x in ['login','tickets','support']:
        g.set_viewport_size({'width':1280,'height':900}); g.goto(f'{L}/{x}'); g.wait_for_selector('form'); tall=g.evaluate('''[...document.querySelectorAll('form .field')].filter(f=>f.offsetHeight&&!f.querySelector('textarea')&&f.offsetHeight>130).length'''); ok(f'/{x} form has no big gaps',tall==0)
        g.screenshot(path=f'{out}/form-{x}.png')
    ok('no sideways scrolling anywhere',not any('fits' in x for x in bad)); g.goto(L+'/privacy'); g.wait_for_selector('#page h2'); ok('privacy page',g.locator('#page h2').count()==9 and g.locator('footer a[href="/terms"]').count()==1); g.set_viewport_size({'width':390,'height':844}); g.screenshot(path=out+'/privacy-phone.png')
    seen={}
    for w in (600,700,820,1000,1280):
        g.set_viewport_size({'width':w,'height':800}); g.goto(L); g.wait_for_selector('nav.menu .pill'); g.wait_for_timeout(120); seen[w]=len([x for x in bar(g) if x]); n=g.locator('nav.menu').bounding_box(); last=g.locator('nav.menu > .item').last.bounding_box(); ok(f'menu at {w}: {seen[w]} shown, inside the bar',last['x']+last['width']<=n['x']+n['width']+1)
    ok('wider shows more',list(seen.values())==sorted(seen.values()) and seen[1280]>seen[600]); g.set_viewport_size({'width':620,'height':800}); g.wait_for_timeout(200); ok('menu adapts when resized',len([x for x in bar(g) if x])<=seen[700])
    d=ctx(1280,900); d.goto(L); d.wait_for_selector('.show'); d.screenshot(path=out+'/home-computer.png',full_page=True); d.set_viewport_size({'width':700,'height':900}); d.wait_for_timeout(200); d.click('[data-open=more]'); d.screenshot(path=out+'/menu-tablet.png')
    late=ctx(390,when='2027-01-11T17:31:00+05:30'); late.goto(L+'/show/binodini-opera'); late.wait_for_selector('.notice'); ok('button gone after start time',late.locator('[data-showform]').count()==0)
    # admin
    a=ctx(1280,900); a.on('dialog',lambda x:x.accept()); a.goto(L+'/admin'); a.wait_for_selector('[data-form=login]'); a.fill('[name=email]','admin@example.com'); a.fill('[name=password]','short'); a.click('form .btn.full'); a.wait_for_selector('.error:not([hidden])'); ok('wrong password refused',True)
    a.fill('[name=password]','longenough1'); a.click('form .btn.full'); a.wait_for_selector('.switches'); a.screenshot(path=out+'/admin-overview.png',full_page=True); done=lambda t:(a.wait_for_function('t=>document.querySelector("#toast").textContent.includes(t)',arg=t),a.evaluate('document.querySelector("#toast").textContent=""'))
    tab=lambda t:(a.click(f'.side a[href="/admin/{t}"]'),a.wait_for_selector(f'.side a[href="/admin/{t}"][aria-current]'))
    a.click('[data-switch=requestsOpen]'); done('Turned off'); g.goto(L+'/show/inochi'); g.wait_for_selector('.notice'); ok('switch closes requests everywhere','বন্ধ' in g.inner_text('.notice') or 'closed' in g.inner_text('.notice')); a.click('[data-switch=requestsOpen]'); done('Turned on')
    a.click('[data-switch=testSite]'); done('Turned off'); ok('test site switch',a.get_attribute('[data-switch=testSite]','aria-checked')=='false')
    tab('requests'); a.wait_for_selector('[data-seat]'); ok('names cannot carry code','<b>Rita</b>' in a.inner_text('#work')); a.fill('[data-seat]','B-12'); a.select_option('[data-status]','confirmed'); done('Saved'); tab('overview'); tab('requests'); a.wait_for_selector('[data-seat]'); ok('seat and status kept',a.input_value('[data-seat]')=='B-12' and a.input_value('[data-status]')=='confirmed'); a.screenshot(path=out+'/admin-requests.png')
    tab('programmes'); a.wait_for_selector('[data-save=year]'); a.fill('[data-save=year] [name=year]','2028'); a.click('[data-save=year] .btn'); done('created'); ok('new year chosen',a.input_value('[data-pickyear]')=='2028')
    f='[data-save=show] '; a.set_input_files(f+'input[type=file]',root+'/site/assets/posters/inochi.jpg'); done('Photo ready'); a.fill(f+'[name=titleBn]','নতুন নাটক'); a.fill(f+'[name=titleEn]','New play'); a.fill(f+'[name=startsAt]','2028-01-08T18:00'); a.fill(f+'[name=trailer]','https://youtu.be/abcdefghijk'); a.select_option(f+'[data-k=type]','kids'); a.fill(f+'[data-k=price]','50'); a.fill(f+'[data-k=seats]','30'); a.click(f+'[data-act=addPrice]'); a.screenshot(path=out+'/admin-programmes.png',full_page=True); a.click(f+'.btn:not(.line)'); done('published')
    g.goto(L+'/show/new-play'); g.wait_for_selector('h1'); ok('new show is live with price, poster, trailer','50' in g.inner_text('.price') and g.locator('.poster').evaluate('i=>i.naturalWidth')>0 and g.locator('[data-video]').count()==1); g.goto(L); g.wait_for_selector('.show'); ok('home moved to 2028','2028' in g.inner_text('h1'))
    a.click('[data-act=editShow]'); a.wait_for_selector('#edit h2:has-text("Edit")'); a.fill(f+'[name=startsAt]','2028-01-09T18:00'); a.click(f+'.btn:not(.line)'); done('published'); g.reload(); g.wait_for_selector('.show'); ok('edit works','9 January' in g.inner_text('.day')); a.click('[data-act=removeShow]'); done('Removed')
    tab('team'); a.wait_for_selector('[data-save=post]'); a.fill('[data-save=post] [name=nameBn]','মঞ্চ অধ্যক্ষ'); a.fill('[data-save=post] [name=nameEn]','Stage manager'); a.click('[data-save=post] .btn'); done('Post added'); a.set_input_files('[data-save=member] input[type=file]',root+'/site/assets/sponsor.jpg'); done('Photo ready'); a.fill('[data-save=member] [name=nameBn]','ক'); a.fill('[data-save=member] [name=nameEn]','K'); a.select_option('[data-save=member] select',index=6); a.screenshot(path=out+'/admin-team.png',full_page=True); a.click('[data-save=member] .btn:not(.line)'); done('Saved'); g.goto(L+'/team'); g.wait_for_selector('.team'); ok('team shows new post','Stage manager' in g.inner_text('.team'))
    tab('pages'); a.wait_for_selector('[data-save=page]'); a.fill('[name=phone]','9876500000'); a.fill('[name=whatsapp]','9876500000'); a.screenshot(path=out+'/admin-pages.png',full_page=True); a.click('[data-save=page] .btn'); done('Published'); g.goto(L+'/contact'); g.wait_for_selector('a[href^=tel]'); ok('contact updated',g.locator('a[href="https://wa.me/919876500000"]').count()==1)
    for k in ['support','about','vision','home','terms','privacy']: a.click(f'[data-act=page][data-id={k}]'); a.wait_for_selector(f'[data-save=page][data-id={k}]')
    a.fill('[name=bodyEn]','## Hi\nThere'); a.click('[data-save=page] .btn'); done('Published'); g.goto(L+'/privacy'); g.wait_for_selector('h2'); ok('privacy text editable',g.inner_text('#page h2')=='Hi')
    tab('gallery'); a.wait_for_selector('[data-gallery]',state='attached'); a.set_input_files('[data-gallery]',[root+'/site/assets/posters/inochi.jpg',root+'/site/assets/posters/aranyak.jpg']); done('Photos added'); a.fill('[name=captionBn] >> nth=0','মঞ্চ'); a.click('[data-save=caption] .btn >> nth=0'); done('Saved'); ok('photos added',a.locator('[data-save=caption]').count()==2)
    tab('offers'); a.wait_for_selector('[data-act=called]'); a.click('[data-act=called]'); a.wait_for_selector('text=Called'); ok('offer marked',True)
    a.set_viewport_size({'width':390,'height':844}); wide=0
    for k in ['overview','programmes','gallery','team','pages','requests','offers']: tab(k); a.wait_for_timeout(150); wide=max(wide,a.evaluate('document.documentElement.scrollWidth'))
    ok(f'admin fits a phone ({wide})',wide<=390); a.click('[data-act=signOut]'); a.wait_for_selector('.hero'); a.goto(L+'/admin'); a.wait_for_selector('[data-form=login]'); ok('logged out',True)
    t=ctx(390); T='http://localhost:8092'; t.goto(T+'/'); t.wait_for_selector('.hero'); ok('test site home opens without login',t.locator('nav.menu').count()>0 and t.is_visible('#ribbon'))
    for x in ['archive','tickets','gallery','journey','vision','team','support','contact','privacy','terms']: t.goto(f'{T}/{x}'); t.wait_for_selector('main h1'); ok(f'test site /{x} needs no login',t.locator('[data-form=login]').count()==0)
    t.goto(T+'/admin'); t.wait_for_selector('[data-form=login]'); ok('test site admin still needs login',True); t.fill('[name=email]','admin@example.com'); t.fill('[name=password]','longenough1'); t.click('form .btn.full'); t.wait_for_selector('.switches'); ok('test site opens for admin',t.is_visible('#ribbon')); t.click('[data-act=signOut]'); t.wait_for_selector('.hero'); ok('test site still open after logging out',True)
    ok('no script errors',not (g.errs+a.errs+d.errs+t.errs+late.errs)); print(g.errs+a.errs+d.errs+t.errs)
finally:
  for x in procs: x.kill()
print('FAILED:',bad) if bad else print('All passed'); sys.exit(bool(bad))
