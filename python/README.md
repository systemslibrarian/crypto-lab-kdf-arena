# KDF Arena Python kit

This kit plays the same game as the
[Challenge on the page](https://systemslibrarian.github.io/crypto-lab-kdf-arena/#challenge),
on your own computer. You need Python 3.10 or newer. There is nothing to install.

## Start here

1. Open `starters/choose_the_cost.py` and read it. It prints the eight servers.
2. Run it. It gives every server the smallest setting, so it wins no games yet.

   ```sh
   python3 run_game.py starters/choose_the_cost.py
   ```

3. Finish the three parts marked with TODO, one for each function.

On Windows, type `py` instead of `python3`.

## The exercise

Eight login servers store passwords. Each one uses one password function, and each one has two limits: how
much memory it has, and how long one login may take. A larger cost setting makes every guess more expensive
for an attacker. Find the largest setting that stays within both limits.

`scenario.info()` returns a dictionary with one entry, `cases`, a list of eight servers. Each server is a
dictionary:

| Name | Value |
| --- | --- |
| `kdf` | `"PBKDF2-SHA256"`, `"scrypt"` or `"Argon2id"` |
| `ram_kib` | the memory of the server for logins, in KiB |
| `logins_at_once` | how many logins run at the same time. All of them must fit into `ram_kib`. |
| `time_ms` | how long one login may take, in milliseconds |
| `speed` | how much work this server does in one millisecond for one login: iterations for PBKDF2, KiB of blocks for scrypt and Argon2id |
| `r` | only for scrypt: the block size r |
| `passes`, `lanes` | only for Argon2id: the number of passes over the memory, and the number of lanes |

What a setting costs:

| Function | Setting | Memory for one login | Work for one login | Allowed settings |
| --- | --- | --- | --- | --- |
| PBKDF2 | iterations | almost none | the iterations | multiples of 1000 |
| scrypt | N | a table of N entries with 128 * r bytes each | the table is filled once and then read once, so twice the table | powers of two |
| Argon2id | memory in KiB | the memory | the memory, once in every pass | multiples of 4 * `lanes` |

1 KiB is 1024 bytes. More lanes do not make a login faster here, because the server uses one processor core
for each login.

`predict(scenario)` must return a list of eight whole numbers, one setting for each server in the same order.

You win a game when all eight settings are right. Every game has two servers with PBKDF2, three with scrypt
and three with Argon2id. For scrypt and for Argon2id, the memory decides at least once and the time decides
at least once. You may call `scenario.info()` up to 8 times per game.

`run_game.py` prints what happened in each game, then your success rate with a 95% interval.
Add `--trials 20` to play more games.

As on the page, your program runs in its own Python process and gets only the methods of the scenario. The
functions run only after your answer is in. For each server the kit runs the largest setting that fits and
the next larger one, and counts the memory and the work of both. Your program may use 4 seconds for each
game. An error, a broken rule or more time than that ends the whole run, and the stopped game is not a win
and not a loss.

The numbers in this game are small, so that a game is fast. Do not use them for real passwords. For real
systems, follow current advice, such as the OWASP Password Storage Cheat Sheet or RFC 9106.

## One difference from the page

The page runs the real PBKDF2, scrypt and Argon2id. Python has no Argon2id, and its scrypt cannot count. So
this kit runs the real PBKDF2, and it replaces the other two by small functions that walk through memory in
the same way and count their steps. They are not safe password functions. The memory, the work and the right
answers are the same.

## What is in the kit

- `starters/`: the program for you to finish.
- `solutions/`: a worked answer. Try it yourself first.
- `oracle.py`: the servers and the functions.
- `run_game.py`: plays the games and counts the wins.
- `labkit/`: the frame of the game, the separate process and small helper functions. You do not need to
  read it.
- `tests/` and `fixtures/`: checks for the kit itself. Run them with
  `python3 -m unittest discover -s tests`.

This is a teaching program and nobody has audited it. Do not use it to store real passwords. Real systems
should use a maintained and reviewed library.
