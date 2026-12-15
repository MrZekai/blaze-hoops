import {runTests} from './tests.mjs';
const r=runTests();console.log(JSON.stringify(r,null,2));if(r.failed)process.exitCode=1;
