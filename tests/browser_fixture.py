from playwright.sync_api import sync_playwright
from pathlib import Path
import json,re,zipfile,base64
root=Path(__file__).resolve().parents[1]
mock='''window.chrome={runtime:{id:'test',onMessage:{addListener(f){window.listener=f}},sendMessage:async r=>{if(r.action==='getStudioPrefs')return {success:true,prefs:{theme:0,layout:0}};if(r.action==='getReaderPrefs')return {prefs:{}};if(r.action==='getKeyStatus')return {success:true,totalKeys:7,eligible:7};if(r.action==='getResumePolicy')return {success:true,mode:'off'};if(r.action==='resumeState')return {success:true,state:{title:'Fixture',total:60,panels:{'18':{state:'partial',total:2,saved:1}},scroll:50}};if(r.action==='keyDiagnostics')return {success:true,count:7,keys:[{index:0,access:'Not tested'}]};if(r.action==='listGeminiKeys')return {success:true,count:1,selected:-1};if(r.action==='getCacheStats')return {success:true,panels:0,checkpoints:0};if(r.action==='vaultStatus')return {success:true,enabled:false,unlocked:false};if(r.action==='studioAnalytics')return {success:true,totals:{panels:3},engine:{active:false,glyph:false},activeJobs:0,decodedBytes:0,apiLimit:3};if(r.action==='translateImage'){window.lastTranslate=r;return {translations:[{box_2d:[100,100,350,850],original_text:'Test',translated:'Hello world',text_type:'dialogue',surface:33554431,glyphMask:Array.from({length:16},(_,i)=>i>=5&&i<=9?480:0)}],detectedLanguage:'Japanese',apiCalls:r.cacheOnly?0:1};}if(r.action==='probeLocalImage')return {success:true,width:600,height:800};return {success:true};}},storage:{local:{get:async()=>({}),set:async()=>{}}},permissions:{request:async()=>true,remove:async()=>true}};'''
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=__import__('os').environ.get('CHROMIUM_PATH','/usr/bin/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
    page=browser.new_page(viewport={'width':1200,'height':900})
    page.on('dialog',lambda d:d.accept())
    errors=[]; page.on('pageerror',lambda e:errors.append(str(e)))
    def load(name):
        page.goto('about:blank');page.evaluate(mock)
        html=(root/name).read_text();page.set_content(re.sub(r'<script[^>]*>.*?</script>','',html,flags=re.S));
        for href in re.findall(r'<link[^>]+href="([^"]+)"',html):page.add_style_tag(content=(root/href).read_text())
        for src in re.findall(r'<script src="([^"]+)"',html):page.add_script_tag(content=(root/src).read_text())
    load('options.html');page.wait_for_timeout(350)
    assert page.locator('#theme option').count()==16
    assert page.locator('#layout option').count()==6
    assert page.locator('#icons option').count()==12
    assert page.locator('#toolbar option').count()==6
    assert page.locator('#fontPack option').count()==8
    page.locator('[data-tab=credentials]').click();page.wait_for_timeout(200);assert '7 saved' in page.locator('#key-health-summary').inner_text()
    assert '3' in page.locator('#analytics').inner_text()
    page.locator('[data-tab=appearance]').click();page.locator('#theme').select_option('2');page.locator('#layout').select_option('4');page.locator('#save-theme').click();assert page.locator('body').get_attribute('data-studio-theme')=='2'
    page.screenshot(path=str(root/'dashboard-preview.png'))
    print('Control Center: 16 themes, six layouts, analytics, save preferences verified with mocked messaging.')
    # Existing HUD via bundled injection into local fixture.
    load('fixtures/index.html');page.add_script_tag(path=str(root/'dist/core.js'));page.add_script_tag(path=str(root/'dist/advanced_renderer.js'));page.add_script_tag(path=str(root/'dist/content.js'));page.evaluate("listener({action:'initTranslation'},{id:'test'},()=>{})");page.wait_for_timeout(300)
    assert page.locator('#gemini-manga-hud').count()==1
    assert page.locator('#studio-theme option').count()==16
    assert '7 saved' in page.locator('#hud-key-indicator').inner_text()
    assert page.locator('#hud-tools-btn svg').count()==1
    page.locator('#mp-checkpoint-details summary').click();page.wait_for_timeout(150);assert page.locator('#mp-checkpoint-list button[data-state=partial]').count()==1;page.locator('#mp-checkpoint-list button[data-state=partial]').click();assert page.locator('#mp-resume-from').input_value()=='18';page.locator('#mp-resume-from').fill('1');page.locator('#mp-checkpoint-details summary').click()
    page.locator('#hud-settings-btn').click();page.locator('#studio-theme').select_option('8');page.locator('#studio-layout').select_option('2');assert page.locator('#gemini-manga-hud').get_attribute('data-studio-theme')=='8';assert page.locator('#gemini-manga-hud').get_attribute('data-studio-layout')=='2'
    page.screenshot(path=str(root/'hud-preview.png'))
    page.locator('#hud-minimize-btn').click();assert page.locator('#gemini-manga-hud').is_hidden()
    print('Injected HUD: theme/layout switching and minimize verified.')
    page.evaluate("listener({action:'initTranslation'},{id:'test'},()=>{})");page.wait_for_timeout(200)
    # A readable local test image with explicitly mocked translation result.
    data='data:image/png;base64,'+base64.b64encode((root/'fixtures/panel.png').read_bytes()).decode()
    page.evaluate("src=>{const img=document.createElement('img');img.src=src;img.style.width='600px';img.style.height='800px';img.id='mask-test';document.body.append(img);}",data)
    page.wait_for_timeout(300)
    if not page.locator('#studio-mask').is_visible():page.locator('#hud-settings-btn').click()
    page.locator('#studio-mask').check();page.locator('#hud-settings-btn').click();assert page.locator('#mp-live').is_visible();page.locator('#ctrl-restore-btn').click();page.wait_for_timeout(800);assert page.evaluate('window.lastTranslate.cacheOnly') is True
    assert page.locator('.manga-glyph-layer').count()>0
    print('Rendered SVG glyph masks; explicit Restore issues only cache-only requests in mocked fixture.')
    load('reader.html');page.locator('#files').set_input_files(str(root/'fixtures/panel.png'));page.locator('#load').click();page.wait_for_timeout(300);assert page.locator('#page').get_attribute('src').startswith('blob:');assert 'Page 1/1' in page.locator('#reader-status').inner_text();print('Local reader: image selection, validation message and rendering verified.')
    with zipfile.ZipFile('/tmp/test-manga.cbz','w',zipfile.ZIP_DEFLATED) as z:z.write(root/'fixtures/panel.png','001.png')
    page.locator('#files').set_input_files('/tmp/test-manga.cbz');page.locator('#load').click();page.wait_for_timeout(500);assert page.locator('#page').get_attribute('src').startswith('blob:');assert '001.png' in page.locator('#reader-status').inner_text();print('Bounded CBZ import verified with local fixture.')
    print('Page errors:',errors);assert not errors
    browser.close()
