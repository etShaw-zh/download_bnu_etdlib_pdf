const fs = require('node:fs');
const vm = require('node:vm');
const manifest = require('../../bnu-etd-extension/manifest.json');
const direct = 'https://etdlib.bnu.edu.cn';
const vpn = 'https://webvpn.bnu.edu.cn/https/77726476706e69737468656265737421f5e345902e322652701dc7a99c406d36e9';
const read = file => fs.readFileSync(`bnu-etd-extension/${file}`, 'utf8');

function runContent(context, source = read('content-script.js')) {
  context.chrome.runtime.getManifest = () => manifest;
  const scripts = manifest.content_scripts.find(entry => entry.js.includes('content-script.js')).js;
  for (const script of scripts) {
    if (script === 'watermark.js' && context.CrowWatermark) continue;
    vm.runInNewContext(script === 'content-script.js' ? source : read(script), context, { filename: script });
  }
}

function runWorker(context) {
  context.chrome.runtime.getManifest = () => manifest;
  // Inline the worker's side-effect imports for the classic Node VM context.
  const worker = read(manifest.background.service_worker).replace(/^import '\.\/(.+)';$/gm, (_, file) => read(file));
  vm.runInNewContext(worker, context);
}

module.exports = { direct, vpn, manifest, runContent, runWorker };
