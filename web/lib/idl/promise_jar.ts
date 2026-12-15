/**
 * Program IDL in camelCase format in order to be used in JS/TS.
 *
 * Note that this is only a type helper and is not the actual IDL. The original
 * IDL can be found at `target/idl/promise_jar.json`.
 */
export type PromiseJar = {
  "address": "7GZuaHF3RGkQvMCkXGD9SCqJFoWf1YEU4psf9toxT2Y1",
  "metadata": {
    "name": "promiseJar",
    "version": "0.1.0",
    "spec": "0.1.0",
    "description": "Promise Jar: a witnessed promise with a devnet stake"
  },
  "instructions": [
    {
      "name": "accept",
      "discriminator": [
        65,
        150,
        70,
        216,
        133,
        6,
        107,
        4
      ],
      "accounts": [
        {
          "name": "witness",
          "signer": true,
          "relations": [
            "jar"
          ]
        },
        {
          "name": "jar",
          "writable": true
        }
      ],
      "args": []
    },
    {
      "name": "cancel",
      "docs": [
        "The witness never accepted: the promiser takes the stake back. `close` refunds everything."
      ],
      "discriminator": [
        232,
        219,
        223,
        41,
        219,
        236,
        220,
        190
      ],
      "accounts": [
        {
          "name": "promiser",
          "writable": true,
          "signer": true,
          "relations": [
            "jar"
          ]
        },
        {
          "name": "jar",
          "writable": true
        }
      ],
      "args": []
    },
    {
      "name": "create",
      "discriminator": [
        24,
        30,
        200,
        40,
        5,
        28,
        7,
        119
      ],
      "accounts": [
        {
          "name": "promiser",
          "writable": true,
          "signer": true
        },
        {
          "name": "witness"
        },
        {
          "name": "keeper"
        },
        {
          "name": "jar",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  106,
                  97,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "promiser"
              },
              {
                "kind": "arg",
                "path": "jarId"
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "jarId",
          "type": "u64"
        },
        {
          "name": "ruleHash",
          "type": {
            "array": [
              "u8",
              32
            ]
          }
        },
        {
          "name": "watched",
          "type": "pubkey"
        },
        {
          "name": "deadline",
          "type": "i64"
        },
        {
          "name": "disputeWindowSecs",
          "type": "i64"
        },
        {
          "name": "stakeLamports",
          "type": "u64"
        }
      ]
    },
    {
      "name": "dispute",
      "discriminator": [
        216,
        92,
        128,
        146,
        202,
        85,
        135,
        73
      ],
      "accounts": [
        {
          "name": "promiser",
          "signer": true,
          "relations": [
            "jar"
          ]
        },
        {
          "name": "jar",
          "writable": true
        }
      ],
      "args": []
    },
    {
      "name": "reportBroken",
      "docs": [
        "Keeper attests that a trade on the watched address broke the rule.",
        "`trade_ts` is the trade's block time from CoinGecko; it must fall inside the promise period."
      ],
      "discriminator": [
        63,
        211,
        63,
        68,
        179,
        3,
        245,
        8
      ],
      "accounts": [
        {
          "name": "keeper",
          "signer": true,
          "relations": [
            "jar"
          ]
        },
        {
          "name": "jar",
          "writable": true
        }
      ],
      "args": [
        {
          "name": "txSig",
          "type": {
            "array": [
              "u8",
              64
            ]
          }
        },
        {
          "name": "tradeTs",
          "type": "i64"
        }
      ]
    },
    {
      "name": "resolveDispute",
      "docs": [
        "MVP: the keeper re-checks the receipt and decides. See docs/DECISIONS.md."
      ],
      "discriminator": [
        231,
        6,
        202,
        6,
        96,
        103,
        12,
        230
      ],
      "accounts": [
        {
          "name": "keeper",
          "signer": true,
          "relations": [
            "jar"
          ]
        },
        {
          "name": "jar",
          "writable": true
        },
        {
          "name": "promiser",
          "writable": true,
          "relations": [
            "jar"
          ]
        },
        {
          "name": "witness",
          "writable": true,
          "relations": [
            "jar"
          ]
        }
      ],
      "args": [
        {
          "name": "uphold",
          "type": "bool"
        }
      ]
    },
    {
      "name": "settleBroken",
      "discriminator": [
        121,
        202,
        246,
        151,
        148,
        213,
        83,
        249
      ],
      "accounts": [
        {
          "name": "jar",
          "writable": true
        },
        {
          "name": "promiser",
          "writable": true,
          "relations": [
            "jar"
          ]
        },
        {
          "name": "witness",
          "writable": true,
          "relations": [
            "jar"
          ]
        }
      ],
      "args": []
    },
    {
      "name": "settleKept",
      "discriminator": [
        93,
        188,
        167,
        125,
        190,
        183,
        128,
        194
      ],
      "accounts": [
        {
          "name": "jar",
          "writable": true
        },
        {
          "name": "promiser",
          "writable": true,
          "relations": [
            "jar"
          ]
        },
        {
          "name": "witness",
          "writable": true,
          "relations": [
            "jar"
          ]
        }
      ],
      "args": []
    }
  ],
  "accounts": [
    {
      "name": "jar",
      "discriminator": [
        197,
        50,
        234,
        142,
        247,
        216,
        114,
        137
      ]
    }
  ],
  "events": [
    {
      "name": "jarAccepted",
      "discriminator": [
        70,
        230,
        34,
        94,
        245,
        183,
        67,
        45
      ]
    },
    {
      "name": "jarBroken",
      "discriminator": [
        117,
        93,
        63,
        95,
        31,
        152,
        207,
        164
      ]
    },
    {
      "name": "jarCreated",
      "discriminator": [
        159,
        19,
        252,
        211,
        137,
        117,
        31,
        215
      ]
    },
    {
      "name": "jarDisputed",
      "discriminator": [
        54,
        206,
        115,
        127,
        254,
        141,
        91,
        190
      ]
    },
    {
      "name": "jarResolved",
      "discriminator": [
        122,
        107,
        113,
        123,
        224,
        65,
        217,
        252
      ]
    },
    {
      "name": "jarSettled",
      "discriminator": [
        147,
        252,
        85,
        231,
        228,
        163,
        150,
        93
      ]
    }
  ],
  "errors": [
    {
      "code": 6000,
      "name": "deadlineInPast",
      "msg": "The deadline must be in the future"
    },
    {
      "code": 6001,
      "name": "deadlinePassed",
      "msg": "The deadline has passed"
    },
    {
      "code": 6002,
      "name": "badDisputeWindow",
      "msg": "Dispute window must be between 60 seconds and 7 days"
    },
    {
      "code": 6003,
      "name": "zeroStake",
      "msg": "The stake must be more than zero"
    },
    {
      "code": 6004,
      "name": "selfWitness",
      "msg": "You can't be your own witness"
    },
    {
      "code": 6005,
      "name": "wrongState",
      "msg": "The jar is not in the right state for this action"
    },
    {
      "code": 6006,
      "name": "tradeOutsidePeriod",
      "msg": "The reported trade is outside the promise period"
    },
    {
      "code": 6007,
      "name": "reportTooLate",
      "msg": "Too late to report: the deadline plus the dispute window has passed"
    },
    {
      "code": 6008,
      "name": "windowClosed",
      "msg": "The dispute window has closed"
    },
    {
      "code": 6009,
      "name": "windowOpen",
      "msg": "The dispute window is still open"
    },
    {
      "code": 6010,
      "name": "notYetDue",
      "msg": "The promise period and dispute window are not over yet"
    },
    {
      "code": 6011,
      "name": "overflow",
      "msg": "Arithmetic overflow"
    }
  ],
  "types": [
    {
      "name": "jar",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "promiser",
            "type": "pubkey"
          },
          {
            "name": "witness",
            "type": "pubkey"
          },
          {
            "name": "keeper",
            "type": "pubkey"
          },
          {
            "name": "jarId",
            "type": "u64"
          },
          {
            "name": "ruleHash",
            "docs": [
              "sha256 of the canonical promise JSON (rule, params, watched address, deadline)."
            ],
            "type": {
              "array": [
                "u8",
                32
              ]
            }
          },
          {
            "name": "watched",
            "docs": [
              "The mainnet wallet the promise is about (ownership proven off-chain by a signed message)."
            ],
            "type": "pubkey"
          },
          {
            "name": "stakeLamports",
            "type": "u64"
          },
          {
            "name": "createdAt",
            "type": "i64"
          },
          {
            "name": "deadline",
            "type": "i64"
          },
          {
            "name": "disputeWindowSecs",
            "type": "i64"
          },
          {
            "name": "state",
            "type": {
              "defined": {
                "name": "jarState"
              }
            }
          },
          {
            "name": "brokenAt",
            "type": "i64"
          },
          {
            "name": "brokenTradeTs",
            "type": "i64"
          },
          {
            "name": "brokenTx",
            "docs": [
              "Signature of the mainnet trade that broke the promise (the receipt)."
            ],
            "type": {
              "array": [
                "u8",
                64
              ]
            }
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "jarAccepted",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "jar",
            "type": "pubkey"
          }
        ]
      }
    },
    {
      "name": "jarBroken",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "jar",
            "type": "pubkey"
          },
          {
            "name": "tradeTs",
            "type": "i64"
          }
        ]
      }
    },
    {
      "name": "jarCreated",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "jar",
            "type": "pubkey"
          },
          {
            "name": "promiser",
            "type": "pubkey"
          },
          {
            "name": "witness",
            "type": "pubkey"
          },
          {
            "name": "deadline",
            "type": "i64"
          }
        ]
      }
    },
    {
      "name": "jarDisputed",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "jar",
            "type": "pubkey"
          }
        ]
      }
    },
    {
      "name": "jarResolved",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "jar",
            "type": "pubkey"
          },
          {
            "name": "upheld",
            "type": "bool"
          }
        ]
      }
    },
    {
      "name": "jarSettled",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "jar",
            "type": "pubkey"
          },
          {
            "name": "kept",
            "type": "bool"
          }
        ]
      }
    },
    {
      "name": "jarState",
      "type": {
        "kind": "enum",
        "variants": [
          {
            "name": "open"
          },
          {
            "name": "active"
          },
          {
            "name": "broken"
          },
          {
            "name": "disputed"
          }
        ]
      }
    }
  ]
};
