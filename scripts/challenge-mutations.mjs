/**
 * One deliberate mistake per entry, in the code that decides who wins the Challenge.
 * check-challenge-mutations.mjs applies them one at a time and requires the named test to fail.
 */
export const sourceFile = 'src/challenge/choose-the-cost.ts';
export const testFile = 'src/challenge';

const frame = 'src/challenge/scenario-game.ts';
const byHand = "reproduces every setting that was calculated by hand, with the functions of the benchmark";

export const mutations = [
  // The win and lose check.
  { name: 'a game with a wrong prediction is won', owner: 'is won only when every prediction is right', file: frame,
    before: 'won: right === cases.length',
    after: 'won: right >= cases.length - 1' },
  { name: 'a wrong prediction counts as right', owner: "is won in fresh games by staying within both limits, and never when only the time counts",
    before: "prediction === answer,",
    after: "prediction !== answer," },
  // The lab's own outcome.
  { name: "the next larger setting wins", owner: byHand,
    before: "    answer: setting,\n",
    after: "    answer: larger,\n" },
  { name: "the lanes do not matter", owner: byHand,
    before: "rule === 'lanesDoNotMatter' ? 1 : one.lanes",
    after: "1" },
  { name: "half a step for PBKDF2", owner: byHand,
    before: ": 1000;",
    after: ": 500;" },
];
