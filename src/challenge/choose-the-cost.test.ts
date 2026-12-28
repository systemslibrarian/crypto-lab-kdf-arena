import { describe, expect, it } from 'vitest';

import fixture from '../../python/fixtures/servers.json';
import { boundBy, CARELESS, createChooseTheCostGame, drawCases, readCase, runCase, type Case } from './choose-the-cost.ts';

/** Servers with settings calculated by hand. The Python kit reproduces the same file. */
const byHand = fixture.cases as unknown as { why: string; case: Case; answer: number }[];

/** A student's program, written again here from the rules of the game: try every allowed setting in turn. */
const judge = (cases: readonly Case[], onlyTheTimeCounts = false): number[] =>
  cases.map((one) => {
    const fits = (setting: number): boolean => {
      let memory = 1;
      let work = setting;
      if (one.kdf === 'scrypt') {
        memory = (setting * 128 * one.r) / 1024;
        work = 2 * memory;
      } else if (one.kdf === 'Argon2id') {
        memory = setting;
        work = one.passes * memory;
      }
      return work <= one.speed * one.time_ms && (onlyTheTimeCounts || memory * one.logins_at_once <= one.ram_kib);
    };
    let setting = one.kdf === 'scrypt' ? 2 : one.kdf === 'Argon2id' ? 4 * one.lanes : 1000;
    const step = setting;
    const larger = (value: number) => (one.kdf === 'scrypt' ? 2 * value : value + step);
    while (fits(larger(setting))) setting = larger(setting);
    return setting;
  });

describe('Choose the cost Challenge', () => {
  it('reproduces every setting that was calculated by hand, with the functions of the benchmark', async () => {
    expect(byHand).toHaveLength(8);
    for (const { why, case: one, answer } of byHand) {
      expect((await runCase(one)).answer, why).toBe(answer);
      expect(readCase(one).right, why).toBe(answer);
    }
    expect(judge(byHand.map((one) => one.case))).toEqual(byHand.map((one) => one.answer));
  });

  it('gives the program the eight servers and nothing about the outcome', async () => {
    const cases = drawCases();
    expect(await createChooseTheCostGame(cases).oracles.info!(null)).toEqual({ cases });
  });

  it('is won in fresh games by staying within both limits, and never when only the time counts', async () => {
    for (let trial = 0; trial < 8; trial += 1) {
      const cases = drawCases();
      const game = createChooseTheCostGame(cases);
      expect(await game.finish(game.parseResult(judge(cases)))).toMatchObject({ won: true, title: 'All 8 predictions are right' });
      const careless = createChooseTheCostGame(cases);
      const lost = await careless.finish(careless.parseResult(judge(cases, true)));
      expect(lost.won).toBe(false);
      expect(lost.detail).toMatch(/^Your program predicted the setting \d+\. .* logins, which is too much\. /);
    }
  }, 30_000);

  it('lets each limit decide for scrypt and Argon2id, and all eight careless rules fail every time', () => {
    const lists = new Set<string>();
    for (let draw = 0; draw < 1000; draw += 1) {
      const cases = drawCases();
      const reading = cases.map(readCase);
      const right = reading.map((one) => one.right);
      expect(judge(cases)).toEqual(right);
      expect(cases.map((one) => one.kdf).sort().join()).toBe('Argon2id,Argon2id,Argon2id,PBKDF2-SHA256,PBKDF2-SHA256,scrypt,scrypt,scrypt');
      for (const kdf of ['scrypt', 'Argon2id']) {
        const limits = cases.filter((one) => one.kdf === kdf).map(boundBy);
        expect(limits).toEqual(expect.arrayContaining(['time', 'memory']));
      }
      expect(CARELESS).toHaveLength(8);
      for (const rule of CARELESS) expect(reading.map((one) => one.careless[rule]), rule).not.toEqual(right);
      lists.add(right.join());
    }
    expect(lists.size).toBeGreaterThan(997);
  });

  it('says what the setting costs and which limit the next larger one breaks', async () => {
    const whys = await Promise.all([1, 6, 0].map(async (place) => (await runCase(byHand[place]!.case)).why));
    expect(whys).toEqual([
      'With N = 512 the server needs 2048 of 2048 KiB for 4 logins, and 25.6 of 60 ms for one login. The next larger setting, 1024, would need 4096 KiB for 4 logins, which is too much.',
      'With 400 KiB of memory the server needs 2000 of 2000 KiB for 5 logins, and 50 of 50 ms for one login. The next larger setting, 408, would need 2040 KiB for 5 logins, which is too much.',
      'With 7000 iterations the server needs almost no memory, and 23.3 of 25 ms for one login. The next larger setting, 8000, would need 26.7 ms for one login, which is too much.',
    ]);
  });
});
