// Render a JS-only atlassian.design page with Chromium; print text with images inlined.
// Usage: node fetch-atlassian.cjs <component|foundations/page> [outDir]
//   e.g. node fetch-atlassian.cjs inline-edit references/atlassian/img
// Prints markdown-ish text; each image becomes ![alt](outDir/<file>) and is saved to outDir.
// LOOK at the saved images (Read tool) - Do/Don't meaning is in the picture, not the caption.
// Needs playwright (pre-installed in cloud sessions).
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
(async () => {
  const name = process.argv[2];
  const out = process.argv[3] || 'img';
  const url = name.startsWith('foundations/') ? `https://atlassian.design/${name}` : `https://atlassian.design/components/${name}/usage`;
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
  await p.goto(url, { waitUntil: 'load', timeout: 45000 });
  await p.waitForSelector('h1', { timeout: 20000 });
  await p.waitForTimeout(6000);
  const imgs = await p.evaluate(() => {
    const h = document.querySelector('h1');
    let root = h; while (root.parentElement && root.innerText.length < 800) root = root.parentElement;
    const list = [];
    root.querySelectorAll('img').forEach((img, i) => {
      list.push({ src: img.src, alt: img.alt });
      img.before(document.createTextNode(`\n[[IMG${i}]]\n`));
    });
    window.__text = root.innerText;
    return list;
  });
  let text = await p.evaluate(() => window.__text);
  fs.mkdirSync(out, { recursive: true });
  for (let i = 0; i < imgs.length; i++) {
    const src = imgs[i].src;
    let file, body;
    if (src.startsWith('data:')) {
      const m = src.match(/^data:image\/([a-z+]+)(;base64)?,(.*)$/s);
      file = `${name.replace(/\W+/g, '-')}-inline-${i}.${m[1].replace('svg+xml', 'svg')}`;
      body = m[2] ? Buffer.from(m[3], 'base64') : Buffer.from(decodeURIComponent(m[3]));
    } else {
      file = path.basename(new URL(src).pathname).replace(/-[0-9a-f]{32}/, '');
      body = await (await p.request.get(src)).body();
    }
    fs.writeFileSync(path.join(out, file), body);
    text = text.replace(`[[IMG${i}]]`, `![${imgs[i].alt}](${path.join(out, file)})`);
  }
  console.log(`Source: ${url}\n`); console.log(text);
  await b.close();
})();
