import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';

/** Makes the sample clips once (needs Google Chrome installed). */
export default function globalSetup(): void {
  if (!existsSync(new URL('../../sample/film/clip_1.mp4', import.meta.url))) {
    execFileSync('node', ['scripts/make-sample-film.mjs', '3', '8'], { stdio: 'inherit' });
  }
}
