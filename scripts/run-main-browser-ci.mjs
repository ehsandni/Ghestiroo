import {spawnSync} from "node:child_process";
import {createRequire} from "node:module";
const require=createRequire(import.meta.url);
const suites={purchase:["purchase"],public:["public"],tours:["tours"],services:["seo","analytics","trains","flights","company-logos","hotels","hotel-import","catalog-editor"]};
const selected=suites[process.argv[2]];
if(!selected) throw new Error("Unknown browser CI group");
let failed=false;
for(const name of selected){
  const args=[require.resolve("@playwright/test/cli"),"test",...(name==="public"?[]:["--config",`playwright.${name}.config.ts`]),"--retries=0","--output",`test-results/${name}`];
  const result=spawnSync(process.execPath,args,{stdio:"inherit"});
  if(result.error||result.status!==0) failed=true;
}
process.exitCode=failed?1:0;
