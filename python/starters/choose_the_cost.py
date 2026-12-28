def predict(scenario) -> list[int]:
    info = scenario.info()
    answers = []

    for number, server in enumerate(info["cases"], 1):
        print(number, server["kdf"], "| memory:", server["ram_kib"], "KiB for", server["logins_at_once"], "logins at once",
              "| time:", server["time_ms"], "ms, speed", server["speed"])

        if server["kdf"] == "PBKDF2-SHA256":
            # TODO: how many iterations fit? The answer is a multiple of 1000.
            answers.append(1000)
        elif server["kdf"] == "scrypt":
            # TODO: how large can N be, with r = server["r"]? N is a power of two.
            answers.append(2)
        else:
            # TODO: how many KiB of memory fit, with server["passes"] passes?
            # The answer is a multiple of 4 * server["lanes"].
            answers.append(4 * server["lanes"])

    # One cost setting for each server, in this order.
    # For now these are the smallest settings, so every server is far too weak.
    return answers
