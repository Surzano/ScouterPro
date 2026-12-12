// Makes short sample clips (H.264 MP4) in sample/film/ using the installed Chrome.
// Usage: node scripts/make-sample-film.mjs [count] [seconds]
import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';

const count = Number(process.argv[2] ?? 3);
const seconds = Number(process.argv[3] ?? 8);
const outDir = new URL('../sample/film/', import.meta.url);
await mkdir(outDir, { recursive: true });

const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage();
await page.setContent('<canvas width="640" height="360"></canvas>');

for (let n = 1; n <= count; n++) {
  const base64 = await page.evaluate(async ({ n, seconds }) => {
    const canvas = document.querySelector('canvas');
    const ctx = canvas.getContext('2d');
    const type = 'video/mp4;codecs=avc1';
    if (!MediaRecorder.isTypeSupported(type)) throw new Error('This Chrome cannot record MP4');
    const recorder = new MediaRecorder(canvas.captureStream(30), { mimeType: type, videoBitsPerSecond: 600_000 });
    const chunks = [];
    recorder.ondataavailable = (e) => chunks.push(e.data);
    const done = new Promise((r) => (recorder.onstop = r));
    const start = performance.now();
    recorder.start();
    await new Promise((resolve) => {
      const draw = () => {
        const t = (performance.now() - start) / 1000;
        ctx.fillStyle = '#1f5130';
        ctx.fillRect(0, 0, 640, 360);
        ctx.strokeStyle = '#e5e7eb';
        ctx.lineWidth = 4;
        ctx.strokeRect(20, 20, 600, 320);
        ctx.beginPath(); ctx.arc(320, 180, 50, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = '#c2410c';
        ctx.beginPath(); ctx.arc(60 + ((t * 90) % 520), 180 + Math.sin(t * 4) * 80, 14, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 40px sans-serif';
        ctx.fillText(`Clip ${n}`, 40, 70);
        ctx.fillText(`${t.toFixed(1)}s`, 480, 70);
        if (t < seconds) requestAnimationFrame(draw); else resolve();
      };
      draw();
    });
    recorder.stop();
    await done;
    const buf = new Uint8Array(await new Blob(chunks).arrayBuffer());
    let bin = '';
    for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
    return btoa(bin);
  }, { n, seconds });
  const file = new URL(`clip_${n}.mp4`, outDir);
  await writeFile(file, Buffer.from(base64, 'base64'));
  console.log('wrote', file.pathname);
}
await browser.close();
