def predict(scenario) -> list[int]:
    return [largest_setting(server) for server in scenario.info()["cases"]]


def largest_setting(server):
    # What one login may use. The logins that run at the same time share the memory.
    memory = server["ram_kib"] / server["logins_at_once"]
    work = server["speed"] * server["time_ms"]

    if server["kdf"] == "PBKDF2-SHA256":
        return work // 1000 * 1000  # only the time counts, because it needs almost no memory

    if server["kdf"] == "scrypt":
        table = 128 * server["r"] / 1024  # KiB of table for each step of N
        # The table is filled once and read once, so it is twice the work.
        limit = min(memory / table, work / (2 * table))
        n = 1
        while 2 * n <= limit:
            n = 2 * n  # N must be a power of two
        return n

    # Argon2id goes through its whole memory in every pass.
    limit = min(memory, work / server["passes"])
    step = 4 * server["lanes"]
    return int(limit // step) * step
