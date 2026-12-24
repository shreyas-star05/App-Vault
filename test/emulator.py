"""Drives the real app on an Android 15 emulator: reads apps and usage, really archives a dummy app, asks to restore it."""
import json, re, subprocess, sys, time, urllib.request, pathlib
import websocket  # pip install websocket-client
PKG, DUMMY = 'com.shreyas.almari', 'com.example.dummy'
OUT = pathlib.Path('shots'); OUT.mkdir(exist_ok=True); results = []
def adb(*a, raw=False, ok=True):
    r = subprocess.run(['adb', *a], capture_output=True, timeout=120)
    if ok and r.returncode: print('adb', a, r.stderr.decode()[:300])
    return r.stdout if raw else r.stdout.decode(errors='replace').strip()
sh = lambda c: adb('shell', c)
def shot(n): (OUT / f'emu-{n}.png').write_bytes(adb('exec-out', 'screencap', '-p', raw=True))
def check(name, good, detail=''):
    results.append((bool(good), name, detail)); print('PASS' if good else 'FAIL', name, str(detail)[:400], flush=True)
class Page:
    def __init__(s):
        for _ in range(60):
            pid = sh(f'pidof {PKG}')
            if pid:
                adb('forward', 'tcp:9222', f'localabstract:webview_devtools_remote_{pid.split()[0]}', ok=False)
                try:
                    t = json.load(urllib.request.urlopen('http://127.0.0.1:9222/json', timeout=5))
                    if t: s.ws = websocket.create_connection(t[0]['webSocketDebuggerUrl'], suppress_origin=True, timeout=60); s.n = 0; return
                except Exception as e: err = e
            time.sleep(2)
        raise SystemExit(f'no page: {err}')
    def js(s, code):
        s.n += 1; s.ws.send(json.dumps({'id': s.n, 'method': 'Runtime.evaluate', 'params': {'expression': code, 'returnByValue': True, 'awaitPromise': True}}))
        while True:
            m = json.loads(s.ws.recv())
            if m.get('id') == s.n:
                r = m['result']
                if 'exceptionDetails' in r: return 'JS ERROR ' + json.dumps(r['exceptionDetails'])[:400]
                return r['result'].get('value')
def until(f, secs=40):
    end = time.time() + secs
    while time.time() < end:
        v = f()
        if v: return v
        time.sleep(1)
def ui():
    sh('uiautomator dump /sdcard/u.xml >/dev/null 2>&1'); return sh('cat /sdcard/u.xml')
def tap_text(words, secs=25):
    """Taps the first native button whose text is one of [words]; returns the screen's texts."""
    def look():
        x = ui()
        for w in words:
            m = re.search(r'text="%s"[^>]*?bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"' % re.escape(w), x)
            if m:
                a = list(map(int, m.groups())); texts = re.findall(r'text="([^"]+)"', x); shot('popup-' + w.lower()); sh(f'input tap {(a[0]+a[2])//2} {(a[1]+a[3])//2}'); return texts
    return until(look, secs)

sh('settings put global hide_error_dialogs 1'); sh('settings put system screen_off_timeout 1800000')
print(adb('install', 'out/AppVault.apk')); print(adb('install', '-i', 'com.android.vending', 'out/dummy.apk'))
sh(f'am start -W -n {DUMMY}/.Main'); time.sleep(3); sh('input keyevent HOME'); time.sleep(1)
sh('logcat -c'); print(sh(f'am start -W -n {PKG}/.MainActivity')); p = Page(); time.sleep(4); shot('1-home')
state = lambda: json.loads(p.js(f"Host.state('[\"{DUMMY}\"]')"))[DUMMY]
check('page starts without errors', p.js("document.querySelectorAll('.tile').length") == 9)
check('insets reach the page', p.js("getComputedStyle(document.documentElement).getPropertyValue('--top')"))
s = state(); check('sees the dummy app', s['s'] == 'in' and s['size'] > 0, s); check('Android says it can be archived', s.get('can'), s)
p.js("(()=>{const m=JSON.parse(localStorage.getItem('mine')||'{}');m.tops=['com.example.dummy'];m.added={'com.example.dummy':'other'};m.names={'com.example.dummy':'Dummy Shop'};localStorage.setItem('mine',JSON.stringify(m));})()"); time.sleep(3)   # among a folder's first six, and with a group to come back to
sh(f'am force-stop {PKG}'); sh(f'am start -W -n {PKG}/.MainActivity'); p = Page(); time.sleep(4); check('settings survive a restart', p.js("JSON.parse(localStorage.getItem('mine')).tops[0]") == DUMMY)
p.js("window.__got=[]; const _o=window.onHost; window.onHost=m=>{__got.push(m); _o(m)}")
got = lambda t: p.js(f"JSON.stringify(__got.filter(m=>m.t==='{t}').pop()||null)")
p.js('Host.apps()'); a = json.loads(until(lambda: got('apps') != 'null' and got('apps'), 30) or 'null')
check('lists apps', a and len(a['list']) > 5, a and [x['n'] for x in a['list']])
check('asks for no usage access', 'PACKAGE_USAGE_STATS' not in sh(f'dumpsys package {PKG}'))
p.js("document.querySelector('#tabs button:nth-of-type(2)').click()"); time.sleep(3); shot('2-all-apps'); check('eight folders', p.js("document.querySelectorAll('.fold').length") == 8)
check('real icon loads', p.js("(async()=>{const r=await fetch('/icon/com.example.dummy');return r.status+' '+(await r.blob()).size})()"), p.js("(async()=>{const r=await fetch('/icon/com.example.dummy');return r.status+' '+(await r.blob()).size})()"))
# ---- the widget on the real home screen
def nodes():
    out = []
    for n in re.findall(r'<node [^>]*>', ui()):
        g = dict(re.findall(r'([\w-]+)="([^"]*)"', n)); b = list(map(int, re.findall(r'\d+', g.get('bounds', '')))); out.append((g.get('content-desc', ''), g.get('text', ''), g.get('package', ''), b))
    return out
def home():
    """The home screen page that has the widget on it."""
    sh('input keyevent HOME'); time.sleep(3)
    if not any(x[0].startswith('Open Docs') for x in nodes()): sh('input swipe 950 900 100 900 200'); time.sleep(3)
def tap_desc(start, secs=20, corner=False):
    def look():
        for d, t, k, b in nodes():
            if d.startswith(start) and len(b) == 4: sh(f'input tap {(b[0]+b[2])//2} {b[1]+45 if corner else (b[1]+b[3])//2}'); return d
    return until(look, secs)
front = lambda: (re.search(r'topResumedActivity=.*? (\S+/\S+)', sh('dumpsys activity activities')) or [None, ''])[1]
has = lambda: json.loads(p.js('JSON.stringify(Host.widget())') or '""')
check('home screen can take the widget', has() == 'off', has()); p.js("document.querySelector('#towidget').click()"); time.sleep(3); shot('w0-ask')
t = tap_text(['Add to home screen', 'Add to Home screen', 'Add automatically', 'ADD AUTOMATICALLY']); check('home screen asks to add it', t, t); time.sleep(3)
check('widget is on the home screen', until(lambda: has() == 'on', 15), has())
home(); shot('w1-light'); d = [x[0] for x in nodes() if x[0]]; check('widget shows folders', sum(x.startswith('Open ') and ' app' in x for x in d) >= 4, d)
dn = next((x['n'] for x in a['list'] if x['p'] == DUMMY), 'Dummy') if a else 'Dummy'
check('dummy app is in the widget', tap_desc(dn), dn); time.sleep(3); check('tapping its icon opens it', front().startswith(DUMMY), front())
home(); check('folder tapped', tap_desc('Open Docs', corner=True)); time.sleep(4); shot('w2-folder'); check('folder opens in App Vault', front().startswith(PKG) and 'Docs' in str(p.js("document.querySelector('#sheet.on h2')?.textContent")), p.js("document.querySelector('#sheet.on h2')?.textContent"))
check('taps in the widget are counted', p.js("JSON.parse(localStorage.getItem('mine')).opens['com.example.dummy']") == 1); p.js('goBack()')
sh('cmd uimode night yes'); home(); time.sleep(2); shot('w3-dark'); sh('cmd uimode night no'); time.sleep(3)
print(sh(f'am start -W -n {PKG}/.MainActivity')); time.sleep(3)
if s.get('can'):
    p.js(f"__got.length=0; Host.run('away', '[\"{DUMMY}\"]')")
    t = tap_text(['Archive', 'OK', 'Yes']); check('archive pop-up appears', t, t)
    done = json.loads(until(lambda: got('done') != 'null' and got('done'), 40) or 'null'); check('app reports it put away', done and done['ok'] == 1 and done['bytes'] > 0, done)
    check('Android really archived it', state()['s'] == 'away' and DUMMY not in sh('pm list packages com.example'), state()); time.sleep(2); shot('3-away')
    check('grey icon still loads', str(p.js("fetch('/icon/com.example.dummy').then(r=>r.status)")) == '200')
    home(); shot('w4-put-away'); check('put-away app turns grey in the widget', any(x[0] == dn + ', put away' for x in nodes()), [x[0] for x in nodes() if x[0]])
    tap_desc(dn + ', put away'); t = tap_text(['Cancel', 'No']); check('tapping it asks to bring it back', t and any('estore' in x for x in t), t); time.sleep(8)
    p.js(f"__got.length=0; Host.run('back', '[\"{DUMMY}\"]')")
    t = tap_text(['Restore', 'OK', 'Yes']); check('restore pop-up appears', t, t)
    done = json.loads(until(lambda: got('done') != 'null' and got('done'), 40) or 'null'); check('restore queue finishes', done is not None, done)
    time.sleep(6); print('messages:', p.js('JSON.stringify(__got)')); shot('4-restore')
log = sh('logcat -d -s AndroidRuntime:E "App Vault:*" chromium:E'); [print('LOG', l[:300]) for l in log.splitlines()[-25:]]; check('no crash', 'FATAL EXCEPTION' not in log)
bad = [r for r in results if not r[0]]; pathlib.Path('shots/results.txt').write_text('\n'.join(f"{'PASS' if g else 'FAIL'} {n} {d}" for g, n, d in results))
print(f'{len(results)-len(bad)} of {len(results)} passed'); sys.exit(1 if bad else 0)
