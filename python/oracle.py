"""The KDF Arena game: eight login servers, and for each one the question which cost setting to use.

Each server has a limit for its memory and a limit for the time of one login. Your job is to find the
largest cost setting that stays within both limits.

This file is a separate Python version of the game on the page. It really runs a function with your
setting and counts two things: how much memory it holds at once, and how much work it does. PBKDF2 is
the real function. Python has no Argon2id, and its scrypt cannot count, so both are replaced by small
functions that walk through memory in the same way: scrypt fills a table and then reads as many entries
from it, and Argon2id goes through all its blocks again in every pass.
"""

import hmac
import secrets
from hashlib import blake2b

from labkit.scenario import Game, Outcome, Round, Rules, shuffled

EXERCISES = ("choose-the-cost",)
KDFS = ["PBKDF2-SHA256"] * 2 + ["scrypt"] * 3 + ["Argon2id"] * 3
CASES = len(KDFS)
SETTING = {"PBKDF2-SHA256": "{} iterations", "scrypt": "N = {}", "Argon2id": "{} KiB of memory"}
SHAPE = "each is a whole number: iterations for PBKDF2, N for scrypt, or memory in KiB for Argon2id."


def _read(item, place):
    if isinstance(item, bool) or not isinstance(item, int):
        raise TypeError(f"Item {place} of your list is not a whole number. {SHAPE[0].upper()}{SHAPE[1:]}")
    if not 0 <= item <= 10**9:
        raise ValueError(f"Item {place} of your list is outside the range from 0 to 1000000000.")
    return item


RULES = Rules("server", SHAPE, _read, lambda prediction, answer: prediction == answer, lambda prediction: f"the setting {prediction}")


# ---------- Running a function and counting ----------

def _block(*parts):
    return blake2b(b"".join(parts)).digest()


def pbkdf2(password, salt, iterations):
    """PBKDF2-HMAC-SHA-256 for one block of 32 bytes, RFC 8018. Returns the key and the iterations."""
    last = hmac.digest(password, salt + (1).to_bytes(4, "big"), "sha256")
    total, count = int.from_bytes(last, "big"), 1
    while count < iterations:
        last = hmac.digest(password, last, "sha256")
        total ^= int.from_bytes(last, "big")
        count += 1
    return total.to_bytes(32, "big"), count


def table_walk(password, salt, n, r):
    """In place of scrypt: fill a table of n entries with 128 * r bytes each, then read n entries, each
    chosen by the entry before. Returns the key, the size of the table in KiB and the KiB computed."""
    table, state, entries = [], _block(password, salt), 0
    for _ in range(n):
        table.append(state)
        state = _block(state)
        entries += 1
    for _ in range(n):
        state = _block(state, table[int.from_bytes(state[:8], "little") % n])
        entries += 1
    return state, len(table) * 128 * r / 1024, entries * 128 * r / 1024


def pass_walk(password, salt, passes, memory, lanes):
    """In place of Argon2id: write all blocks of 1 KiB, and write them again in every later pass. Only a
    multiple of 4 * lanes blocks is used. Returns the key, the KiB in use and the KiB computed."""
    size = memory // (4 * lanes) * 4 * lanes
    table, state, computed = [b""] * size, _block(password, salt, f"{passes} {memory} {lanes}".encode()), 0
    for _ in range(passes):
        for place in range(size):
            state = _block(state, table[int.from_bytes(state[:8], "little") % size], table[place])
            table[place] = state
            computed += 1
    return state, len(table), computed


def measure(case, setting):
    """Run the function of this case with one setting. Returns the memory in KiB and the work."""
    password, salt = b"correct horse battery staple", secrets.token_bytes(16)
    if case["kdf"] == "PBKDF2-SHA256":
        return 0, pbkdf2(password, salt, setting)[1]
    if case["kdf"] == "scrypt":
        return table_walk(password, salt, setting, case["r"])[1:]
    return pass_walk(password, salt, case["passes"], setting, case["lanes"])[1:]


# ---------- The rule, and the careless rules ----------

CARELESS = ["only_the_time_counts", "only_the_memory_counts", "one_login_at_a_time", "r_is_always_8",
            "scrypt_works_once", "one_pass_is_all", "lanes_do_not_matter", "rounds_to_the_nearest"]


def steps_of(case, rule=None):
    """A function that rounds a limit down to an allowed setting, and the next larger allowed setting."""
    if case["kdf"] == "scrypt":
        return (lambda limit: 1 << int(limit).bit_length() - 1), (lambda setting: 2 * setting)
    step = 1000 if case["kdf"] == "PBKDF2-SHA256" else 4 * (1 if rule == "lanes_do_not_matter" else case["lanes"])
    return (lambda limit: int(limit) // step * step), (lambda setting: setting + step)


def choose(case, rule=None):
    """The largest setting on paper. With `rule`, make one of the careless mistakes in CARELESS."""
    down, up = steps_of(case, rule)
    work = case["speed"] * case["time_ms"]
    memory = case["ram_kib"] / (1 if rule == "one_login_at_a_time" else case["logins_at_once"])
    if case["kdf"] == "PBKDF2-SHA256":
        limits = [work]
    else:
        if case["kdf"] == "scrypt":
            entry = 128 * (8 if rule == "r_is_always_8" else case["r"]) / 1024  # KiB for each step of N
            by_time, by_memory = work / (1 if rule == "scrypt_works_once" else 2) / entry, memory / entry
        else:
            by_time, by_memory = work / (1 if rule == "one_pass_is_all" else case["passes"]), memory
        limits = [by_time] * (rule != "only_the_memory_counts") + [by_memory] * (rule != "only_the_time_counts")
    limit, setting = min(limits), down(min(limits))
    return up(setting) if rule == "rounds_to_the_nearest" and up(setting) - limit < limit - setting else setting


# ---------- Drawing the servers ----------

def _pick(items):
    return items[secrets.randbelow(len(items))]


def _random_case(kdf):
    case = {"kdf": kdf, "ram_kib": 256 * (1 + secrets.randbelow(32)), "logins_at_once": 2 + secrets.randbelow(7),
            "time_ms": 10 * (1 + secrets.randbelow(6)), "speed": 8 + secrets.randbelow(57)}
    if kdf == "PBKDF2-SHA256":
        case["speed"] = 100 * (2 + secrets.randbelow(7))
    elif kdf == "scrypt":
        case["r"] = _pick([4, 8, 16])
    else:
        case["passes"], case["lanes"] = 1 + secrets.randbelow(4), _pick([1, 2, 4])
    return case


def bound_by(case):
    """Which limit decides: "time", "memory", or None when both give the same setting."""
    by_time, by_memory = choose(case, "only_the_time_counts"), choose(case, "only_the_memory_counts")
    return "time" if by_time < by_memory else "memory" if by_memory < by_time else None


def draw_cases():
    """Two servers with PBKDF2, three with scrypt and three with Argon2id. For scrypt and for Argon2id,
    both limits decide at least once. All eight careless rules are wrong somewhere."""
    while True:
        cases = [_random_case(kdf) for kdf in shuffled(KDFS)]
        if any(choose(case) < (1000 if case["kdf"] == "PBKDF2-SHA256" else 32) for case in cases):
            continue
        if any({"time", "memory"} - {bound_by(case) for case in cases if case["kdf"] == kdf} for kdf in KDFS[2:]):
            continue
        right = [choose(case) for case in cases]
        if all([choose(case, rule) for case in cases] != right for rule in CARELESS):
            return cases


# ---------- Running it ----------

def _say(number):
    return f"{number:.0f}" if number == int(number) else f"{number:.1f}"


def run_case(case):
    """Run the largest setting that should fit, and the next larger one, and check both limits."""
    best, reports = choose(case), []
    for setting in (best, steps_of(case)[1](best)):
        memory, work = measure(case, setting)
        reports.append((setting, memory * case["logins_at_once"], work / case["speed"]))
    fits = [memory <= case["ram_kib"] and time <= case["time_ms"] for _, memory, time in reports]
    if fits != [True, False]:
        raise RuntimeError("The measured cost does not agree with the rule. Run again.")
    (setting, memory, time), (larger, more, longer) = reports
    used = "almost no memory" if case["kdf"] == "PBKDF2-SHA256" else f"{_say(memory)} of {case['ram_kib']} KiB for {case['logins_at_once']} logins"
    problem = f"{_say(more)} KiB for {case['logins_at_once']} logins" if more > case["ram_kib"] else f"{_say(longer)} ms for one login"
    return Outcome(setting, f"With {SETTING[case['kdf']].format(setting)} the server needs {used}, and {_say(time)} of {case['time_ms']} ms for one login. "
                            f"The next larger setting, {larger}, would need {problem}, which is too much.")


def create_game(exercise, cases=None):
    if exercise not in EXERCISES:
        raise ValueError(f"choose one of: {', '.join(EXERCISES)}")
    cases = cases or draw_cases()
    return Game(RULES, Round({"cases": cases}, [f"server {number}" for number in range(1, len(cases) + 1)],
                             lambda: [run_case(case) for case in cases]))
