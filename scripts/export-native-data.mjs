import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { RAW } from '../src/data/mcuData.js';
import { DC_RAW } from '../src/data/dcData.js';
import { XMEN_RAW } from '../src/data/xmenData.js';
import { SONY_RAW } from '../src/data/sonyData.js';

const posterManifest = JSON.parse(await readFile('public/posters/posters.json', 'utf8'));
const pinnedPosters = { 134: '134-cloak-and-dagger-s1.jpg', 143: '143-cloak-and-dagger-s2.jpg', 5022: '5022-superman-v2.jpg' };
const withPoster = (item, universe) => {
  const poster = pinnedPosters[item.id] || posterManifest.byId?.[String(item.id)] || posterManifest.byTitle?.[item.title] || '';
  return { ...item, universe, posterUrl: poster ? 'https://mcu-viewing-order.vercel.app/posters/' + encodeURIComponent(poster) : '' };
};

const catalog = [
  ...RAW.map(item => withPoster(item, 'marvel')),
  ...DC_RAW.map(item => withPoster(item, 'dc')),
  ...XMEN_RAW.map(item => withPoster(item, 'xmen')),
  ...SONY_RAW.map(item => withPoster(item, 'sony')),
];
await mkdir('android/app/src/main/assets', { recursive: true });
await writeFile('android/app/src/main/assets/catalog.json', JSON.stringify(catalog));
console.log(`Exported ${catalog.length} titles for the native Android app.`);
