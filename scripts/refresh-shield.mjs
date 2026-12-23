// Filter maintenance is a build operation. Ship reviewed data with extension/app updates.
import { spawnSync } from 'node:child_process';
import { readFileSync, copyFileSync, readdirSync, renameSync } from 'node:fs';
const staging = 'node_modules/.cache/shield-stage';
function run(file, args = [], stage = true) {
  const res = spawnSync(process.execPath, ['scripts/'+file,...args], {
    stdio:'inherit', env:{...process.env, SHIELD_STAGING:stage?'1':'0'}
  });
  if (res.status !== 0) throw Error('Filter maintenance failed at '+file);
}
run('compile-pro-shield.mjs',process.argv.slice(2));
run('compile-ads.mjs',['node_modules/.cache/pro-shield-lists/https_easylist.to_easylist_easylist.txt']);
run('validate-shield-css.cjs',['--fix']);
run('validate-shield-css.cjs');
const info = JSON.parse(readFileSync(staging+'/pro/meta.json'));
if (info.totalDnrRules < 100000 || info.scriptletDomains < 5000 || info.cosmeticDomains < 20000) throw Error('Unexpected loss of coverage');
if (process.argv.includes('--dry-run')) {
  console.log('Staged filter checks passed. No packaged files changed.');
} else {
  const paths = ['domains.json','pro/hosts.json','pro/cosmetics.json','pro/procedural.json','pro/scriptlets.js',
    ...['redirects','rulesets'].flatMap(section=>readdirSync(staging+'/pro/'+section).map(n=>'pro/'+section+'/'+n)),
    'pro/meta.json'];
  for (const path of paths) copyFileSync(staging+'/'+path,'shield/'+path+'.partial');
  for (const path of paths) renameSync('shield/'+path+'.partial','shield/'+path);
  run('index-shield.cjs',[],false);
  run('android-ink.mjs',[],false);
  run('build-android-kotlin.mjs',[],false);
}
