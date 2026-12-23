"""A seeded random source whose results do not depend on the Python version."""

import random
from typing import Any


class StableRandom(random.Random):
    """Python only guarantees random() for a given seed, so shuffle and choice are built on it."""

    def choice(self, seq: Any) -> Any:
        return seq[int(self.random() * len(seq))]

    def shuffle(self, x: Any) -> None:
        for i in reversed(range(1, len(x))):
            j = int(self.random() * (i + 1))
            x[i], x[j] = x[j], x[i]

    def chance(self, probability: float) -> bool:
        return self.random() < probability

    def between(self, low: int, high: int) -> int:
        """Return a whole number from low to high, both included."""
        return low + int(self.random() * (high - low + 1))
