import hashlib, json, sys, pathlib
from playwright.sync_api import sync_playwright
W = pathlib.Path(__file__).resolve().parent.parent / 'app/assets/www'; S = pathlib.Path(__file__).resolve().parent.parent / 'shots'
MOCK = r"""
(() => { const MB=1048576, A=k=>JSON.parse(localStorage.getItem('mock')||'null')||k;
 const phone = A({'in.swiggy.android':['in',214],'com.application.zomato':['in',187],'com.Dominos':['away',96],'com.grofers.customerapp':['away',142],'com.zeptoconsumerapp':['away',118],
  'com.ubercab':['in',352],'com.olacabs.customer':['in',131],'com.rapido.passenger':['away',104],'cris.org.in.prs.ima':['in',61],'com.makemytrip':['in',208],'in.redbus.android':['away',92],'com.whereismytrain.android':['in',48],'com.goibibo':['in',171],
  'in.amazon.mShop.android.shopping':['in',243],'com.flipkart.android':['in',156],'com.myntra.android':['away',133],'com.netflix.mediaclient':['in',121],'in.startv.hotstar':['in',98],'com.bt.bms':['away',88],
  'com.aranoah.healthkart.plus':['away',112],'com.urbanclap.urbanclap':['in',97],'com.example.chess':['in',77],'com.example.scanner':['in',54]});
 window.__usage=localStorage.getItem('usage')==='1';
 window.__ALL=[['com.whatsapp','WhatsApp',4,212],['com.instagram.android','Instagram',4,143],['org.telegram.messenger','Telegram',4,38],['com.linkedin.android','LinkedIn',4,21],['com.truecaller','Truecaller',-1,9],['com.samsung.android.messaging','Messages',4,16,'y'],
  ['com.google.android.apps.nbu.paisa.user','Google Pay',-1,47],['com.phonepe.app','PhonePe',-1,29],['com.dreamplug.androidapp','CRED',-1,8],['com.kotak.bank.mobile','Kotak Bank',-1,6],['com.zerodha.kite3','Kite',-1,12],['com.example.lic','LIC Insurance',-1,0],
  ['com.anthropic.claude','Claude',7,88],['com.openai.chatgpt','ChatGPT',7,19],['com.google.android.gm','Gmail',7,64,'y'],['com.microsoft.teams','Teams',7,71],['com.microsoft.office.outlook','Outlook',7,44],['com.google.android.calendar','Calendar',7,13,'y'],['com.google.android.apps.docs','Drive',7,7,'y'],['com.google.android.apps.docs.editors.sheets','Sheets',7,11],['com.google.android.keep','Keep Notes',7,3],['com.github.android','GitHub',7,5],
  ['com.sec.android.gallery3d','Gallery',3,33,'y'],['com.sec.android.app.camera','Camera',3,27,'y'],['com.lemon.lvoverseas','CapCut',2,0],
  ['in.swiggy.android','Swiggy',-1,9],['com.application.zomato','Zomato',-1,6],['com.ubercab','Uber',-1,3],['com.olacabs.customer','Ola',-1,0],['cris.org.in.prs.ima','IRCTC Rail Connect',-1,1],['com.makemytrip','MakeMyTrip',-1,0],['com.whereismytrain.android','Where is my Train',-1,0],['com.goibibo','Goibibo',-1,0],['com.google.android.apps.maps','Maps',6,18,'y'],
  ['in.amazon.mShop.android.shopping','Amazon',-1,14],['com.flipkart.android','Flipkart',-1,7],['com.netflix.mediaclient','Netflix',2,4],['in.startv.hotstar','JioHotstar',2,2],['com.google.android.youtube','YouTube',2,96,'y'],['com.example.songs','Offline Music',-1,0],
  ['com.sec.android.app.shealth','Samsung Health',-1,15],['com.urbanclap.urbanclap','Urban Company',-1,0],['com.digilocker.android','DigiLocker',-1,1],['com.nic.mparivahan','mParivahan',-1,0],['com.amazon.kindle','Kindle',-1,2],
  ['com.example.one','Sample One',-1,10,'f'],['com.example.two','Sample Two',-1,8,'f'],['com.example.three','Sample Three',-1,7,'f'],['com.example.four','Sample Four',-1,1,'f'],
  ['com.android.settings','Settings',-1,31,'y'],['com.samsung.android.dialer','Phone',-1,58,'y'],['com.android.chrome','Chrome',-1,52,'y'],['com.sec.android.app.clockpackage','Clock',-1,22,'y'],['com.sec.android.app.popupcalculator','Calculator',-1,5,'y'],['com.sec.android.app.myfiles','My Files',-1,9,'y'],['com.android.vending','Play Store',-1,17,'y'],['com.samsung.android.app.contacts','Contacts',-1,2,'y'],['com.jio.myjio','MyJio',-1,2],
  ['com.example.chess','Chess Club',0,0],['com.example.zing','Zingo',-1,0]];
 window.__calls=[]; let q=null; const send=(m,d=0)=>setTimeout(()=>window.onHost(m),d); const say=n=>(...a)=>{__calls.push([n,...a])};
 window.__phone=phone;
 window.Host={ state:j=>{const o={};JSON.parse(j).forEach(p=>{const x=phone[p];o[p]=x?{s:x[0],size:x[1]*MB,can:p!=='com.netflix.mediaclient'}:{s:'none'}});return JSON.stringify(o)},
  haptic:()=>{}, bars:say('bars'), get:say('get'), open:say('open'), info:say('info'), stop:()=>{q.stop=true}, ready:s=>{__calls.push(['ready',s]);send({t:'insets',top:30,bottom:18})},
  me:()=>'com.shreyas.almari', folders:s=>{window.__folders=JSON.parse(s)}, taps:()=>{const t=window.__taps||{};window.__taps={};return JSON.stringify(t)}, widget:()=>window.__widget||'off', addWidget:say('addWidget'), askUsage:()=>{__calls.push(['askUsage']);window.__usage=true},
  apps:()=>{const D=864e5,N=Date.now();const L=__ALL.filter(a=>!phone[a[0]]||phone[a[0]][0]==='in').map(([p,n,c=-1,u=0,x=''])=>({p,n,c,y:x.includes('y'),f:x.includes('f'),...(window.__usage?{u,m:u?N-3e6:N-D*((n.length*7)%50+2)}:{})}));L.forEach(a=>{if(!phone[a.p])phone[a.p]=['in',40]});send({t:'apps',usage:!!window.__usage,list:L},40)},
  installed:()=>send({t:'installed',list:Object.keys(phone).filter(p=>phone[p][0]==='in').map(p=>({p,n:({'com.example.chess':'Chess Club','com.example.scanner':'Page Scanner','com.ubercab':'Uber','in.swiggy.android':'Swiggy'})[p]||p.split('.').pop()})).sort((a,b)=>a.n.localeCompare(b.n))},60),
  run:(mode,j)=>{const l=JSON.parse(j);__calls.push(['run',mode,l]);q={stop:false};let i=0,ok=0,bytes=0;const nx=()=>{if(i>=l.length||q.stop)return send({t:'done',ok,bytes});const p=l[i];send({t:'step',p,i});setTimeout(()=>{if(!q.stop){ok++;bytes+=phone[p][1]*MB;if(mode==='away')phone[p][0]='away';else{send({t:'busy',p,text:'Downloading 40%'});setTimeout(()=>{phone[p][0]='in';send({t:'state'})},1500)}}i++;nx()},window.__slow||250)};nx()} };
})();"""
def icon(route):
    p = route.request.url.split('/icon/')[1].split('?')[0]; h = int(hashlib.md5(p.encode()).hexdigest(), 16); hue = h % 360
    shape = ['<circle cx="48" cy="48" r="20"/>','<rect x="29" y="29" width="38" height="38" rx="10"/>','<path d="M48 26 70 66H26z"/>','<path d="M28 48a20 20 0 0 1 40 0v18H28z"/>'][(h>>9)%4]
    route.fulfill(content_type='image/svg+xml', body=f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><rect width="96" height="96" fill="hsl({hue},52%,50%)"/><g fill="#fff">{shape}</g></svg>')
def serve(route):
    n = route.request.url.split('almari.test/')[1].split('?')[0] or 'index.html'; f = W / n
    ct = {'html':'text/html','css':'text/css','js':'text/javascript','woff2':'font/woff2'}[n.split('.')[-1]]
    route.fulfill(content_type=ct, body=f.read_bytes())
def run():
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=sys.argv[1] if len(sys.argv) > 1 else None)
        c = b.new_context(viewport={'width':360,'height':780}, device_scale_factor=2, has_touch=True, is_mobile=True)
        c.route('**/almari.test/**', serve); c.route('**/icon/**', icon); c.add_init_script(MOCK)
        p = c.new_page(); errs = []
        p.on('pageerror', lambda e: errs.append(str(e))); p.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        p.goto('http://almari.test/index.html'); p.wait_for_timeout(1300)
        def shot(n): p.screenshot(path=str(S / f'{n}.png'))
        calls = lambda: p.evaluate('__calls')
        shot('1-home')
        p.eval_on_selector('#cup', 'e=>e.scrollTop=9999'); p.wait_for_timeout(150); shot('2-home-bottom'); p.eval_on_selector('#cup', 'e=>e.scrollTop=0')
        p.click('.tile >> nth=0 >> .open'); p.wait_for_timeout(800); shot('3-food')
        assert p.locator('#rows .row').count() == 3 and p.locator('.get').count() == 5
        p.click('.get >> nth=0'); assert calls()[-1] == ['get','com.yum.kfc'], calls()[-1]
        # keep one app always
        p.click('.row >> nth=1 >> .hit'); p.wait_for_timeout(600); shot('4-app-sheet'); p.click('text=Always keep on my phone'); p.wait_for_timeout(600)
        p.click('#allIn'); p.wait_for_timeout(600); shot('5-confirm'); assert 'Put away Swiggy?' in p.inner_text('#sheet')
        p.evaluate('window.__slow=900'); p.click('#sheet .main'); p.wait_for_timeout(700); shot('6-queue'); p.wait_for_timeout(1300); shot('7-done')
        assert calls()[-1][:2] == ['run','away'] and calls()[-1][2] == ['in.swiggy.android'], calls()[-1]
        assert p.evaluate("__phone['com.application.zomato'][0]") == 'in'
        # bring back everything in the group
        p.wait_for_timeout(600); p.evaluate('window.__slow=200'); p.click('#allOut'); p.wait_for_timeout(1000); shot('8-restoring'); p.wait_for_timeout(1800)
        assert p.evaluate("__phone['in.swiggy.android'][0]") == 'in' and p.locator('.row.busy').count() == 0
        # single switch: no second confirmation once told
        p.click('.row >> nth=0 >> .switch'); p.wait_for_timeout(1200); assert p.locator('.row.sunk').count() == 1
        assert p.evaluate('goBack()') is True; p.wait_for_timeout(700); assert p.evaluate('goBack()') is False
        # everything else: add own app, search, survive reload
        p.locator('.tile.wide .open').scroll_into_view_if_needed(); p.click('.tile.wide .open'); p.wait_for_timeout(700); shot('9-other-empty')
        p.click('#add'); p.wait_for_timeout(700); shot('10-picker'); p.fill('#sheet .search','che'); p.wait_for_timeout(200); assert p.locator('.pick button').count() == 1
        p.click('.pick button'); p.click('#sheet .main'); p.wait_for_timeout(700); assert p.locator('.row').count() == 1 and 'Chess Club' in p.inner_text('#rows')
        p.reload(); p.wait_for_timeout(700); assert '1 on your phone' in p.inner_text('.tile.wide')
        # an app Android won't archive
        p.click('.tile >> nth=5 >> .open'); p.wait_for_timeout(600); p.click('.row >> nth=0 >> .switch'); p.wait_for_timeout(600); shot('11-cant'); p.evaluate('goBack()'); p.wait_for_timeout(500); p.evaluate('goBack()'); p.wait_for_timeout(600)
        # ---- all apps: eight folders
        p.evaluate("localStorage.removeItem('mine')"); p.reload(); p.wait_for_timeout(700)
        p.click('#tabs button >> nth=1'); p.wait_for_timeout(900); shot('20-folders')
        tiles = lambda: p.eval_on_selector_all('.fold','e=>e.map(x=>x.dataset.f)')
        apps = lambda f: p.eval_on_selector_all(f'.fold[data-f={f}] [data-p]','e=>e.map(x=>x.dataset.p)')
        fits = lambda: p.evaluate("(()=>{const l=[...document.querySelectorAll('.fold')].pop().getBoundingClientRect(),d=document.querySelector('#tabs').getBoundingClientRect(),a=document.querySelector('#alls');return l.bottom<=d.top && a.scrollHeight<=a.clientHeight+1})()")
        assert len(tiles()) == 8 and fits(), (tiles(), fits())
        assert apps('social')[0] == 'com.whatsapp' and tiles()[0] == 'social'
        small = p.eval_on_selector_all('.fold .cell','e=>Math.min(...e.map(x=>Math.min(x.offsetWidth,x.offsetHeight)))'); print('smallest tap area', small); assert small >= 38
        total = p.inner_text('#count')
        # tap an app right inside a folder; its folder and place move up next visit, not under your finger
        for _ in range(3): p.click('.fold[data-f=travel] [data-p="com.ubercab"]')
        assert calls()[-1] == ['open','com.ubercab'] and tiles()[0] == 'social'
        p.evaluate('goBack()'); p.wait_for_timeout(900); p.click('#tabs button >> nth=1'); p.wait_for_timeout(900)
        assert tiles()[0] == 'travel' and apps('travel')[0] == 'com.ubercab', (tiles(), apps('travel'))
        # open a folder, open an app from it
        p.click('.fold[data-f=more] .all'); p.wait_for_timeout(600); shot('21-open-folder'); assert p.locator('#sheet .grid .cell').count() > 6
        p.click('#sheet [data-p="com.sec.android.app.myfiles"]'); p.wait_for_timeout(600); assert calls()[-1] == ['open','com.sec.android.app.myfiles'] and not p.evaluate("document.querySelector('#sheet').classList.contains('on')")
        def hold(sel):
            x = p.locator(sel).first.bounding_box(); p.mouse.move(x['x']+x['width']/2, x['y']+x['height']/2); p.mouse.down(); p.wait_for_timeout(600); p.mouse.up(); p.wait_for_timeout(500)
        hold('.fold[data-f=social] [data-p="com.truecaller"]'); shot('22-hold'); p.click('text=Keep first in this folder'); p.wait_for_timeout(500); assert apps('social')[0] == 'com.truecaller'
        hold('.fold[data-f=social] [data-p="com.truecaller"]'); p.click('text=Move to another folder'); p.wait_for_timeout(500); shot('23-move'); p.click("#sheet >> text=Shopping"); p.wait_for_timeout(500); assert 'com.truecaller' in apps('shop')
        # rename with an emoji and arrange by hand
        p.click('.fold[data-f=money] .lid', position={'x':30,'y':14}); p.wait_for_timeout(500); p.click('.fhead .round'); p.wait_for_timeout(500); p.fill('#sheet input','Paisa \U0001F4B0'); shot('24-edit')
        was = tiles().index('money'); p.click('#sheet >> text=Move earlier'); p.click('#sheet .main'); p.wait_for_timeout(500)
        assert tiles().index('money') == was - 1 and 'Paisa' in p.inner_text('.fold[data-f=money] .lid')
        # search, put away and bring back
        p.click('#look'); p.wait_for_timeout(500); p.fill('#sheet input','zin'); p.wait_for_timeout(200); shot('25-find'); assert p.locator('#sheet .cell').count() == 1
        hold('#sheet .cell'); p.click('#sheet .menu >> text=Put away'); p.wait_for_timeout(500); p.click('#sheet .main'); p.wait_for_timeout(1500); assert p.evaluate("__phone['com.example.zing'][0]") == 'away' and p.inner_text('#count') == total
        p.click('.fold[data-f=more] .all'); p.wait_for_timeout(500); p.click('#sheet [data-p="com.example.zing"]'); p.wait_for_timeout(2600); assert calls()[-1][:2] == ['run','back']
        for h in (640, 700, 920): p.set_viewport_size({'width':360,'height':h}); p.wait_for_timeout(200); print('height', h, 'fits' if fits() else 'scrolls')
        p.set_viewport_size({'width':360,'height':780}); p.evaluate('goBack()'); p.wait_for_timeout(900); shot('27-home-dock')
        # someone updating from 0.3 keeps their moves
        p.evaluate("localStorage.setItem('mine', JSON.stringify({added:{},hidden:[],pins:[],names:{},place:{'com.truecaller':'money','com.ubercab':'k99'},kinds:[],opens:{'com.ubercab':2},order:'use'}))"); p.reload(); p.wait_for_timeout(700)
        m = p.evaluate("JSON.parse(localStorage.getItem('mine'))"); assert m['folder'] == {'com.truecaller':'money'} and 'place' not in m and m['opens'] == {'com.ubercab':2}, m
        p.click('#tabs button >> nth=1'); p.wait_for_timeout(900); assert len(tiles()) == 8 and tiles()[0] == 'travel'
        p.evaluate("localStorage.removeItem('mine')"); p.reload(); p.wait_for_timeout(700)
        # home-screen widget: the folders are handed over, its taps count, and a tapped folder or put-away app opens here
        p.wait_for_timeout(500); w = p.evaluate('__folders'); assert len(w) == 8 and w[0]['id'] == 'social' and max(len(f['apps']) for f in w) <= 12 and w[-1]['n'] > 6, w
        p.click('#tabs button >> nth=1'); p.wait_for_timeout(900); shot('29-widget-button'); p.click('#towidget'); assert calls()[-1] == ['addWidget']
        p.evaluate("__widget='on'; __taps={'com.linkedin.android':9}; onHost({t:'state'})"); p.wait_for_timeout(700)
        assert not p.locator('#towidget').is_visible() and p.evaluate("JSON.parse(localStorage.getItem('mine')).opens['com.linkedin.android']") == 9
        assert p.evaluate("__folders.find(f=>f.id==='social').apps[0].p") == 'com.linkedin.android'
        p.evaluate('goBack()'); p.wait_for_timeout(800); p.evaluate("onHost({t:'launch',f:'travel'})"); p.wait_for_timeout(700); shot('30-from-widget'); assert 'Travel' in p.inner_text('#sheet h2') and p.locator('#sheet .cell').count() > 3
        p.evaluate("onHost({t:'launch',a:'com.Dominos'})"); p.wait_for_timeout(900); assert calls()[-1] == ['run','back',['com.Dominos']], calls()[-1]; p.wait_for_timeout(2500)
        p.evaluate("onHost({t:'launch',f:'nonsense'})"); p.evaluate("onHost({t:'launch',a:'com.gone'})"); p.wait_for_timeout(600); p.evaluate('goBack()'); p.wait_for_timeout(800)
        p.evaluate("localStorage.removeItem('mine')"); p.reload(); p.wait_for_timeout(700)
        # dark
        p.click('#theme'); p.wait_for_timeout(300); shot('12-theme-mid'); p.wait_for_timeout(700); shot('13-dark'); p.click('.tile >> nth=1 >> .open'); p.wait_for_timeout(700); shot('14-dark-group'); p.evaluate('goBack()'); p.wait_for_timeout(600)
        p.click('#tabs button >> nth=1'); p.wait_for_timeout(900); shot('28-dark-all'); p.evaluate('goBack()'); p.wait_for_timeout(800)
        # shortcut launch runs in one go
        p.evaluate("onHost({t:'launch',c:'quick'})"); p.wait_for_timeout(700); assert calls()[-1][:2] == ['run','back'], calls()[-1]; p.wait_for_timeout(2500)
        # fresh phone
        p.evaluate("localStorage.clear();localStorage.setItem('mock','{}')"); p.add_init_script('window.__ALL && (window.__ALL.length=0)'); p.reload(); p.wait_for_timeout(900); shot('15-empty'); assert p.locator('#knob').is_disabled()
        # overflow at small and large text widths
        for w in (320, 412):
            p.set_viewport_size({'width': w, 'height': 760}); p.wait_for_timeout(200); assert p.evaluate("document.querySelector('#cup').scrollWidth <= innerWidth"), w
        print('errors:', errs); print('all checks passed' if not errs else 'CHECK ERRORS'); b.close()
run()
