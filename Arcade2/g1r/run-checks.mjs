import fs from 'node:fs';
import {runChecks} from './checks.mjs';
const old=JSON.parse(fs.readFileSync(new URL('../evidence/motion.json',import.meta.url)));const r=runChecks(old);console.log(JSON.stringify(r,null,2));if(r.shots.wrong||r.shots.solverLimits)process.exitCode=1;
