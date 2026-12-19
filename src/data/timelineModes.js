import { RAW } from './mcuData';

export const TIMELINE_MODES = [
  { id: 'release', label: 'Release Order', description: 'The original theatrical, streaming, and television release sequence.' },
];

export const TIMELINE_MODE_IDS = new Set(TIMELINE_MODES.map((m) => m.id));

// Canonical expanded MCU viewing order supplied for the app default.
// Curated placements preserve the narrative sequence and its additional-viewing inserts.
// Other catalogue entries remain available and are appended after the curated sequence.
export const DEFAULT_VIEWING_ORDER = [
  "Captain America: The First Avenger",
  "Agent Carter (One-Shot)",
  "Agent Carter S1 & S2",
  "Iron Man",
  "The Incredible Hulk",
  "Iron Man 2",
  "The Consultant",
  "A Funny Thing Happened on the Way to Thor's Hammer",
  "Thor",
  "The Avengers",
  "Item 47",
  "Agents of SHIELD S1 Eps 1–7",
  "Thor: The Dark World",
  "Agents of SHIELD S1 Eps 8–12",
  "Iron Man 3",
  "Agents of SHIELD S1 Eps 13–15",
  "All Hail the King",
  "Agents of SHIELD S1 Ep 16",
  "Captain America: The Winter Soldier",
  "Agents of SHIELD S1 Eps 17–22 & S2 Eps 1–2",
  "Guardians of the Galaxy",
  "Agents of SHIELD S2 Ep 3",
  "Guardians of the Galaxy Vol. 2",
  "I Am Groot S1 & S2",
  "Agents of SHIELD S2 Eps 4–5",
  "Agents of SHIELD S2 Eps 6–19",
  "Daredevil S1",
  "Jessica Jones S1",
  "Avengers: Age of Ultron",
  "Agents of SHIELD S2 Eps 20–22",
  "WHiH Newsfront S1",
  "Ant-Man",
  "Daredevil S2",
  "Luke Cage S1",
  "Agents of SHIELD S3 Eps 1–10",
  "Iron Fist S1",
  "Agents of SHIELD S3 Eps 11–14",
  "WHiH Newsfront S2 Ep 1",
  "Agents of SHIELD S3 Eps 15–16",
  "WHiH Newsfront S2 Ep 2",
  "Agents of SHIELD S3 Eps 17–18",
  "WHiH Newsfront S2 Eps 3–5",
  "The Defenders S1",
  "Agents of SHIELD S3 Ep 19",
  "Captain America: Civil War",
  "Agents of SHIELD S3 Eps 20–22",
  "Black Widow",
  "Black Panther",
  "Eyes of Wakanda S1",
  "Inhumans S1",
  "Spider-Man: Homecoming",
  "The Punisher S1",
  "Doctor Strange",
  "Cloak & Dagger S1",
  "Agents of SHIELD S4 Eps 1–8",
  "Agents of SHIELD: Slingshot S1",
  "Agents of SHIELD S4 Eps 9–22",
  "Jessica Jones S2",
  "Agents of SHIELD S5 Eps 1–10",
  "Luke Cage S2",
  "Iron Fist S2",
  "Daredevil S3",
  "Cloak & Dagger S2",
  "Thor: Ragnarok",
  "Agents of SHIELD S5 Eps 11–13",
  "Runaways S1 & S2 & S3 Eps 1–4",
  "The Punisher S2",
  "Jessica Jones S3",
  "Ant-Man and the Wasp",
  "Agents of SHIELD S5 Eps 14–18",
  "Avengers: Infinity War",
  "Agents of SHIELD S5 Eps 19–22",
  "Runaways S3 Eps 5–10",
  "Agents of SHIELD S6 & S7",
  "Captain Marvel",
  "Avengers: Endgame",
  "WandaVision S1",
  "The Falcon & the Winter Soldier S1",
  "Spider-Man: Far From Home",
  "The Daily Bugle S1 & S2",
  "Spider-Man: No Way Home",
  "Hawkeye S1",
  "The Guardians of the Galaxy Holiday Special",
  "Loki S1",
  "What If...? S1",
  "Marvel Zombies S1",
  "What If...? S2",
  "What If...? S3",
  "Ant-Man & the Wasp: Quantumania",
  "Loki S2",
  "The Incredible Hulk (1977) S1–S5",
  "Spider-Man and His Amazing Friends S1–S3",
  "Blade",
  "Blade II",
  "Blade: Trinity",
  "Daredevil (2003)",
  "Elektra",
  "Fantastic Four (2005)",
  "Fantastic Four: Rise of the Silver Surfer",
  "Ghost Rider (2007)",
  "Ghost Rider: Spirit of Vengeance",
  "Hulk (2003)",
  "The Punisher (2004)",
  "Punisher: War Zone",
  "Deadpool & Wolverine",
  "Thor: Love and Thunder",
  "Guardians of the Galaxy Vol. 3",
  "Black Panther: Wakanda Forever",
  "Moon Knight S1",
  "Ironheart S1",
  "Shang-Chi and the Legend of the Ten Rings",
  "Doctor Strange in the Multiverse of Madness",
  "Agatha All Along S1",
  "Eternals",
  "She-Hulk: Attorney at Law S1",
  "Ms. Marvel S1",
  "The Marvels",
  "Secret Invasion S1",
  "Echo S1",
  "Daredevil: Born Again S1",
  "Daredevil: Born Again S2",
  "Daredevil: Born Again S3",
  "Wonder Man S1",
  "Captain America: Brave New World",
  "Thunderbolts*",
  "The Fantastic Four: First Steps",
  "The Punisher: One Last Kill",
  "Spider-Man: Brand New Day",
  "VisionQuest",
  "Avengers: Doomsday",
  "Avengers: Secret Wars",
  "Werewolf by Night",
  "Your Friendly Neighborhood Spider-Man S1",
  "Your Friendly Neighborhood Spider-Man S2",
  "Helstrom S1"
];

const DEFAULT_VIEWING_ORDER_RANK = new Map(DEFAULT_VIEWING_ORDER.map((title, index) => [title, index + 1]));

// Existing data contains a few combined entries where the requested sequence splits
// episodes/credits into multiple placements. Keep those entries intact so IDs and
// progress tracking are not broken, while placing the combined record at its first
// requested position.
const DEFAULT_TITLE_ALIASES = new Map([
  // Agent Carter is stored as two season records but occupies one consecutive
  // position in the curated Reddit order.
  ['Agent Carter S1', 'Agent Carter S1 & S2'],
  ['Agent Carter S2', 'Agent Carter S1 & S2'],
  ['I Am Groot S1', 'I Am Groot S1 & S2'],
  ['I Am Groot S2', 'I Am Groot S1 & S2'],

  // Agents of S.H.I.E.L.D. episode blocks use descriptive catalogue titles.
  // The first block is stored under the shorter series title in RAW.
  ['Agents of SHIELD', 'Agents of SHIELD S1 Eps 1–7'],

  // The Reddit sequence groups the final two seasons in one viewing slot.
  ['Agents of SHIELD S6', 'Agents of SHIELD S6 & S7'],
  ['Agents of SHIELD S7', 'Agents of SHIELD S6 & S7'],

  // Keep existing exact-name aliases for catalogue entries that share a slot.
  ['Daredevil S1', 'Daredevil S1'],
  ['Daredevil S2', 'Daredevil S2'],
  ['Daredevil S3', 'Daredevil S3'],
  ['The Falcon & the Winter Soldier S1', 'The Falcon & the Winter Soldier S1'],
]);

const defaultRankForItem = (item) => {
  const direct = DEFAULT_VIEWING_ORDER_RANK.get(item.title);
  if (direct) return direct;
  const alias = DEFAULT_TITLE_ALIASES.get(item.title);
  if (alias) return DEFAULT_VIEWING_ORDER_RANK.get(alias) || null;
  return null;
};

// `order` is the app's existing default list ranking. Apply the new canonical order
// only to MCU RAW entries; non-MCU universes retain their existing order untouched.
// Unlisted MCU titles are appended after the curated sequence by phase.
RAW.forEach((item) => {
  const rank = defaultRankForItem(item);
  if (rank) {
    item.order = rank;
  } else {
    const phase = Number(item.phase) || 99;
    const originalOrder = Number(item.order) || 0;
    item.order = 1000 + phase * 1000 + originalOrder;
  }
});

// Stable title keys keep ordering and guidance intact when display metadata changes.
export const STORY_ORDER_OVERRIDES = new Map([
  ['Captain America: The First Avenger', 10], ['Agent Carter (One-Shot)', 11], ['Agent Carter S1', 12], ['Agent Carter S2', 13],
  ['Captain Marvel', 20], ['Iron Man', 30], ['Iron Man 2', 40], ['The Incredible Hulk', 45],
  ['A Funny Thing Happened on the Way to Thor\'s Hammer', 50], ['Thor', 60], ['The Consultant', 70], ['The Avengers', 80], ['Item 47', 90],
  ['Iron Man 3', 100], ['Thor: The Dark World', 110], ['Guardians of the Galaxy', 120], ['Guardians of the Galaxy Vol. 2', 130],
  ['Avengers: Age of Ultron', 140], ['Ant-Man', 150], ['Captain America: Civil War', 160], ['Black Widow', 170], ['Black Panther', 180],
  ['Spider-Man: Homecoming', 190], ['Doctor Strange', 200], ['Thor: Ragnarok', 210], ['Ant-Man and the Wasp', 220], ['Avengers: Infinity War', 230], ['Avengers: Endgame', 240],
  ['Loki S1', 250], ['WandaVision S1', 260], ['The Falcon & the Winter Soldier S1', 270], ['Spider-Man: Far From Home', 280], ['Spider-Man: No Way Home', 290],
  ['Doctor Strange in the Multiverse of Madness', 300], ['Hawkeye S1', 310], ['Moon Knight S1', 320], ['Black Panther: Wakanda Forever', 330], ['Echo S1', 340],
  ['Ms. Marvel S1', 350], ['Thor: Love and Thunder', 360], ['Werewolf by Night', 370], ['Guardians Holiday Special', 380], ['Ant-Man & the Wasp: Quantumania', 390],
  ['Guardians of the Galaxy Vol. 3', 400], ['Loki S2', 410], ['The Marvels', 420], ['Deadpool & Wolverine', 430], ['Agatha All Along S1', 440],
  ['Daredevil: Born Again S1', 450], ['Captain America: Brave New World', 460], ['Thunderbolts*', 470], ['The Fantastic Four: First Steps', 480], ['Avengers: Doomsday', 490], ['Avengers: Secret Wars', 500],
]);

// Disney+ Countdown to Avengers: Doomsday collection, updated November 2026.
// Loki is split into its two app entries; VisionQuest is the latest addition.
// Extended editorial Doomsday watch path. This intentionally goes beyond the
// shorter Disney+ promotional collection: it includes key character introductions,
// team/family setup, multiverse context, the confirmed crossover leads, and Doomsday
// itself as the finale. Keep every title identical to its catalog entry.
export const DOOMSDAY_COUNTDOWN_TITLES = new Set([
  // Core Avengers foundation
  'Captain America: The First Avenger',
  'The Avengers',
  'Captain America: The Winter Soldier',
  'Avengers: Age of Ultron',
  // Returning Avengers and character introductions
  'Ant-Man',
  'Captain America: Civil War',
  'Black Panther',
  'Thor',
  'Thor: Ragnarok',
  'Ant-Man and the Wasp',
  'Avengers: Infinity War',
  'Avengers: Endgame',
  // Multiverse and returning character threads
  'Loki S1',
  'Loki S2',
  'Shang-Chi and the Legend of the Ten Rings',
  'Spider-Man: No Way Home',
  'Doctor Strange in the Multiverse of Madness',
  'Black Panther: Wakanda Forever',
  'Captain America: Brave New World',
  'Deadpool & Wolverine',
  'Thunderbolts*',
  'The Fantastic Four: First Steps',
  'VisionQuest',
  // The event itself must be the final entry in its own countdown
  'Avengers: Doomsday',
]);

// Curated legacy Fox X-Men prerequisites for Doomsday.
// X-Men (2000) establishes Xavier, Magneto, Cyclops, and Mystique;
// X2 introduces Nightcrawler; The Last Stand introduces Kelsey Grammer's Beast.
// Days of Future Past and the other Fox entries are intentionally excluded from
// the core countdown: their Doomsday relevance is speculative or supplementary.
// Deadpool & Wolverine is already included in the main MCU countdown.
// Universe scoping prevents the 2028 MCU reboot from matching X-Men (2000).
export const DOOMSDAY_COUNTDOWN_XMEN_TITLES = new Set([
  'X-Men',
  'X2: X-Men United',
  'X-Men: The Last Stand',
]);

export const DOOMSDAY_COUNTDOWN_XMEN_ORDER = new Map([
  ['X-Men', 100],
  ['X2: X-Men United', 101],
  ['X-Men: The Last Stand', 102],
]);

// A broader, clearly labelled editorial preparation path for Secret Wars.
// Marvel has not published a separate official Secret Wars countdown playlist.
export const SECRET_WARS_PREP_TITLES = new Set([
  // Only titles that exist in this catalogue and meaningfully lead into Secret Wars.
  // Legacy Fox/Sony films are not silently mapped to the new 2028 MCU X-Men reboot.
  'Captain America: The First Avenger', 'Iron Man', 'The Avengers',
  'Captain America: The Winter Soldier', 'Guardians of the Galaxy',
  'Avengers: Age of Ultron', 'Captain America: Civil War', 'Doctor Strange',
  'Thor: Ragnarok', 'Avengers: Infinity War', 'Avengers: Endgame', 'Loki S1',
  'WandaVision S1', 'Spider-Man: No Way Home',
  'Doctor Strange in the Multiverse of Madness', 'Loki S2',
  'Deadpool & Wolverine', 'The Marvels', 'Thunderbolts*',
  'The Fantastic Four: First Steps', 'Avengers: Doomsday',
]);

// Title-specific notes intentionally call out major prerequisite and post-credit spoilers.
// Sources consulted: Marvel.com release guides, Disney+ MCU timeline, and Marvel Studios
// post-credit scene coverage (accessed 2026-09-01). Keep this map concise and actionable.
export const SPOILER_GUIDANCE = {
  'Captain Marvel': { label: 'Post-credit spoiler', note: 'The post-credit scene takes place after Avengers: Infinity War. Watch the credits only after Infinity War if you want to avoid that spoiler.', watchAfter: 'Avengers: Infinity War' },
  'Black Widow': { label: 'Post-credit spoiler', note: 'Skip the post-credit scene when watching Black Widow. Watch it after Avengers: Endgame and immediately before Hawkeye S1; it introduces Yelena’s next story and avoids spoiling the Blip-era timeline.', watchAfter: 'Avengers: Endgame' },
  'The Consultant': { label: 'Placement note', note: 'Watch after Iron Man 2 and before A Funny Thing Happened on the Way to Thor’s Hammer / Thor. It expands the Incredible Hulk post-credit scene and clarifies Stark’s consultant role.', watchAfter: 'Iron Man 2' },
  'Ant-Man and the Wasp': { label: 'Post-credit spoiler', note: 'Watch the film in its narrative-order position, but skip its post-credit scene until immediately after Avengers: Infinity War. The scene reveals the Snap before the main story reaches it.', watchAfter: 'Avengers: Infinity War' },
  'A Funny Thing Happened on the Way to Thor\'s Hammer': { label: 'Short placement', note: 'Watch after Iron Man 2 and before Thor; it leads into Coulson’s arrival at the hammer site.', watchAfter: 'Iron Man 2' },
  'Peter’s To-Do List': { label: 'Short placement', note: 'Watch after Spider-Man: Homecoming; it is a short set during Peter’s Homecoming-era story.', watchAfter: 'Spider-Man: Homecoming' },
  'Avengers: Endgame': { label: 'Saga spoiler', note: 'Watch Avengers: Infinity War immediately before this. It continues directly from the Snap cliffhanger.', watchAfter: 'Avengers: Infinity War' },
  'Avengers: Secret Wars': { label: 'Finale prerequisite', note: 'Watch Avengers: Doomsday first; Secret Wars is the concluding chapter of the two-part Avengers event.', watchAfter: 'Avengers: Doomsday' },
  'Avengers: Infinity War': { label: 'Saga milestone', note: 'This begins the two-part Thanos finale. The earlier Avengers and Guardians films provide important character and Infinity Stone context.', watchTitles: ['Avengers: Age of Ultron', 'Guardians of the Galaxy Vol. 2'], watchAfter: 'Avengers: Age of Ultron' },
  'Spider-Man: Far From Home': { label: 'Endgame aftermath', note: 'Watch Avengers: Endgame first. The story directly follows its world-changing events and deals with their aftermath.', watchAfter: 'Avengers: Endgame' },
  'Spider-Man: No Way Home': { label: 'Multiverse prerequisite', note: 'Watch Far From Home first. For the major legacy reveals, watch the earlier live-action Spider-Man films before this.', watchAfter: 'Spider-Man: Far From Home' },
  'Doctor Strange: Multiverse of Madness': { label: 'Story prerequisite', note: 'Watch WandaVision and Spider-Man: No Way Home first. Both connect directly to major characters and story elements here.', watchAfter: 'WandaVision S1' },
  'Thor: Love and Thunder': { label: 'Story prerequisite', note: 'Watch Thor: Ragnarok, Avengers: Infinity War, and Avengers: Endgame first. The film continues Thor’s story after those events.', watchTitles: ['Thor: Ragnarok', 'Avengers: Infinity War', 'Avengers: Endgame'], watchAfter: 'Avengers: Endgame' },
  'Guardians of the Galaxy Vol. 3': { label: 'Emotional prerequisite', note: 'Watch Guardians Vol. 1–2, Infinity War, Endgame, and the Holiday Special first. These establish the Guardians’ relationships and recent history.', watchTitles: ['Guardians of the Galaxy', 'Guardians of the Galaxy Vol. 2', 'Avengers: Infinity War', 'Avengers: Endgame', 'The Guardians of the Galaxy Holiday Special'], watchAfter: 'The Guardians of the Galaxy Holiday Special' },
  'The Marvels': { label: 'Character prerequisite', note: 'Watch Captain Marvel, WandaVision, and Ms. Marvel first. Carol Danvers, Monica Rambeau, and Kamala Khan’s stories converge here.', watchTitles: ['Captain Marvel', 'WandaVision S1', 'Ms. Marvel S1'], watchAfter: 'Ms. Marvel S1' },
  'Hawkeye S1': { label: 'Character spoiler', note: 'Watch Avengers: Endgame and Black Widow first; Yelena’s story continues from Black Widow’s post-credit scene.', watchAfter: 'Black Widow' },
  'Ant-Man & the Wasp: Quantumania': { label: 'Kang introduction', note: 'Watch Ant-Man, Ant-Man & the Wasp, and Avengers: Endgame first. The film introduces a major new Kang storyline.', watchTitles: ['Ant-Man', 'Ant-Man and the Wasp', 'Avengers: Endgame'], watchAfter: 'Avengers: Endgame' },
  'Deadpool & Wolverine': { label: 'Legacy prerequisite', note: 'For the full experience, watch Deadpool, Deadpool 2, and Logan first. Familiarity with the X-Men film universe adds context to its multiverse story.', watchAfter: 'Deadpool 2' },
  'Iron Man 2': { label: 'Avengers setup', note: 'This is part of the early Avengers buildup and introduces characters and technology that return in The Avengers.', watchAfter: 'Iron Man' },
  'Iron Man 3': { label: 'Avengers aftermath', note: 'Watch The Avengers first. This story follows Tony in the aftermath of the Battle of New York.', watchAfter: 'The Avengers' },
  'Thor: The Dark World': { label: 'Infinity Saga setup', note: 'Watch The Avengers first. Its story follows the Battle of New York and expands the Infinity Stone storyline.', watchAfter: 'The Avengers' },
  'Guardians of the Galaxy': { label: 'Cosmic introduction', note: 'This largely stands on its own and introduces the cosmic side of the MCU and a major Infinity Stone storyline.', watchAfter: 'The Avengers' },
  'Avengers: Age of Ultron': { label: 'Direct sequel', note: 'Watch The Avengers first. This continues the team’s story and establishes character and Infinity Saga threads that matter later.', watchAfter: 'The Avengers' },
  'Captain America: Civil War': { label: 'Major turning point', note: 'Watch The Avengers and Age of Ultron first. The fallout from both films drives the conflict between the heroes.', watchAfter: 'Avengers: Age of Ultron' },
  'Black Panther': { label: 'Civil War aftermath', note: 'Watch Captain America: Civil War first; T’Challa and Wakanda are introduced there, and this story follows the aftermath.', watchAfter: 'Captain America: Civil War' },
  'Spider-Man: Homecoming': { label: 'Character introduction', note: 'Watch Captain America: Civil War first; Peter Parker makes his MCU debut there.', watchAfter: 'Captain America: Civil War' },
  'Doctor Strange': { label: 'Credits matter', note: 'Stay through the credits. The post-credit scenes connect Doctor Strange to Thor: Ragnarok and the wider Infinity Saga.', watchAfter: 'Avengers: Age of Ultron' },
  'Thor: Ragnarok': { label: 'Infinity War lead-in', note: 'Its ending leads directly into Avengers: Infinity War. Watch through the credits for additional setup.', watchAfter: 'Doctor Strange' },
  'Black Panther: Wakanda Forever': { label: 'Character aftermath', note: 'Watch Black Panther and Avengers: Endgame first; this story follows the loss of T’Challa and the wider aftermath of the earlier films.', watchAfter: 'Black Panther' },
  'Guardians of the Galaxy Vol. 2': { label: 'Credits setup', note: 'Watch Guardians Vol. 1 first and stay through the credits; several scenes set up later Guardians stories.', watchAfter: 'Guardians of the Galaxy' },
};

const normalizeGuidanceTitle = (value) => String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

const GUIDANCE_TITLE_ALIASES = {
  'civil war': 'Captain America: Civil War',
  'winter soldier': 'Captain America: The Winter Soldier',
  'catws': 'Captain America: The Winter Soldier',
  'infinity war': 'Avengers: Infinity War',
  'endgame': 'Avengers: Endgame',
  'age of ultron': 'Avengers: Age of Ultron',
  'guardians vol 1': 'Guardians of the Galaxy',
  'guardians vol 2': 'Guardians of the Galaxy Vol. 2',
  'far from home': 'Spider-Man: Far From Home',
  'no way home': 'Spider-Man: No Way Home',
  'wandavision': 'WandaVision S1',
  'doctor strange in the multiverse of madness': 'Doctor Strange in the Multiverse of Madness',
  'ant man and the wasp': 'Ant-Man & the Wasp',
  'ant man films': 'Ant-Man',
  'avengers': 'The Avengers',
  'captain america history': 'Captain America: The First Avenger',
};

const GUIDANCE_GENERIC_PREREQUISITES = /^(none|none standalone.*|none mostly standalone.*|none \(.*|general mcu knowledge.*|all .* films|all phase .*|all previous mcu films|phase .*|avengers movies|guardians films|multiverse concept|previous shield seasons)$/i;

function resolveGuidanceTitles(prereq) {
  if (!prereq || GUIDANCE_GENERIC_PREREQUISITES.test(String(prereq).trim())) return [];
  const titles = [];
  const parts = String(prereq).split(/,|\\band\\b/i).map(part => part.trim()).filter(Boolean);
  for (const part of parts) {
    const key = normalizeGuidanceTitle(part);
    if (!key || GUIDANCE_GENERIC_PREREQUISITES.test(part)) continue;
    const aliased = GUIDANCE_TITLE_ALIASES[key];
    const match = RAW.find(entry => normalizeGuidanceTitle(entry.title) === normalizeGuidanceTitle(aliased || part));
    if (match && !titles.includes(match.title)) titles.push(match.title);
  }
  return titles;
}

export function getTitleGuidance(item) {
  if (!item) return null;
  const specific = SPOILER_GUIDANCE[item.title];
  if (specific) {
    const watchTitles = specific.watchTitles || (specific.watchAfter ? [specific.watchAfter] : []);
    return { ...specific, watchTitles };
  }
  const watchTitles = resolveGuidanceTitles(item.prereq);
  if (!watchTitles.length) return null;
  return {
    label: 'Watch before this',
    note: `For the intended story context, watch ${watchTitles.join(', ')} first.`,
    watchTitles,
    watchAfter: watchTitles.join(', '),
  };
}
export const MULTIVERSE_BRANCH_TAGS = { main: ['MCU Sacred Timeline'], whatif: ['What If Branch'], legacy: ['Legacy Universe Branch'] };


// Explicit display-order maps keep both curated lists in their intended sequence.
// Doomsday follows the official Disney+ Countdown playlist; Secret Wars is a
// broader editorial multiverse preparation path, not a second official playlist.
export const DOOMSDAY_COUNTDOWN_ORDER = new Map([...DOOMSDAY_COUNTDOWN_TITLES].map((title,index)=>[title,index+1]));
export const SECRET_WARS_PREP_ORDER = new Map([...SECRET_WARS_PREP_TITLES].map((title,index)=>[title,index+1]));
