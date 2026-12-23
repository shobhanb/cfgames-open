"""Outcomes of the original assignment code, recorded before the rules were split out.

They were produced by running heat_assignments/service.py from commit 0074d27 on
random_weekend(seed), with StableRandom(seed) in place of the random module. A mismatch means
athletes or judges would land in different heats than they used to, so do not re-record these
to make a test pass unless the assignment rules were meant to change.
"""

# Seeds small enough to read. Heats are numbered in start-time order. For judges, rows are the
# weekend's existing assignments followed by the athletes placed above.
SMALL_WEEKEND_MAX_PEOPLE = 24
# fmt: off
SMALL_WEEKENDS = {
    1: {
        # (athlete, heat number, preference number)
        "athletes": [
            (1008, 26, 3), (1003, 52, 1), (1007, 0, 2), (1005, 26, 1), (1002, 52, 1), (1004, 0, 1), (1006, 52, 1),
            (1000, 36, 1),
        ],
        # athletes who are not available
        "skipped": [
            1001,
        ],
        # (row number, judge)
        "judges": [
            (0, 1006), (1, 1008), (2, 1000), (3, 1004), (4, 1004), (5, 1006), (6, 1000), (7, 5000),
        ],
    },
    5: {
        # (athlete, heat number, preference number)
        "athletes": [
            (1018, 1, 0), (1016, 18, 1), (1001, 0, 1), (1002, 5, 1), (1020, 26, 1), (1004, 13, 2), (1007, 13, 1),
            (1005, 0, 1), (1003, 0, 1), (1000, 5, 1), (1022, 26, 1), (1009, 26, 1), (1014, 13, 1), (1021, 13, 2),
            (1013, 13, 1), (1012, 26, 2),
        ],
        # athletes who are not available
        "skipped": [
            1006, 1010, 1011, 1017,
        ],
        # (row number, judge)
        "judges": [
            (0, 1016), (1, 5001), (2, 5000), (3, 1016), (4, 5005), (5, 5000), (6, 5005), (7, 5001), (8, 1012),
            (9, 5001), (10, 1016), (11, 5001), (12, 1016), (13, 5001), (14, 1011), (15, 1002),
        ],
    },
    9: {
        # (athlete, heat number, preference number)
        "athletes": [
            (1007, 18, 0), (1012, 8, 0), (1015, 32, 0), (1017, 2, 0), (1019, 32, 1), (1009, 2, 1), (1000, 32, 1),
            (1001, 28, 1), (1006, 33, 1),
        ],
        # athletes who are not available
        "skipped": [
            1002, 1008, 1010, 1011, 1014, 1016, 1020,
        ],
        # (row number, judge)
        "judges": [
            (0, 5001), (4, 5005), (10, 5006), (11, 1002), (12, 5005), (13, 5001), (14, 1011), (15, 5002),
            (16, 5006), (17, 5001), (18, 1002),
        ],
    },
    14: {
        # (athlete, heat number, preference number)
        "athletes": [
            (1010, 36, 1), (1011, 36, 1), (1022, 26, 2), (1019, 26, 2), (1003, 0, 2), (1007, 26, 1), (1000, 36, 1),
        ],
        # athletes who are not available
        "skipped": [
            1002, 1004, 1006, 1012, 1018,
        ],
        # (row number, judge)
        "judges": [
            (0, 1011), (1, 1006), (5, 5006), (6, 5002), (7, 1010), (10, 5002), (11, 5000), (12, 5007), (13, 1010),
            (14, 1011), (15, 5006), (16, 1022),
        ],
    },
    23: {
        # (athlete, heat number, preference number)
        "athletes": [
            (1000, 13, 1), (1001, 26, 2), (1003, 26, 1),
        ],
        "skipped": [],
        # (row number, judge)
        "judges": [
            (0, 5002), (6, 5001), (7, 5009), (8, 5000),
        ],
    },
    31: {
        # (athlete, heat number, preference number)
        "athletes": [
            (1006, 0, 0), (1011, 1, 0), (1016, 26, 1), (1007, 60, 1), (1002, 61, 1), (1017, 36, 1), (1001, 2, 1),
        ],
        # athletes who are not available
        "skipped": [
            1000, 1010, 1015,
        ],
        # (row number, judge)
        "judges": [
            (0, 5000), (2, 1013), (5, 5000), (11, 1008), (12, 5000), (13, 1013), (14, 1008), (15, 1013), (16, 5000),
        ],
    },
    47: {
        # (athlete, heat number, preference number)
        "athletes": [
            (1005, 34, 0), (1007, 40, 1), (1003, 46, 1), (1004, 8, 2),
        ],
        # athletes who are not available
        "skipped": [
            1001, 1010,
        ],
        # (row number, judge)
        "judges": [
            (1, 1008), (2, 1000), (3, 1000), (4, 1000), (8, 1000), (9, 1008), (10, 1000),
        ],
    },
    58: {
        # (athlete, heat number, preference number)
        "athletes": [
            (1020, 3, 0), (1009, 30, 2), (1014, 0, 1), (1017, 26, 1), (1005, 18, 1), (1018, 30, 1), (1011, 0, 1),
            (1008, 5, 1), (1012, 31, 1),
        ],
        # athletes who are not available
        "skipped": [
            1000, 1002, 1003,
        ],
        # (row number, judge)
        "judges": [
            (0, 1019), (2, 5010), (7, 5009), (10, 5003), (14, 1004), (15, 5005), (16, 1004), (17, 5004), (18, 5001),
            (19, 1019), (20, 5005), (21, 5003), (22, 5009),
        ],
    },
}
# fmt: on

# Full-size weekends, stored as a digest of the same structure.
WEEKEND_DIGESTS = {
    100: "13556a3b7f4887ec",
    101: "15667c4219ed3069",
    102: "449a8956ec07ae61",
    103: "f36a2b8211201009",
    104: "6fa09dd17430f561",
    105: "8f5a5e97f2437f40",
    106: "8fd7f53235960835",
    107: "88ac300d19b04f8e",
    108: "0aef54662256d142",
    109: "bca96c249afdfaf5",
    110: "fb4f05d91cc57cdc",
    111: "8f16a6f4aef3859b",
    112: "61a445f09e4f8830",
    113: "d750ea4ef8f6803b",
    114: "6512bc578c4240f4",
    115: "481ff7140159cd76",
    116: "095437c53a2b2feb",
    117: "a061da5cf6f3d84e",
    118: "fd88aea92de02974",
    119: "03130ae95cfc475e",
    120: "76815608787109ce",
    121: "276e8af902d9438e",
    122: "e241cb6513cc70b4",
    123: "8e8784f8e04ba5f1",
    124: "d4b35ec37901ea10",
    125: "2db83e5e09ae3ad6",
    126: "56d18820d0a14d04",
    127: "550c2356162255a6",
    128: "ad57e7d292806361",
    129: "c4f38708c19d06b0",
    130: "e6fc96f106e600ef",
    131: "d58efcb1d09af195",
    132: "96696e675cb72d9c",
    133: "9d82ca223460aea5",
    134: "45c18671c59e9f5b",
    135: "de3213c6ceb17e68",
    136: "0d48ad3a313c8f7b",
    137: "5b27c2f7d8c92a9d",
    138: "298501119a342d59",
    139: "ce23d60e7aea4b99",
    140: "cfcf695c0ebe56c9",
    141: "e2abd39c46e563af",
    142: "4ab265dc95da2817",
    143: "08858c91d1cd5639",
    144: "932e268b103b9e40",
    145: "c44f6140426bdedd",
    146: "8deecfd183c95d6e",
    147: "e7bd39dbe8ff8e19",
    148: "aa011f19b157f290",
    149: "d6853c8388716ce9",
    150: "2153e107310fc470",
    151: "f091e620be5a731a",
    152: "1b00aaddef044781",
    153: "983b554adec0f493",
    154: "39fdaf1a7f209ddc",
    155: "90753bb0513b97a4",
    156: "8337d34ebd4dd239",
    157: "fc292964334ed516",
    158: "6216c827be50f517",
    159: "44a24161b830694c",
    160: "0bf81e0855a9ffdb",
    161: "f73870395e89dde0",
    162: "a3bb1285df4243de",
    163: "ea17444a96089304",
    164: "8cd1ddb5ffb66626",
    165: "cbc55a2ae604f95a",
    166: "a79efee1a3444acb",
    167: "19be4b5a499968e6",
    168: "902fe4cb2ac478e6",
    169: "962ab180709ff42c",
    170: "b666bf87e1a29788",
    171: "29a09b50126b9fa0",
    172: "65bf9ae9304e1a43",
    173: "bd13fe7add1ea01b",
    174: "ce09acfb4c53031b",
    175: "56cace35bdb9202a",
    176: "f3ae64aa2c419e85",
    177: "b4ee2fff653f8315",
    178: "559406429cde525a",
    179: "145af98d2f7ddf27",
}
