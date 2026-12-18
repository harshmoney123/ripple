import { test, expect } from '@playwright/test';
import { parseEnvelope } from '../../src/review/events';

test('private Rift cards follow OS changes without persisting titles or opening a webcam', async ({ page }) => {
  const token = 'a'.repeat(64);
  let title = 'Local test window';
  let intent: unknown;
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => { localStorage.setItem('webcam','opened'); throw Error(); };
  });
  await page.route('**/api/desk/jarvis/**', async route => {
    const req = route.request();
    expect(req.headers().authorization).toBe('Bearer '+token);
    if (req.url().endsWith('/windows')) return route.fulfill({json:{ok:true,armed:true,workspaces:[],
      windows:title ? [{id:{pid:45,idx:1},title,is_focused:true}] : []}});
    if (req.url().endsWith('/action')) {
      intent = req.postDataJSON();
      return route.fulfill({json:{ok:true}});
    }
    return route.fulfill({status:503});
  });
  await page.goto('/?mode=desk&test=1');
  page.once('dialog', d => d.accept(token));
  await page.getByRole('button',{name:'Rift',exact:true}).click();
  const card = page.locator('.dk-world [data-rift-window]');
  await expect(card).toContainText(title);
  await card.getByRole('button').dispatchEvent('click');
  await expect.poll(() => intent).toBeTruthy();
  expect(parseEnvelope(intent)).toMatchObject({ok:true,event:{event_type:'card_intent',payload:{ids:['45:1'],eui_action:'focus'}}});
  await page.getByLabel('Window to modify').selectOption('45:1');
  await page.getByRole('button',{name:'right',exact:true}).click();
  await expect.poll(() => parseEnvelope(intent)).toMatchObject({ok:true,event:{payload:{eui_action:'move-right',ids:['45:1']}}});
  title = 'Private rename';
  await expect(card).toContainText(title);
  expect(await page.evaluate(() => JSON.stringify((window as any).__desk.board()))).not.toContain(title);
  title = '';
  await expect(card).toHaveCount(0);
  await page.getByTestId('toggle-cam3d').click();
  await page.mouse.move(400,350);
  await expect(page.getByTestId('cam-overlay')).toHaveAttribute('data-state','error');
  expect(await page.evaluate(() => localStorage.getItem('webcam'))).toBeNull();
});
