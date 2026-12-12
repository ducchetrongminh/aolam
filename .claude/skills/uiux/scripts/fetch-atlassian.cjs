// Render a JS-only atlassian.design page with Chromium and print its text.
// Usage: node fetch-atlassian.cjs https://atlassian.design/components/<name>/usage
// Needs playwright (pre-installed in cloud sessions). Prints main content, up to 8000 chars.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  await p.goto(process.argv[2], { waitUntil: 'load', timeout: 45000 });
  await p.waitForSelector('h1', { timeout: 20000 }).catch(() => console.log('no h1'));
  await p.waitForTimeout(6000);
  const t = await p.evaluate(() => {
    const h = document.querySelector('h1');
    let root = h; while (root && root.innerText.length < 800 && root.parentElement) root = root.parentElement;
    return root ? root.innerText : document.body.innerText;
  });
  console.log(t.slice(0, 8000));
  await b.close();
})();
