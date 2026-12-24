// Verify the real admin scheduler layout without contacting production.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import ts from 'typescript';
import puppeteer from 'puppeteer';
import * as sass from 'sass';

const root = path.resolve(import.meta.dirname, '..');
const modules = [];
const ids = new Map();
function bundle(file) {
  if (ids.has(file)) return ids.get(file);
  const id = modules.length;
  ids.set(file,id); modules.push('');
  const req = createRequire(file);
  let source = fs.readFileSync(file,'utf8');
  if (file.endsWith('/app/i18n.js')) source = 'exports.getDictionary = () => ({}); exports.t = (_, key) => key;';
  if (file.endsWith('/lib/api.js')) source = 'module.exports={__esModule:true,default:{post:async()=>({data:{ok:true}})}};';
  if (file.endsWith('.json')) source = 'module.exports = ' + source;

  if (!file.includes('node_modules')) source = ts.transpileModule(source, {
    fileName:file.endsWith('.mjs') ? file.replace(/\.mjs$/,'.js') : file,compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}
  }).outputText;
  source = source.replace(/require\(["']([^"']+)["']\)/g, (_,name) => {
    let resolved;
    if (name.startsWith('@/')) {
      resolved = path.join(root, name.slice(2));
      if (!fs.existsSync(resolved)) resolved = ['.js','.jsx','.mjs'].map(extension=>resolved+extension).find(candidate=>fs.existsSync(candidate));
      return `require(${bundle(resolved)})`;
    }
    try { resolved = req.resolve(name); }
    catch { resolved = req.resolve(`${name}.jsx`); }
    return `require(${bundle(resolved)})`;
  });
  modules[id] = `function(require,module,exports){${source}\n}`;
  return id;
}
const entry = bundle(path.join(root,'scripts/fixtures/adminSchedulerHarness.jsx'));
const js = `const process={env:{NODE_ENV:'development'}};const modules=[${modules.join(',')}];const cache={};function require(id){if(!cache[id]){const m=cache[id]={exports:{}};modules[id](require,m,m.exports)}return cache[id].exports}require(${entry});`;

const output = process.env.SCHEDULER_QA_OUTPUT || '/tmp/speexify-scheduler-qa';
fs.mkdirSync(output, {recursive:true});
const browser = await puppeteer.launch({headless:true,executablePath:process.env.PUPPETEER_EXECUTABLE_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
try {
 const page = await browser.newPage();
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.setContent('<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div></body></html>');
 await page.addStyleTag({content:sass.compile(path.join(root,'styles/admin.scss'),{logger:sass.Logger.silent}).css+'*{box-sizing:border-box}body{margin:0;font-family:Arial,sans-serif}button,input,textarea{font:inherit}'});
 await page.addScriptTag({content:js});
 await page.waitForSelector('.adm-scheduler-preview');
 assert.equal(await page.$eval('button[type="submit"]',e=>e.disabled),true);
 await page.click('input[name="allowNoCredit"]');
 await page.waitForFunction(()=>!document.querySelector('button[type="submit"]').disabled);
 assert.equal(await page.$eval('textarea[name="allowNoCreditReason"]',e=>e.required),false);
 assert.equal(await page.$eval('textarea[name="allowNoCreditReason"]',e=>e.value),'');
 // The form names the place the class will really be held.
 const place=()=>page.$eval('.adm-segmented-control .lucide-video',e=>e.closest('button').textContent.trim());
 const hint=()=>page.$eval('.adm-segmented-control:has(.lucide-video)',e=>e.nextElementSibling?.textContent||'');
 for(const [mode,name,says] of [['off','Speexify Classroom',/^$/],['chosen','Automatic',/if this coach uses it/],['','Automatic',/otherwise in the Speexify classroom/],['everyone','Google Meet',/gets its own link/]]) {
  await page.evaluate(value=>window.setMeetMode(value),mode);
  await page.waitForFunction(text=>document.querySelector('.adm-segmented-control .lucide-video').closest('button').textContent.trim()===text,{timeout:5000},name);
  assert.equal(await place(),name);
  assert.match(await hint(),says);
 }
 for(const width of [360,768,1280,1600]) {
  await page.setViewport({width,height:1200});
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  const geometry=await page.evaluate(()=>({
   viewport:innerWidth,scroll:document.documentElement.scrollWidth,
   overlaps:[...document.querySelectorAll('.adm-scheduler-panel__top')].filter(top=>{
    const a=top.firstElementChild.getBoundingClientRect(),b=top.lastElementChild.getBoundingClientRect();
    return a.left<b.right && a.right>b.left && a.top<b.bottom && a.bottom>b.top;
   }).length,
   overflow:[...document.querySelectorAll('.adm-scheduler-panel,.adm-scheduler-preview')].filter(e=>e.scrollWidth>e.clientWidth+1).length,
   oversizedHeaders:[...document.querySelectorAll('.adm-scheduler-panel__top')].filter(e=>e.getBoundingClientRect().height>110).length,
  }));
  assert.equal(geometry.overlaps,0,JSON.stringify({width,...geometry}));
  assert.equal(geometry.overflow,0,JSON.stringify({width,...geometry}));
  assert.equal(geometry.oversizedHeaders,0,JSON.stringify({width,...geometry}));
  assert.ok(geometry.scroll<=width+1,JSON.stringify({width,...geometry}));
  const access = await page.evaluateHandle(()=>document.querySelector('.adm-segmented-control:has(.lucide-video)').closest('.adm-form-field'));
  await access.screenshot({path:path.join(output,`meeting-access-${width}.png`)});
  const summary = await page.$('.adm-scheduler-preview');
  await summary.screenshot({path:path.join(output,`booking-summary-${width}.png`)});
  console.log(`PASS ${width}px: no overlap/overflow; blank optional note permits booking`);
 }
 assert.deepEqual(errors,[]);
} finally {await browser.close();}
