import { mkdir, writeFile } from 'node:fs/promises';
import { RAW } from '../src/data/mcuData.js';
import { DC_RAW } from '../src/data/dcData.js';
import { XMEN_RAW } from '../src/data/xmenData.js';
import { SONY_RAW } from '../src/data/sonyData.js';

const catalog = [
  ...RAW.map(item => ({ ...item, universe: 'marvel' })),
  ...DC_RAW.map(item => ({ ...item, universe: 'dc' })),
  ...XMEN_RAW.map(item => ({ ...item, universe: 'xmen' })),
  ...SONY_RAW.map(item => ({ ...item, universe: 'sony' })),
];
await mkdir('android/app/src/main/assets', { recursive: true });
await writeFile('android/app/src/main/assets/catalog.json', JSON.stringify(catalog));
console.log(`Exported ${catalog.length} titles for the native Android app.`);
