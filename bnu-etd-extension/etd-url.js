// Shared by the isolated content script and the extension service worker.
globalThis.CrowEtd = (() => {
  const direct = 'https://etdlib.bnu.edu.cn';
  // Match the same WebVPN resource as the manifest, without the trailing wildcard.
  const vpn = chrome.runtime.getManifest().content_scripts
    .flatMap(entry => entry.matches)
    .find(pattern => pattern.startsWith('https://webvpn.bnu.edu.cn/https/'))
    .slice(0, -2);
  const roots = [direct, vpn];

  function page({ origin, pathname }) {
    const address = origin + pathname;
    const base = roots.find(root => address.startsWith(root + '/'));
    if (!base) return null;
    const path = address.slice(base.length);
    return { base, path, isReader: /^\/read\/pdfindex[^/]*\.jsp$/.test(path) };
  }

  function imageHref(url, location) {
    // Some reader images still have an absolute campus URL. Leave proxied
    // images, blob URLs and other resources exactly as the browser resolved them.
    if (url.href.startsWith(direct + '/') && page(location)?.base === vpn) {
      return vpn + url.href.slice(direct.length);
    }
    return url.href;
  }

  return { page, imageHref };
})();
