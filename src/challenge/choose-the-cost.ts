/**
 * Challenge game: choose the cost setting for eight login servers.
 *
 * Every server uses one password KDF and has two limits: its memory, which all logins share, and the
 * time for one login. The student finds the largest cost setting that stays within both. Then the lab
 * runs its own benchmark functions with the right setting and with the next larger one, and checks
 * the memory and the work that they report. The speed of a server is part of the scenario, because a
 * clock gives another result on every device. The clock time of this device is only recorded.
 */
import type { StudentGame } from 'crypto-lab-hidden-bit/experiments';

import { runArgon2id, runPBKDF2, runScrypt, type BenchResult, type KDFParams } from '../bench.ts';
import { createScenarioGame, pick, randomBelow, shuffled, type Outcome, type ScenarioRules } from './scenario-game.ts';

interface Server {
  /** Memory for all logins together, in KiB. */
  readonly ram_kib: number;
  readonly logins_at_once: number;
  readonly time_ms: number;
  /** Work in one millisecond for one login: iterations, or KiB of blocks. */
  readonly speed: number;
}
export type Case =
  | (Server & { readonly kdf: 'PBKDF2-SHA256' })
  | (Server & { readonly kdf: 'scrypt'; readonly r: number })
  | (Server & { readonly kdf: 'Argon2id'; readonly passes: number; readonly lanes: number });
export type KdfName = Case['kdf'];

export const KDFS: readonly KdfName[] = [
  'PBKDF2-SHA256', 'PBKDF2-SHA256', 'scrypt', 'scrypt', 'scrypt', 'Argon2id', 'Argon2id', 'Argon2id',
];

const SHAPE = 'each is a whole number: iterations for PBKDF2, N for scrypt, or memory in KiB for Argon2id.';

export const rules: ScenarioRules<number> = {
  exercise: 'choose-the-cost',
  noun: 'server',
  shape: SHAPE,
  read(item, place) {
    if (typeof item !== 'number' || !Number.isInteger(item)) throw new Error(`Item ${place} of your list is not a whole number. E${SHAPE.slice(1)}`);
    if (item < 0 || item > 1e9) throw new Error(`Item ${place} of your list is outside the range from 0 to 1000000000.`);
    return item;
  },
  agrees: (prediction, answer) => prediction === answer,
  say: (prediction) => `the setting ${prediction}`,
  toWire: (value) => value,
};

/* ---------- On paper ---------- */

export const CARELESS = [
  'onlyTheTimeCounts', // a password KDF only has to be slow
  'onlyTheMemoryCounts',
  'oneLoginAtATime', // forgets that all logins share the memory
  'rIsAlways8',
  'scryptWorksOnce', // forgets that the table is filled and then read
  'onePassIsAll',
  'lanesDoNotMatter', // rounds down to a multiple of 4
  'roundsToTheNearest',
] as const;
export type CarelessRule = (typeof CARELESS)[number];

/** The allowed settings of a case: rounding down to one, and the next larger one. */
function stepsOf(one: Case, rule?: CarelessRule): { readonly down: (limit: number) => number; readonly up: (setting: number) => number } {
  if (one.kdf === 'scrypt') {
    return {
      down: (limit) => {
        let n = 1;
        while (2 * n <= limit) n *= 2;
        return n;
      },
      up: (setting) => 2 * setting,
    };
  }
  const step = one.kdf === 'Argon2id' ? 4 * (rule === 'lanesDoNotMatter' ? 1 : one.lanes) : 1000;
  return { down: (limit) => Math.floor(limit / step) * step, up: (setting) => setting + step };
}

/** The largest setting within both limits. With `rule`, make one careless mistake. */
export function choose(one: Case, rule?: CarelessRule): number {
  const work = one.speed * one.time_ms;
  const memory = one.ram_kib / (rule === 'oneLoginAtATime' ? 1 : one.logins_at_once);
  let byTime = work;
  let byMemory = Infinity; // PBKDF2 needs almost no memory
  if (one.kdf === 'scrypt') {
    const entry = (128 * (rule === 'rIsAlways8' ? 8 : one.r)) / 1024; // KiB for each step of N
    byTime = work / (rule === 'scryptWorksOnce' ? 1 : 2) / entry;
    byMemory = memory / entry;
  } else if (one.kdf === 'Argon2id') {
    byTime = work / (rule === 'onePassIsAll' ? 1 : one.passes);
    byMemory = memory;
  }
  if (one.kdf !== 'PBKDF2-SHA256' && rule === 'onlyTheTimeCounts') byMemory = Infinity;
  if (one.kdf !== 'PBKDF2-SHA256' && rule === 'onlyTheMemoryCounts') byTime = Infinity;
  const limit = Math.min(byTime, byMemory);
  const { down, up } = stepsOf(one, rule);
  const setting = down(limit);
  return rule === 'roundsToTheNearest' && up(setting) - limit < limit - setting ? up(setting) : setting;
}

export interface Reading {
  readonly right: number;
  readonly careless: Readonly<Record<CarelessRule, number>>;
}

export function readCase(one: Case): Reading {
  const careless = Object.fromEntries(CARELESS.map((rule) => [rule, choose(one, rule)])) as Record<CarelessRule, number>;
  return { right: choose(one), careless };
}

/* ---------- Drawing ---------- */

function randomCase(kdf: KdfName): Case {
  const server = {
    ram_kib: 256 * (1 + randomBelow(32)),
    logins_at_once: 2 + randomBelow(7),
    time_ms: 10 * (1 + randomBelow(6)),
    speed: kdf === 'PBKDF2-SHA256' ? 100 * (2 + randomBelow(7)) : 8 + randomBelow(57),
  };
  if (kdf === 'scrypt') return { kdf, ...server, r: pick([4, 8, 16]) };
  if (kdf === 'Argon2id') return { kdf, ...server, passes: 1 + randomBelow(4), lanes: pick([1, 2, 4]) };
  return { kdf, ...server };
}

/** Which limit decides, or null when both give the same setting. */
export function boundBy(one: Case): 'time' | 'memory' | null {
  const byTime = choose(one, 'onlyTheTimeCounts');
  const byMemory = choose(one, 'onlyTheMemoryCounts');
  return byTime < byMemory ? 'time' : byMemory < byTime ? 'memory' : null;
}

/** For scrypt and for Argon2id both limits decide at least once, and every careless rule is wrong somewhere. */
export function drawCases(): Case[] {
  for (;;) {
    const cases = shuffled(KDFS).map(randomCase);
    if (cases.some((one) => choose(one) < (one.kdf === 'PBKDF2-SHA256' ? 1000 : 32))) continue;
    const decided = (kdf: KdfName, limit: 'time' | 'memory') => cases.some((one) => one.kdf === kdf && boundBy(one) === limit);
    if (!(['scrypt', 'Argon2id'] as const).every((kdf) => decided(kdf, 'time') && decided(kdf, 'memory'))) continue;
    const reading = cases.map(readCase);
    if (CARELESS.every((rule) => reading.some((one) => one.careless[rule] !== one.right))) return cases;
  }
}

/* ---------- Running it ---------- */

/** Run the lab's own benchmark function with one setting. */
function measure(one: Case, setting: number): Promise<BenchResult> {
  const input: KDFParams = { password: 'correct horse battery staple', salt: crypto.getRandomValues(new Uint8Array(16)), outputLength: 32 };
  if (one.kdf === 'scrypt') return runScrypt(input, setting, one.r, 1);
  if (one.kdf === 'Argon2id') return runArgon2id(input, one.passes, setting, one.lanes);
  return runPBKDF2(input, setting);
}

/** The work of one run, from the parameters and the memory that the lab reports for it. */
function workOf({ kdf, params, memoryNominalKB }: BenchResult): number {
  if (kdf === 'scrypt') return 2 * memoryNominalKB; // the table is filled once and read once
  if (kdf === 'Argon2id') return Number(params.time) * memoryNominalKB;
  return Number(params.iterations);
}

const short = (value: number): string => (Number.isInteger(value) ? String(value) : value.toFixed(1));

const SETTING: Record<KdfName, (setting: number) => string> = {
  'PBKDF2-SHA256': (setting) => `${setting} iterations`,
  scrypt: (setting) => `N = ${setting}`,
  Argon2id: (setting) => `${setting} KiB of memory`,
};

export async function runCase(one: Case): Promise<Outcome<number>> {
  const setting = choose(one);
  const larger = stepsOf(one).up(setting);
  const costs = [];
  for (const each of [setting, larger]) {
    const result = await measure(one, each);
    costs.push({ memory: result.memoryNominalKB * one.logins_at_once, time: workOf(result) / one.speed, clock: result.timeMs });
  }
  const [best, next] = costs as [(typeof costs)[number], (typeof costs)[number]];
  const fits = ({ memory, time }: { memory: number; time: number }) => memory <= one.ram_kib && time <= one.time_ms;
  if (!fits(best) || fits(next)) throw new Error('The measured cost does not agree with the rule. Run again.');
  const all = `for ${one.logins_at_once} logins`;
  const used = one.kdf === 'PBKDF2-SHA256' ? 'almost no memory' : `${short(best.memory)} of ${one.ram_kib} KiB ${all}`;
  const problem = next.memory > one.ram_kib ? `${short(next.memory)} KiB ${all}` : `${short(next.time)} ms for one login`;
  return {
    answer: setting,
    why: `With ${SETTING[one.kdf](setting)} the server needs ${used}, and ${short(best.time)} of ${one.time_ms} ms for one login. The next larger setting, ${larger}, would need ${problem}, which is too much.`,
    evidence: { kdf: one.kdf, memory_for_all_logins_kib: best.memory, server_time_ms: Number(best.time.toFixed(2)), clock_time_on_this_device_ms: Number(best.clock.toFixed(2)) },
  };
}

/** One fresh game for the browser Challenge. */
export function createChooseTheCostGame(cases: readonly Case[] = drawCases()): StudentGame<number[]> {
  return createScenarioGame(rules, {
    info: { cases: cases.map((one) => ({ ...one })) },
    names: cases.map((_, place) => `server ${place + 1}`),
    run: async () => {
      const outcomes: Outcome<number>[] = [];
      for (const one of cases) outcomes.push(await runCase(one));
      return outcomes;
    },
  });
}
