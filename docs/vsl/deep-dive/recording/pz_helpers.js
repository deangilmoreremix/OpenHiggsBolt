exports.open = async (r, page) => {
  await r.goto('/personalization-demo?test=true'); await page.getByText('Find your business').first().waitFor({ timeout: 200000 }); await r.wait(1200);
};
// smooth-scroll the nearest scrollable ancestor of a locator by dy px in steps
exports.scrollBy = async (r, page, loc, dy, ms = 2500) => {
  const h = await loc.elementHandle();
  await h.evaluate(async (e, [dy, ms]) => { let p = e; while (p && !(['auto','scroll'].includes(getComputedStyle(p).overflowY) && p.scrollHeight > p.clientHeight + 5)) p = p.parentElement; if (!p) return; const n = Math.round(ms / 30), s = dy / n; for (let i = 0; i < n; i++) { p.scrollTop += s; await new Promise(r => setTimeout(r, 30)); } }, [dy, ms]);
};
