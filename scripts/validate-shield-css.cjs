// Packaged filters are data only. Validate in the target CSS parser before shipping.
const fs = require('node:fs');
const { chromium } = require('playwright-core');
(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH, channel:process.env.CHROMIUM_PATH ? undefined : "chrome", headless:true});
  try {
    const page = await browser.newPage();
    const file = (process.env.SHIELD_STAGING === '1' ? 'node_modules/.cache/shield-stage' : 'shield') + '/pro/cosmetics.json';
    const data = JSON.parse(fs.readFileSync(file));
    const bad = await page.evaluate(({byDomain, styles}) => {
      const sheet = new CSSStyleSheet();
      const rejected = [];
      for (const [type,map] of Object.entries({byDomain,styles})) {
        for (const [host,selectors] of Object.entries(map)) {
          for (const selector of selectors) {
            try {
              sheet.replaceSync(type === 'byDomain' ? selector + '{display:none!important}' : selector);
              if (sheet.cssRules.length === 1 && sheet.cssRules[0].type === 1) continue;
            } catch {}
            rejected.push([type,host,selector]);
          }
        }
      }
      return rejected;
    },data);
    console.log('Rejected CSS rules',bad.length,'across',new Set(bad.map(r=>r[1])).size,'hosts');
    if (bad.length && !process.argv.includes('--fix')) throw Error('Recompile filters and run validator with --fix');
    for (const [type,host,selector] of bad) data[type][host] = data[type][host].filter(s=>s!==selector);
    if (bad.length) fs.writeFileSync(file,JSON.stringify(data));
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
