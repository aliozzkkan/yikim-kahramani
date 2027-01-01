// npm --prefix tools ci && npm --prefix tools run build
import { build } from 'esbuild';
import { readFileSync, readdirSync, mkdirSync, writeFileSync, renameSync } from 'node:fs';
import { dirname, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = path => readFileSync(resolve(root, path), 'utf8');
const mime = {
  '.ktx2':'image/ktx2','.wasm':'application/wasm','.js':'application/javascript', '.woff2':'font/woff2', '.svg':'image/svg+xml', '.jpg':'image/jpeg',
  '.webp':'image/webp', '.png':'image/png', '.bin':'application/octet-stream',
  '.glb':'model/gltf-binary', '.json':'application/json', '.wav':'audio/wav',
};
const encode = path => readFileSync(resolve(root,path)).toString('base64');
const data = path => 'data:' + mime[extname(path)] + ';base64,' + encode(path);

async function bundle(name) {
  const result = await build({
    absWorkingDir:root, entryPoints:[name + '.js'], write:false,
    bundle:true, format:'esm', platform:'browser', target:'es2022', minify:true,
    alias:{ three:resolve(root, 'vendor/three.module.min.js') },
    external:['https://*'],
    define:name==='sim' ? { 'import.meta.url':'self.gameURL' } : {},
    plugins:[{
      name:'portable',
      setup(api) {
        api.onResolve({filter:/^\.\.?\/resources\.js$/}, () => ({path:resolve(root,'tools/portable-resources.js')}));
        // Sürümlü ve sürümsüz içe aktarımlar aynı modül örneğini paylaşır.
        api.onResolve({filter:/^\..*\.js\?v=\d+$/}, a => ({path:resolve(a.resolveDir,a.path.split('?')[0])}));
      },
    }],
  });
  return result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
}

const [menu,sim,sound] = await Promise.all(['menu','sim','sound-bank'].map(bundle));
const files = ['vendor/basis_transcoder.js','vendor/basis_transcoder.wasm','city.json','istanbul.json','manhattan.json',
  'docs/istiklal/arena-181.jpg','docs/istiklal/plan.json','docs/istiklal/taksim.json','docs/istiklal/taksim-182.jpg','docs/lab-187.jpg','docs/kul-meydani.jpg','docs/test-sahasi.jpg','docs/capitol-records.jpg','docs/istanbul-bogaz.jpg','docs/manhattan-midtown.jpg'];
for (const folder of ['assets','assets/art','sounds']) {
  for (const entry of readdirSync(resolve(root,folder),{withFileTypes:true})) {
    if (entry.isFile() && mime[extname(entry.name)] && !entry.name.endsWith('.svg'))
      files.push(folder + '/' + entry.name);
  }
}
const packed = files.map(path =>
  `<script type="application/octet-stream" id="packed-${path}" data-mime="${mime[extname(path)]}">${encode(path)}</script>`);
for (const [id,source] of [['sim',sim],['sound-bank',sound]])
  packed.push(`<script type="text/plain" id="packed-${id}">${source}</script>`);
const notices = ['LICENSE','vendor/LICENSE.three','vendor/LICENSE.basis','vendor/LICENSE.smaa','vendor/LICENSE.meshopt','vendor/LICENSE.rapier','assets/fonts/LICENSE.barlow','assets/fonts/LICENSE.inter'];
packed.push(`<script type="text/plain" id="licences">${notices.map(read).join('\n')}</script>`);
packed.push(`<script type="module">${menu}</script>`);

const html = read('index.html')
  .replace(/<script type="importmap">[\s\S]*?<\/script>/, '')
  .replace(/<link rel="stylesheet" href="([^"]+)">/g, (_,path) => {
    const css = read(path.split('?')[0]).replace(/url\("([^"]+)"\)/g, (_,font) => `url("${data(font)}")`);
    return '<style>' + css + '</style>';
  })
  .replaceAll('assets/mark.svg', data('assets/mark.svg'))
  .replace(/<script type="module" src="menu\.js[^"]*"><\/script>/, () => packed.join('\n'));
if (!html.includes('id="packed-sim"') || /<script [^>]*src=/.test(html)) throw Error('Giriş betiği paketlenemedi');
const out = resolve(root, 'dist/Yikim-Kahramani.html');
mkdirSync(dirname(out), { recursive:true });
writeFileSync(out + '.tmp', html);
renameSync(out + '.tmp', out);
console.log(out, (Buffer.byteLength(html)/1048576).toFixed(1), 'MiB');
