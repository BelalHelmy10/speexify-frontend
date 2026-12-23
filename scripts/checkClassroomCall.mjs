// Fast call smoke test using the same bundler and styles as classroom QA.
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer';
import { buildClassroomHarness } from '../tests/classroom/support/buildClassroomHarness.mjs';

const { script: js, css } = buildClassroomHarness({ callOnly: true });
const browser = await puppeteer.launch({headless:true,executablePath:process.env.PUPPETEER_EXECUTABLE_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
const page = await browser.newPage();
const errors = [];
page.on('pageerror', e => { errors.push(e.message); console.error(e.message); });
try {
  await page.setRequestInterception(true);
  const serve = req => req.respond({ contentType: 'text/html', body: '<html></html>' });
  page.on('request', serve);
  await page.goto('http://127.0.0.1/');
  page.off('request', serve);
  await page.setRequestInterception(false);
  await page.setContent('<div id="root"></div><div id="portrait"></div><div id="split"></div>');
  await page.addStyleTag({content:css + '.cr-video{height:300px;width:400px}'});
  await page.addScriptTag({content:js});
  await page.waitForFunction(() => window.calls?.length === 1);
  assert.equal(await page.$('.cr-prejoin'), null, 'Redundant prejoin UI must not render after admission');
  console.log('PASS admitted classroom starts exactly one call without a second join gate');
  assert.ok(await page.$('.cr-video__loading'), 'Loading stays visible before conference join');
  const blocker = await page.$eval('iframe', iframe => {
    const r = iframe.getBoundingClientRect();
    const element = document.elementFromPoint(r.x + r.width/2, r.y + r.height/2);
    return {className:element.className, blocked:element !== iframe};
  });
  console.log('Connecting iframe hit test:', blocker);
  assert.equal(blocker.blocked, false, 'Jitsi join/permission controls must remain clickable while connecting');
  assert.match(await page.$eval('.cr-header__pill-signal', e => e.getAttribute('aria-label')), /connecting/i);
  await page.evaluate(() => window.calls.at(-1).emit('videoConferenceJoined'));
  await page.waitForFunction(() => !document.querySelector('.cr-video__loading'));
  assert.match(await page.$eval('.cr-header__pill-signal', e => e.getAttribute('aria-label')), /waiting/i);
  await page.evaluate(() => {
    window.calls.at(-1).emit('participantJoined', { id: 'remote' });
    window.calls.at(-1).emit('dataChannelOpened');
  });
  assert.match(await page.$eval('.cr-header__pill-signal', e => e.getAttribute('aria-label')), /video call: Connected/i);
  console.log('PASS admission waits for transport before claiming video connected');

  await page.evaluate(() => window.controls.restartCall());
  await page.waitForFunction(() => window.calls.length === 2);
  assert.equal(await page.evaluate(() => window.calls[0].disposed), true);
  await page.evaluate(() => window.calls.at(-1).emit('videoConferenceJoined'));
  console.log('PASS manual reconnect is available even without an SDK error');

  await page.evaluate(() => window.calls.at(-1).emit('errorOccurred', { error: { name: 'conference.max_users' } }));
  await page.waitForSelector('.cr-video__error');
  assert.match(await page.$eval('.cr-header__pill-signal', e => e.getAttribute('aria-label')), /video call: Not connected/i);
  await page.click('.cr-video__retry');
  await page.waitForFunction(() => window.calls.length === 3);
  assert.equal(await page.evaluate(() => window.calls[1].disposed), true);
  await page.evaluate(() => window.calls.at(-1).emit('videoConferenceJoined'));
  await page.waitForFunction(() => !document.querySelector('.cr-video__error'));
  console.log('PASS connection failure, disposal and retry without page reload');

  const callCountBeforeRotation = await page.evaluate(() => window.calls.length);
  await page.evaluate(() => { window.originalIframe = document.querySelector('iframe'); window.originalIframe.contentWindow.connectionMarker = 'connected'; });
  await page.evaluate(() => window.rotate());
  await page.waitForFunction(() => document.querySelector('[data-layout="portrait"]'));
  assert.equal(await page.evaluate(() => window.calls.length), callCountBeforeRotation);
  assert.equal(await page.evaluate(() => document.querySelector('iframe') === window.originalIframe), true);
  assert.equal(await page.evaluate(() => document.querySelector('iframe').contentWindow.connectionMarker), 'connected');
  console.log('PASS layout rotation preserves the live call and iframe context');

  await page.evaluate(() => {
    const original = window.setTimeout;
    window.setTimeout = (fn, ms, ...args) => original(fn, ms === 30000 || ms === 15000 ? 150 : ms, ...args);
    window.calls.at(-1).emit('videoConferenceLeft');
  });
  await page.waitForFunction(() => window.calls.length === 4);
  await page.waitForFunction(() => document.querySelector('.cr-video__error')?.textContent.includes('did not connect'));
  assert.notEqual(await page.evaluate(() => window.calls.at(-1).disposed), true, 'Slow join must not destroy the call');
  assert.equal(await page.$eval('.cr-video__frame', e => getComputedStyle(e).opacity), '1');
  assert.equal(await page.$eval('iframe', e => { const r=e.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===e; }), true);
  await page.evaluate(() => window.calls.at(-1).emit('videoConferenceJoined'));
  await page.waitForFunction(() => !document.querySelector('.cr-video__error'));
  console.log('PASS delayed permission/lobby join survives timeout and recovers');
  await page.evaluate(() => window.calls.at(-1).emit('errorOccurred', { error: { name: 'conference.max_users' } }));
  await page.waitForSelector('.cr-video__retry');

  await page.setRequestInterception(true);
  let failScript = true;
  page.on('request', req => {
    if (!req.url().includes('external_api.js')) return req.continue();
    return failScript ? req.abort() : req.respond({contentType:'application/javascript', body:'window.JitsiMeetExternalAPI = window.MockCall;'});
  });
  await page.evaluate(() => { delete window.JitsiMeetExternalAPI; });
  await page.click('.cr-video__retry');
  await page.waitForFunction(() => document.querySelector('.cr-video__error')?.textContent.includes('Something went wrong'));
  assert.equal(await page.$('#jitsi-external-api'), null, 'Failed script is removed for retry');
  failScript = false;
  const count = await page.evaluate(() => window.calls.length);
  await page.click('.cr-video__retry');
  await page.waitForFunction(n => window.calls.length === n + 1, {}, count);
  await page.evaluate(() => window.calls.at(-1).emit('videoConferenceJoined'));
  await page.waitForFunction(() => !document.querySelector('.cr-video__error') && !document.querySelector('.cr-video__loading'));
  console.log('PASS script loading failure can recover through Retry');

  await page.evaluate(() => {
    const original = window.setTimeout;
    window.setTimeout = (fn, ms, ...args) => original(fn, ms === 20000 ? 150 : ms, ...args);
    window.mediaFailureFrame = document.querySelector('iframe');
    window.calls.at(-1).emit('participantJoined', { id: 'remote' });
  });
  await page.waitForFunction(() => document.querySelector('.cr-video__error')?.textContent.includes('could not be established'));
  assert.match(await page.$eval('.cr-header__pill-signal', e => e.getAttribute('aria-label')), /video call: Not connected/i);
  assert.equal(await page.$eval('.cr-video__frame', e => getComputedStyle(e).opacity), '1');
  await page.evaluate(() => window.calls.at(-1).emit('dataChannelOpened'));
  await page.waitForFunction(() => !document.querySelector('.cr-video__error'));
  assert.equal(await page.evaluate(() => document.querySelector('iframe') === window.mediaFailureFrame), true);
  assert.match(await page.$eval('.cr-header__pill-signal', e => e.getAttribute('aria-label')), /video call: Connected/i);
  console.log('PASS joined-without-media shows recovery and a late transport restores the same call');
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
