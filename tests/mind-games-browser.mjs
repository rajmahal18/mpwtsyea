import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

// CDP over private pipes. Only synthetic sessions from the disposable fixture.
export async function checkScreens(origin, cookies, respond, bet = false, availability = false) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'mind-ui-'));
  const browser = spawn(
    process.env.CHROMIUM_PATH ||
      (process.platform === 'win32'
        ? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
        : 'chromium'),
    [
      '--headless=new',
      '--disable-gpu',
      '--no-first-run',
      '--remote-debugging-pipe',
      '--user-data-dir=' + profile,
      'about:blank',
    ],
    { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] },
  );
  let seq = 0,
    buffer = '';
  const pending = new Map();
  browser.stdio[4].setEncoding('utf8');
  browser.stdio[4].on('data', (chunk) => {
    buffer += chunk;
    for (let end; (end = buffer.indexOf('\0')) >= 0;) {
      const msg = JSON.parse(buffer.slice(0, end));
      buffer = buffer.slice(end + 1);
      pending.get(msg.id)?.(msg);
    }
  });
  const send = (method, params = {}, sessionId) =>
    new Promise((resolve, reject) => {
      const id = ++seq,
        timer = setTimeout(() => reject(Error('Timed out: ' + method)), 15000);
      pending.set(id, (msg) => {
        clearTimeout(timer);
        pending.delete(id);
        if (msg.error) reject(Error('Failed: ' + method));
        else resolve(msg.result);
      });
      browser.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + '\0');
    });
  try {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const cmd = (method, p) => send(method, p, sessionId);
    const evaluate = async (expression) =>
      (await cmd('Runtime.evaluate', { expression, returnByValue: true })).result.value;
    await cmd('Network.enable');
    for (const [role, url, selector, widths] of availability
      ? [[1,'','section.panel fieldset',[320,390]],[0,'','section.panel fieldset',[320,390]]]
      : bet
      ? [
          [0, '', '.bet .bet-list', [320, 768, 1440]],
          [0, '/display', '.bet-display .bet-list', [1920]],
          [1, '', '.bet form input', [320, 390, 768]],
        ]
      : [
          [0, '', '.mg-tabs', [320, 768, 1440]],
          [0, '/display', '.mg-display .mg-timer', [1920]],
          [1, '', '.mg form input', [320, 390, 768]],
        ]) {
      await cmd('Network.clearBrowserCookies');
      const [name, value] = cookies[role].split('=');
      await cmd('Network.setCookie', {
        url: origin,
        name,
        value,
        path: '/',
        httpOnly: true,
        secure: true,
      });
      for (const width of widths) {
        const height = width === 1920 ? 1080 : 844;
        await cmd('Emulation.setDeviceMetricsOverride', {
          width,
          height,
          deviceScaleFactor: 1,
          mobile: width < 768,
        });
        await cmd('Page.navigate', {
          url: origin + '/events/mind/' + (availability ? 'availability' : bet ? 'bet-agent' : 'mind-games') + url,
        });
        await sleep(450);
        for (
          let i = 0;
          i < 40 && !(await evaluate('!!document.querySelector(' + JSON.stringify(selector) + ')'));
          i++
        )
          await sleep(150);
        assert(
          await evaluate('!!document.querySelector(' + JSON.stringify(selector) + ')'),
          'Missing ' + selector,
        );
        assert(
          await evaluate('document.documentElement.scrollWidth<=innerWidth'),
          'Overflow at ' + width,
        );
        if(availability){
          const rows=await evaluate('document.querySelectorAll("section.panel fieldset").length');
          assert(role ? rows===cookies.slice(1,-1).filter((_,i)=>i%7===0).length : rows===cookies.length-2);
          if(role){
            await evaluate('document.querySelector("summary[aria-label=Account]").click()');
            await sleep(120);
            assert(await evaluate(`!!document.querySelector('.player-account-menu a[href$="/availability"]')?.getClientRects().length`));
          }
          continue;
        }
        if (url || role)
          assert(!(await evaluate('document.documentElement.innerHTML.includes("SecretRed")')));
        if (url && bet) {
          assert(
            await evaluate('document.documentElement.scrollHeight<=innerHeight'),
            'Bet projector overflow',
          );
        }
        if (url && !bet) {
          await respond();
          for (
            let i = 0;
            i < 35 && !(await evaluate("!!document.querySelector('.mg-cloud circle')"));
            i++
          )
            await sleep(150);
          assert(await evaluate("!!document.querySelector('.mg-cloud circle')"), 'Missing live bubble');
          assert(!(await evaluate('document.documentElement.innerHTML.includes("PrivateBlue")')));
          assert(
            await evaluate('document.documentElement.scrollHeight<=innerHeight'),
            'Projector overflow',
          );
        }
      }
    }
    console.log(availability?'PASS mobile availability and Commander navigation':'PASS: responsive organizer, player and 1080p projector screens');
  } finally {
    await send('Browser.close').catch(() => browser.kill());
    if (browser.exitCode === null)
      await Promise.race([new Promise((resolve) => browser.once('exit', resolve)), sleep(2000)]);
    if (browser.exitCode !== null) fs.rmSync(profile, { recursive: true, force: true, maxRetries: 3 });
  }
}
