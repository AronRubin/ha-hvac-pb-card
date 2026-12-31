import { mkdir, rm, writeFile } from 'node:fs/promises';
import { chromium, type Page } from '@playwright/test';
import sharp from 'sharp';
import { preview } from 'vite';
import { PLAIN, STARTS, toQuery, type Blueprint } from './builder/Blueprint.ts';

// The pictures in the README, taken from the built demo: `npm run pictures`. Only invented homes are in them.
const FOLDER = 'docs/pictures';
const CAPTION = 46;
const STEPS_PER_SECOND = 8;

/** Where the house is, with the headline over it and without the card's border and round corners. */
async function houseOn(page: Page, house: Blueprint) {
  const card = await open(page, house);
  await page.addStyleTag({ content: '#stage { --ha-card-border-radius: 0; }' });
  const [frame, picture] = [(await card.boundingBox())!, (await card.locator('.picture').boundingBox())!];
  const top = Math.ceil(frame.y) + 1;
  return { x: Math.ceil(frame.x) + 1, y: top, width: Math.floor(frame.width) - 2, height: Math.floor(picture.y + picture.height) - top };
}

/** Makes pictures of unlike heights one height, by adding sky. */
async function level(picture: Buffer, height: number): Promise<Buffer> {
  const { height: now } = await sharp(picture).metadata();
  return sharp(picture).extend({ top: Math.max(0, height - now), extendWith: 'copy' }).toBuffer();
}

const tallest = async (pictures: Buffer[]) => Math.max(...(await Promise.all(pictures.map((one) => sharp(one).metadata()))).map(({ height }) => height));

/** One house growing step by step, and then two that are built quite differently. */
const GROWING: [caption: string, house: Partial<Blueprint>][] = [
  ['A furnace', { cooling: false }],
  ['+ air conditioning', {}],
  ['+ a second zone', { zones: 2 }],
  ['+ two more zones', { zones: 4 }],
  ['+ a heater in the study', { zones: 4, spaceHeater: true }],
  ['… and somebody opened a window', { zones: 4, spaceHeater: true, trouble: 'window' }],
  ['Or a heat pump with backup heat', { heating: 'heat_pump', zones: 2, weather: 'freezing' }],
  ['Or no ducts at all', { heating: 'none', wallUnit: true, spaceHeater: true }],
];

const server = await preview({ configFile: 'vite.demo.config.ts', build: { outDir: '../demo-dist' }, preview: { port: 4193 } });
const address = server.resolvedUrls!.local[0]!;
const browser = await chromium.launch();

async function open(page: Page, house: Blueprint) {
  await page.goto(`${address}?${toQuery(house) || 'zones=1'}`);
  const card = page.locator('#stage hvac-card:not(.coming)');
  await card.waitFor();
  return card;
}

try {
  await rm(FOLDER, { recursive: true, force: true });
  await mkdir(FOLDER, { recursive: true });

  for (const theme of ['light', 'dark'] as const) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 1400 }, deviceScaleFactor: 2, reducedMotion: 'reduce', colorScheme: theme });
    await (await open(page, STARTS[0]!.blueprint)).screenshot({ path: `${FOLDER}/card-${theme}.png` });
    await page.close();
  }

  const still = await browser.newPage({ viewport: { width: 1280, height: 1400 }, deviceScaleFactor: 2, reducedMotion: 'reduce', colorScheme: 'light' });
  const gallery: [string, Buffer][] = [];
  for (const { name, blueprint } of STARTS)
    gallery.push([name.toLowerCase().replaceAll(' ', '-'), await still.screenshot({ clip: await houseOn(still, blueprint) })]);
  const highest = await tallest(gallery.map(([, picture]) => picture));
  for (const [name, picture] of gallery) await sharp(await level(picture, highest)).webp({ quality: 82 }).toFile(`${FOLDER}/${name}.webp`);
  await sharp(gallery.find(([name]) => name === 'four-zones')![1]).png({ palette: true }).toFile(`${FOLDER}/social.png`);

  const shots: { picture: Buffer; strip: Buffer }[] = [];
  const page = await browser.newPage({ viewport: { width: 1280, height: 1400 }, deviceScaleFactor: 1.5, colorScheme: 'light' });
  for (const [caption, house] of GROWING) {
    const clip = await houseOn(page, { ...PLAIN, ...house });
    await page.evaluate(([text, width, height]) => {
      const strip = document.createElement('div');
      strip.id = 'caption';
      strip.textContent = text;
      strip.style.cssText = `position:fixed;inset:0 auto auto 0;z-index:9;width:${width}px;height:${height}px;display:grid;place-items:center;font:500 19px Roboto;color:#fff;background:#26364b`;
      document.body.append(strip);
    }, [caption, clip.width, CAPTION] as const);
    const strip = await page.locator('#caption').screenshot();
    for (let n = 0; n < STEPS_PER_SECOND * 1.5; n++) {
      const next = Date.now() + 1000 / STEPS_PER_SECOND;
      shots.push({ picture: await page.screenshot({ clip }), strip });
      await new Promise((done) => setTimeout(done, Math.max(0, next - Date.now())));
    }
  }
  const high = await tallest(shots.map(({ picture }) => picture));
  const frames = await Promise.all(shots.map(async ({ picture, strip }) =>
    sharp(await level(picture, high)).extend({ bottom: CAPTION * 1.5 }).composite([{ input: strip, top: high, left: 0 }]).png().toBuffer()));
  await writeFile(`${FOLDER}/growing.webp`, await sharp(frames, { join: { animated: true } }).webp({ quality: 62, effort: 4, loop: 0, delay: frames.map(() => 1000 / STEPS_PER_SECOND) }).toBuffer());
  await sharp(frames[STEPS_PER_SECOND * 1.5 * 5]!).webp({ quality: 82 }).toFile(`${FOLDER}/growing-still.webp`);
} finally {
  await browser.close();
  await server.close();
}
