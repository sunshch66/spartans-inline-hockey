'use strict';
const fs=require('fs'),path=require('path'),a=require('assert/strict');
const root=path.resolve(__dirname,'../training');
const manifest=JSON.parse(fs.readFileSync(path.join(root,'design-tokens.json'),'utf8'));
const css=fs.readFileSync(path.join(root,'adaptive-theme.css'),'utf8');
const swiftPath=path.join(process.argv[2]||'.','Spartans/Views/Theme.swift');
const swift=fs.existsSync(swiftPath)?fs.readFileSync(swiftPath,'utf8'):null;
const before=css.slice(0,css.indexOf('/* System appearance is updated from the browser media query. */'));
const after=css.slice(css.indexOf('/* System appearance is updated from the browser media query. */'),css.indexOf(':where(:root[data-system-appearance="light"]) body > header.team-header'));
const value=(c,key)=>c.match(new RegExp('--ui-'+key+':(#[0-9a-f]{6})','i'))?.[1]?.toLowerCase();
for(const [role,m] of Object.entries(manifest.shared)){
  if(swift){const v=swift.match(new RegExp('(?:let|,)\\s*'+m.swift+'\\s*=\\s*adaptive\\(0x([a-f0-9]{6}),\\s*0x([a-f0-9]{6})\\)','i'));
  a(v,role+' missing Swift palette role');a.equal('#'+v[1].toLowerCase(),m.light,role+' Swift light');a.equal('#'+v[2].toLowerCase(),m.dark,role+' Swift dark');}
  a.equal(value(after,m.css),m.light,role+' LINE light');a.equal(value(before,m.css),m.dark,role+' LINE dark');
}
if(!swift){console.log('PASS LINE: '+Object.keys(manifest.shared).length+' light/dark tokens match manifest; SKIP Swift cross-repo validation: Theme.swift unavailable');process.exitCode=77;}else console.log('PASS: '+Object.keys(manifest.shared).length+' shared semantic colors agree across iOS and LINE light/dark; source-of-truth manifest');
