import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';

const FILM = new URL('../../sample/film/clip_1.mp4', import.meta.url).pathname;

async function tap(page: Page, name: string | RegExp): Promise<void> {
  await page.locator('.tagger').getByRole('button', { name }).click();
}

test('open film, tag 3 possessions, undo one, export the play log', async ({ page }) => {
  await page.goto('/');
  await page.fill('#opponent', 'Riverside Hawks');
  await page.setInputFiles('input[type=file][accept*=".mp4"]', FILM);
  await expect(page.getByText('Ready: clip_1.mp4')).toBeVisible();
  await page.getByRole('button', { name: 'Start watching' }).click();
  await page.waitForFunction(() => (document.querySelector('video')?.readyState ?? 0) >= 1);

  // 1: Baseline out of bounds, inbounder by number pad, new play name, finisher, made 3.
  await tap(page, 'They have the ball');
  await tap(page, 'Baseline out of bounds');
  await tap(page, 'Type a number…');
  await page.locator('.numpad-key', { hasText: /^5$/ }).click();
  await page.getByRole('button', { name: 'OK', exact: true }).click();
  await tap(page, '+ New play name…');
  await page.getByLabel('Play name').fill('Box');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await tap(page, 'Type a number…');
  await page.keyboard.press('3');
  await page.keyboard.press('Enter');
  await tap(page, 'Made 3');
  await expect(page.locator('.toast').last()).toContainText('Saved ✓ #1');

  // 2: keyboard only: they have the ball, half court, man, Box (1), skip finisher, turnover.
  for (const key of ['1', '1', '1', '1', 's', '5']) await page.keyboard.press(key);
  await expect(page.locator('.toast').last()).toContainText('Saved ✓ #2');

  // 3: their defense, full-court press, 1-2-1-1, forced turnover.
  await tap(page, "We're watching their defense");
  await tap(page, 'Full-court press');
  await tap(page, '1-2-1-1 press');
  await tap(page, 'Forced turnover');
  await expect(page.locator('.tag-row')).toHaveCount(3);

  await page.getByRole('button', { name: /^Undo/ }).click();
  await expect(page.locator('.tag-row')).toHaveCount(2);

  // Export from Home.
  await page.getByRole('button', { name: 'Home' }).click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download play log (.csv)' }).click(),
  ]);
  const csv = await readFile((await download.path())!, 'utf8');
  const lines = csv.trim().split(/\r?\n/);
  expect(lines[0]).toBe('num,film,t,GAME,O/D,SITUATION,DEFENSE,PLAY,INBOUNDER,PLAYER,RESULT,PTS,SHOT ZONE,COVERAGE,DEFENDER,NOTE');
  expect(lines).toHaveLength(3);
  expect(lines[1]).toMatch(/^1,clip_1\.mp4,[\d.]+,Riverside Hawks,O,BLOB,,Box,5,3,Make 3,3,,,,$/);
  expect(lines[2]).toMatch(/^2,clip_1\.mp4,[\d.]+,Riverside Hawks,O,Half Court,Man,Box,,,TO,0,,,,$/);

  // Autosave: reload and the game is still there.
  await page.reload();
  await expect(page.getByText('Continue where you left off')).toBeVisible();
  const card = page.locator('.recent-card', { hasText: 'Riverside Hawks' });
  await expect(card).toContainText('2 tags');
  await card.click();
  await expect(page.locator('.recent-current')).toContainText('Riverside Hawks');
  await expect(page.getByText('Open "clip_1.mp4" again to keep watching.')).toBeVisible();
});
