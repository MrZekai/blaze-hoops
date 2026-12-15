import fs from 'node:fs';import {build} from 'esbuild';
await build({entryPoints:['Arcade2/g1r/lab.mjs'],bundle:true,format:'iife',outfile:'/tmp/blaze-g1r-lab.js',minify:true});
const src=fs.readFileSync('/tmp/blaze-g1r-lab.js','utf8').replace(/<\/script/gi,'<\\/script');
const html=fs.readFileSync('Arcade2/g1r/lab.html','utf8').replace('<script type="module" src="./lab.bundle.js"></script>',()=>'<script>'+src+'</script>');
fs.mkdirSync('Arcade2/g1r/evidence',{recursive:true});fs.writeFileSync('Arcade2/g1r/evidence/Blaze_Hoops_G1R_Contact_Lab.html',html);
