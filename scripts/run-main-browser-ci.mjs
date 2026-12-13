import {spawnSync} from "node:child_process";
import {createRequire} from "node:module";
const require=createRequire(import.meta.url);
const groups=["purchase","public-1","public-2","public-3","tours","seo","analytics","trains","flights","company-logos","hotels","hotel-import","catalog-editor"];
const group=process.argv[2];
if(!groups.includes(group)) throw new Error("Unknown browser CI group");
const selected=[group.startsWith("public-")?"public":group];
let failed=false;
for(const name of selected){
  const args=[require.resolve("@playwright/test/cli"),"test",...(name==="public"?[]:["--config",`playwright.${name}.config.ts`]),...(name==="public"?["--shard",group.slice(-1)+"/3"]:[]),"--reporter=list,github,html","--retries=0","--output",`test-results/${name}`];
  const result=spawnSync(process.execPath,args,{stdio:"inherit"});
  if(result.error||result.status!==0) failed=true;
}
process.exitCode=failed?1:0;
