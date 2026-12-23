# AI stock calls

The stock calls our AI system makes, published as they are made and marked against the S&P 500
after 30 and 90 days: https://startupbros-com.github.io/ai-stock-calls/

These are an AI system's opinions, published for education. They are not advice.

## The record

`calls.jsonl` is the record. It is only ever added to. Each line is numbered and is one of:

- **call**: the ticker, the call (buy, hold, trim or sell), the reason, and `at`, when it was
  published. `said` is the day the system first made the call, which you can't check.
- **industry**: the fund line `of` is also held against, and Yahoo Finance's label for the stock,
  which picked it. It is written before any result of that call is known. A call on a fund has none.
- **result**: line `of`, after `days` days. `start` and `end` are the two closes used, `stock` and
  `sp500` are the total returns between them, and `right` says whether the call was right. `industry` is
  the return of the industry fund between the same closes, and `right_industry` says whether the
  call was right against that. A hold has neither mark. A stock with no price has no `stock`.
- **note**: a correction to line `of`, which stays as it was.

`ref` ties a line to our own records and means nothing outside them.

`now.json` holds the running prices drawn on the page, and `earlier.json` the calls that were
already 30 days old when the record opened. Neither is part of the record.

## The industry funds

A stock can beat the S&P 500 because its whole industry did. So each one is also held against a
fund, picked by this table and never call by call: by the stock's industry if it is listed, by its
wider sector if not. Yahoo Finance's label decides, so some fits are loose: Uber counts as software.

| Yahoo Finance's label | Fund |
| --- | --- |
| Software - Application | IGV |
| Software - Infrastructure | IGV |
| Semiconductors | SMH |
| Semiconductor Equipment & Materials | SMH |
| Biotechnology | XBI |
| Basic Materials | XLB |
| Communication Services | XLC |
| Consumer Cyclical | XLY |
| Consumer Defensive | XLP |
| Energy | XLE |
| Financial Services | XLF |
| Healthcare | XLV |
| Industrials | XLI |
| Real Estate | XLRE |
| Technology | XLK |
| Utilities | XLU |

## Check the dates yourself

`proofs/N.ots` is an [OpenTimestamps](https://opentimestamps.org) proof of the first N lines.

    pip install opentimestamps-client
    head -n N calls.jsonl > lines
    cp proofs/N.ots lines.ots
    sha256sum lines
    ots info lines.ots

The fingerprint `sha256sum` prints must be the one `ots info` prints first. `ots info` also names
a Bitcoin block and its merkle root: look the block up in any explorer and compare. If you run a
Bitcoin node, `ots verify lines.ots` does all of it. A proof with no block yet is waiting for
Bitcoin, which takes a few hours.

This repository's history also shows when each line was added. GitHub makes, signs and dates each
commit on `main` itself, so that date is GitHub's and not ours.
