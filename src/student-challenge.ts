import starter from '../python/starters/choose_the_cost.py?raw';
import solution from '../python/solutions/choose_the_cost.py?raw';
import { mountScenarioPanel } from './challenge/panel';
import { createChooseTheCostGame } from './challenge/choose-the-cost';

export function mountKdfArenaChallenge(panel: HTMLElement): void {
  mountScenarioPanel(panel, {
    lab: 'kdf-arena',
    level: 'Intermediate',
    goal: 'Find the largest cost setting that each login server can afford, within its memory and its time.',
    intro:
      'The benchmark above showed what one setting costs. A real server has the opposite question: it has a fixed amount of memory and a login must not take too long, so how strong can the setting be? Every game has eight servers with different limits and one of three password functions. You write the rule that finds the setting, and then the lab runs its own functions and shows which setting is the largest one that fits.',
    rules:
      'Every game has 8 new servers: two with PBKDF2, three with scrypt and three with Argon2id. In our test of 3,000 games no list of answers came twice, so guessing almost never wins. You win a game when all 8 predictions are right. An exception, a wrong return type or a timeout stops the run as an error, and an error is never counted as a win.',
    exercise: {
      id: 'choose-the-cost',
      label: 'Choose the cost for eight servers',
      description:
        'Each server uses PBKDF2, scrypt or Argon2id to store passwords. It has a limit for its memory, which all logins at the same time must share, and a limit for the time of one login. A larger cost setting makes every guess more expensive for an attacker. Your program must return the largest allowed setting that stays within both limits.',
      inputHint:
        'Return a list of 8 whole numbers, in the order of "cases": the iterations for PBKDF2, N for scrypt, and the memory in KiB for Argon2id.',
      apiHint:
        'def predict(scenario) -> list[int]. Call scenario.info() with nothing between the parentheses. It returns a dictionary with "cases", a list of 8 servers. Each server is a dictionary with "kdf" ("PBKDF2-SHA256", "scrypt" or "Argon2id"), "ram_kib", the memory for all logins together, "logins_at_once", "time_ms", the limit for one login, and "speed", the work that the server does in one millisecond for one login. A scrypt server also has "r". An Argon2id server also has "passes" and "lanes".',
      explanation:
        'The success rate is the percentage of fresh games for which all your settings were right. The result shows that you can work out what a setting costs a server. It does not say that a setting is strong enough for real passwords, and it says nothing about how fast an attacker can guess.',
      card: {
        construction:
          'PBKDF2 repeats a hash. Its work is the number of iterations, and it needs almost no memory. scrypt fills a table of N entries with 128 * r bytes each, and then it reads as many entries from the table. So its work is twice the size of the table. Argon2id goes through its whole memory once in every pass, so its work is the memory times the passes. Work and memory are counted in KiB, and 1 KiB is 1024 bytes.',
        game: '"speed" is counted in iterations per millisecond for PBKDF2, and in KiB per millisecond for scrypt and Argon2id. The iterations must be a multiple of 1000. N must be a power of two. The memory of Argon2id must be a multiple of 4 times "lanes". More lanes do not make a login faster here, because the server uses one processor core for each login. A setting that needs exactly the whole limit is allowed.',
        budget: 'Reading the scenario is free, and you may do it up to 8 times. You get one list of answers per game.',
        predict:
          'Suppose that twice as many people log in at the same time. Before you run anything, decide for which of the three functions the setting must become smaller, and why not for all of them.',
        notes: [
          'The numbers are small, so that a game is fast. Do not use them for real passwords.',
          'The speed of each server is part of the game. The lab also measures the time on your device and writes it into the downloaded record, but it does not use it to judge, because it is different on every device.',
          'In every game, the memory decides for at least one scrypt server and one Argon2id server, and the time decides for at least one of each.',
        ],
        links: [
          { href: 'https://doi.org/10.17487/RFC9106', label: 'RFC 9106, Argon2: choosing the parameters is section 4' },
          { href: 'https://doi.org/10.17487/RFC7914', label: 'RFC 7914, scrypt' },
        ],
      },
      starter,
      solution,
      solutionTitle: 'Two limits, and the smaller one decides',
      prediction: 'Every fresh game is won: 100% success.',
      solutionExplanation:
        'The program works out two limits for each server. The first comes from the memory: the logins that run at the same time share it, so it divides the memory by their number. The second comes from the time: speed times time is the work that one login may use. For scrypt this work pays for filling the table and for reading it. For Argon2id it pays for every pass. The smaller limit decides, and the program rounds it down to an allowed setting. PBKDF2 needs almost no memory, so only the time limits it. This is good for the server, but it also helps an attacker, who can run many PBKDF2 guesses side by side. A program that looks only at the time is wrong in every game here.',
      createGame: () => createChooseTheCostGame(),
    },
    returnShape:
      'In this lab, <code>predict(scenario)</code> returns a list of 8 whole numbers, for example <code>return [30000, 256, 344, 128, 2464, 80, 128, 6000]</code>.',
    classroom: {
      steps: [
        'Run the starter without changing it. Take one scrypt server and work out by hand how large its table can be.',
        'Take one Argon2id server and calculate both limits. Say which one decides.',
        'Finish the program and compare your measured success with your prediction.',
        'Change the solution so that it forgets that several logins run at the same time. Say what would happen to a real server with such a setting on a busy morning.',
        'Two servers have the same time limit. One uses PBKDF2 and one uses Argon2id with a lot of memory. Explain why the second one is harder for an attacker with many processor cores.',
      ],
      handIn: 'Hand in your program, your two calculations, the exported results and your answers to the last two steps.',
    },
  });
}
