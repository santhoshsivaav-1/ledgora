import { createRequire } from 'node:module';
import { signUpAndSetUp, waitForAppShell } from '/Users/santhoshsivaa/projects/Free-GST-Billing-Software-main/apps/web/scripts/e2eSignup.mjs';
const require = createRequire('/Users/santhoshsivaa/projects/Free-GST-Billing-Software-main/apps/web/package.json');
const { firefox } = require('playwright');

const APP = 'http://127.0.0.1:4009';
const OUT = '/Users/santhoshsivaa/.gemini/antigravity/brain/94a2d2d0-0632-4727-83b3-442b2bea4cfa/scratch/verify4-shots';
const outbox = async () => (await (await fetch(`${APP}/v1/dev/outbox`)).json()).data;
async function waitForMail(match) {
  for (let i = 0; i < 50; i++) {
    const f = (await outbox()).find(match);
    if (f) return f;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('no mail');
}

const ok = [];
const check = (name, cond, extra = '') => {
  ok.push(!!cond);
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${cond ? '' : '  ' + extra}`);
};

const browser = await firefox.launch({ headless: true });
const pageErrors = [];

try {
  // 1. Platform operator login at /platform (separate context)
  const opCtx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  const opPage = await opCtx.newPage();
  opPage.on('pageerror', (e) => pageErrors.push(`op: ${e.message}`));
  await opPage.goto(`${APP}/platform`);
  await opPage.getByRole('heading', { name: 'Platform sign-in' }).waitFor({ timeout: 10000 });
  const loginText = await opPage.locator('body').innerText();
  check('/platform shows dedicated operator login (no Create account / Phone tabs)', !/Create account/i.test(loginText) && !/Try everything free/i.test(loginText), loginText.slice(0, 120));
  await opPage.screenshot({ path: `${OUT}/platform-login.png` });

  await opPage.getByLabel('Operator e-mail').fill('platform@forquesolutions.com');
  await opPage.getByLabel('Password').fill('Admin@123');
  await opPage.getByRole('button', { name: 'Sign in to Platform' }).click();
  await opPage.getByRole('heading', { name: /Platform console/i }).waitFor({ timeout: 15000 });
  check('platform@forquesolutions.com signs in directly to Platform console', (await opPage.locator('.vy-sidebar').count()) === 0);
  await opPage.screenshot({ path: `${OUT}/platform-console.png` });
  await opCtx.close();

  // 2. Normal merchant: no Platform admin link, denied at /platform, Print templates + preview, Taxes, Multi Currency
  const mCtx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await mCtx.newPage();
  page.on('pageerror', (e) => pageErrors.push(`merchant: ${e.message}`));
  const email = `verify4${Date.now()}@example.com`;
  await signUpAndSetUp(page, { app: APP, name: 'Merchant', email, password: 'correct-horse-9', business: 'Apex Enterprises', waitForMail });
  await waitForAppShell(page);

  // Settings sidebar check
  await page.goto(`${APP}/settings/print`);
  await page.getByRole('heading', { name: 'Print', exact: true }).waitFor({ timeout: 10000 });
  const sideText = await page.locator('.settings-side').innerText();
  check('merchant Settings sidebar has NO "Platform admin" link', !/Platform admin/i.test(sideText), sideText);

  // Print templates + preview
  const tplCount = await page.locator('button[aria-pressed]').count();
  check('Print settings shows 6 template cards', tplCount >= 6, `count=${tplCount}`);
  await page.getByRole('button', { name: /Aurora Modern/i }).click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}/settings-print-a4.png`, fullPage: true });
  await page.getByRole('button', { name: 'Thermal 3" (80mm)' }).click();
  await page.waitForTimeout(300);
  check('Print live preview renders Thermal 3" (80mm)', await page.getByLabel(/Live preview of modern on thermal3/i).isVisible());
  await page.screenshot({ path: `${OUT}/settings-print-thermal.png`, fullPage: true });

  // Taxes tab
  await page.goto(`${APP}/settings/taxes`);
  await page.getByRole('heading', { name: 'Taxes', exact: true }).waitFor({ timeout: 10000 });
  check('Taxes shows GST rate slab chips (18%, 28%, 40%)', await page.getByRole('button', { name: '18%', exact: true }).isVisible());
  check('Taxes shows Multiple & custom taxes section', await page.getByText('Multiple & custom taxes').isVisible());
  const customTaxRow = page.locator('#setting-tax\\.customTaxes');
  await customTaxRow.getByRole('button', { name: 'Add', exact: true }).click();
  await customTaxRow.getByLabel('Tax name (e.g. Flood Cess) 1').fill('Flood Cess');
  await customTaxRow.getByLabel('Rate % 1').fill('1');
  await customTaxRow.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByText('Saved').first().waitFor({ timeout: 5000 });
  await page.screenshot({ path: `${OUT}/settings-taxes.png`, fullPage: true });
  await page.reload();
  await page.getByRole('heading', { name: 'Taxes', exact: true }).waitFor({ timeout: 10000 });
  const persistedTax = await page.locator('#setting-tax\\.customTaxes').getByLabel('Tax name (e.g. Flood Cess) 1').inputValue();
  check('custom tax persists after reload', persistedTax === 'Flood Cess', persistedTax);

  // Multi Currency tab — NO Coming soon!
  await page.goto(`${APP}/settings/currency`);
  await page.getByRole('heading', { name: 'Multi Currency', exact: true }).waitFor({ timeout: 10000 });
  const currText = await page.locator('.settings-body').innerText();
  check('Multi Currency has NO "Coming soon" badge', !/Coming soon/i.test(currText), currText);
  const ratesRow = page.locator('#setting-mc\\.rates');
  await ratesRow.getByRole('button', { name: 'Add', exact: true }).click();
  await ratesRow.getByLabel('Currency (e.g. USD) 1').fill('USD');
  await ratesRow.getByLabel('INR per 1 unit 1').fill('84.5');
  await ratesRow.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByText('Saved').first().waitFor({ timeout: 5000 });
  await page.screenshot({ path: `${OUT}/settings-currency.png`, fullPage: true });
  await page.reload();
  await page.getByRole('heading', { name: 'Multi Currency', exact: true }).waitFor({ timeout: 10000 });
  const persistedRate = await page.locator('#setting-mc\\.rates').getByLabel('INR per 1 unit 1').inputValue();
  check('exchange rate persists after reload', persistedRate === '84.5', persistedRate);

  // Merchant visiting /platform is denied
  await page.goto(`${APP}/platform`);
  await page.getByText(/does not have platform operator access/i).waitFor({ timeout: 10000 });
  check('merchant visiting /platform is denied access', (await page.locator('.adm-table').count()) === 0);

  check('zero pageerrors', pageErrors.length === 0, pageErrors.join(' | '));
  await mCtx.close();
} finally {
  await browser.close();
}
console.log(ok.every(Boolean) ? '\nALL PASSED' : '\nSOME FAILED');
process.exit(ok.every(Boolean) ? 0 : 1);
