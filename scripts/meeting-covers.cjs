// Node 22+ and sharp. Never fetch arbitrary search results or replace an
// officer's upload. Input is a local, reviewed {catalogueId: relativeFilename}
// JSON file next to the original publisher assets, outside the published site.
// node scripts/meeting-covers.cjs ../art/approved.json
// node scripts/meeting-covers.cjs                   # inspect deployed assets
const {readFile, readdir, writeFile} = require('node:fs/promises');
const {join, resolve, dirname, basename} = require('node:path');
const {createHash} = require('node:crypto');
const target = join(__dirname, '..', 'meetings', 'covers');
const valid = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

async function compress(bytes) {
  const sharp = require('sharp');
  const image = sharp(bytes, {limitInputPixels: 30000000});
  const meta = await image.metadata();
  if (!['jpeg','png','webp','gif','avif','heif'].includes(meta.format) || meta.pages > 1) {
    throw Error('Expected a single, static raster box front.');
  }
  for (const [size, quality] of [[320,82],[320,75],[288,74],[256,74],[224,72],[192,70]]) {
    const small = await image.clone().rotate()
      .resize(size, size, {fit:'inside', withoutEnlargement:true})
      .webp({quality, effort:5}).toBuffer();
    if (small.length <= 24000) return small;
  }
  throw Error('Thumbnail exceeds 24000 bytes.');
}

async function report() {
  const hashes = new Set();
  let bytes = 0, largest = 0, ranked = 0, addedBytes = 0;
  for (const name of (await readdir(target)).filter(name => name.endsWith('.webp'))) {
    const buf = await readFile(join(target, name));
    const hash = createHash('sha256').update(buf).digest('hex');
    if (hashes.has(hash) || buf.toString('ascii',8,12) !== 'WEBP' || buf.length > 30000) {
      throw Error('Duplicate or invalid cover: ' + name);
    }
    hashes.add(hash);
    bytes += buf.length;
    largest = Math.max(largest, buf.length);
    if (name.startsWith('bgg-')) {
      ranked++;
      addedBytes += buf.length;
    }
  }
  console.log(JSON.stringify({total:hashes.size, bytes, largest, ranked, addedBytes}));
}

async function build(manifest) {
  if (manifest) {
    const file = resolve(manifest);
    const entries = JSON.parse(await readFile(file,'utf8'));
    const pending = [];
    const current = new Set(await readdir(target));
    for (const [id, name] of Object.entries(entries)) {
      if (!valid.test(id) || !/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(name) || basename(name) !== name) {
        throw Error('Invalid catalogue ID or local filename: ' + id);
      }
      const output = id + '.webp';
      const result = await compress(await readFile(join(dirname(file), name)));
      if (!current.has(output)) pending.push([output,result]);
      else if (!(await readFile(join(target,output))).equals(result)) {
        throw Error('Existing cover differs. Review separately: ' + output);
      }
    }
    for (const [output,result] of pending) await writeFile(join(target,output), result, {flag:'wx'});
    console.log('Added ' + pending.length + ' reviewed box fronts.');
  }
  await report();
}
build(process.argv[2]).catch(e => { console.error(e.message); process.exitCode = 1; });
