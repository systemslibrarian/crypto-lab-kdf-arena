"""Checks for the take-home kit. Run from the kit's folder: python3 -m unittest discover -s tests"""

import hashlib
import json
import unittest
from collections import Counter

from kit_checks import ROOT, FrameChecks, oracle, run_game

SERVERS = json.loads((ROOT / "fixtures" / "servers.json").read_text(encoding="utf-8"))["cases"]


class KdfArenaTests(FrameChecks, unittest.TestCase):
    EXERCISE = "choose-the-cost"
    SOLUTION = STARTER = "choose_the_cost.py"
    # This program looks only at the time and forgets that the memory has a limit too.
    CONTROL = ('memory = server["ram_kib"] / server["logins_at_once"]', "memory = float(\"inf\")")
    WRONG_ITEMS = (True, "16", 16.0, None, -1, 10**9 + 1, [16])

    def wrong(self, answer):
        return answer * 2

    def test_servers_worked_out_by_hand_are_reproduced(self):
        cases, right = [one["case"] for one in SERVERS], [one["answer"] for one in SERVERS]
        for one in SERVERS:
            with self.subTest(one["why"]):
                self.assertEqual(oracle.choose(one["case"]), one["answer"])
                self.assertEqual(oracle.run_case(one["case"]).answer, one["answer"])
        game = oracle.create_game(self.EXERCISE, cases)
        self.assertEqual(self.program()(run_game.open_oracle(game)[0]), right)

    def test_every_game_makes_sense_and_catches_every_careless_rule(self):
        lists = Counter()
        for _ in range(3000):
            cases = oracle.draw_cases()
            self.assertEqual(Counter(case["kdf"] for case in cases), Counter(oracle.KDFS))
            right = [oracle.choose(case) for case in cases]
            for rule in oracle.CARELESS:
                self.assertNotEqual([oracle.choose(case, rule) for case in cases], right, rule)
            for kdf in ("scrypt", "Argon2id"):
                self.assertLessEqual({"time", "memory"}, {oracle.bound_by(case) for case in cases if case["kdf"] == kdf})
            lists[tuple(right)] += 1
        self.assertEqual(len(lists), 3000)

    def test_the_rule_and_the_measured_cost_agree(self):
        for _ in range(12):
            for case in oracle.draw_cases():
                self.assertEqual(oracle.run_case(case).answer, oracle.choose(case), case)

    def test_the_functions_count_what_they_do(self):
        # PBKDF2 is the real one.
        for iterations in (1, 2, 1000):
            self.assertEqual(oracle.pbkdf2(b"password", b"salt", iterations), (hashlib.pbkdf2_hmac("sha256", b"password", b"salt", iterations), iterations))
        # N = 64 and r = 16: a table of 64 entries with 2 KiB each, filled once and read once.
        self.assertEqual(oracle.table_walk(b"password", b"salt", 64, 16)[1:], (128, 256))
        # 100 KiB with 4 lanes: 96 blocks are used, in each of 3 passes.
        self.assertEqual(oracle.pass_walk(b"password", b"salt", 3, 100, 4)[1:], (96, 288))
        # Other settings give another key.
        self.assertEqual(len({oracle.table_walk(b"password", b"salt", n, 8)[0] for n in (32, 64, 128)}), 3)
        self.assertEqual(len({oracle.pass_walk(b"password", b"salt", passes, 64, 2)[0] for passes in (1, 2, 3)}), 3)


if __name__ == "__main__":
    unittest.main()
