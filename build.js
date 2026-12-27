import { build } from 'esbuild'
import { copyFile, mkdir } from 'node:fs/promises'

await mkdir('dist', {recursive:true})
await build({
  entryPoints:['src/main.js'], outfile:'dist/app.js', bundle:true, minify:true,
  loader:{'.woff2':'file'}, target:'es2022', logLevel:'info', legalComments:'linked'
})
await copyFile('src/index.html','dist/index.html')
for (const font of ['manrope','fraunces']) {
  await copyFile('node_modules/@fontsource-variable/'+font+'/LICENSE', 'dist/'+font+'-LICENSE.txt')
}
