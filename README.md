# AI stock calls

The stock calls our AI system makes, published as they are made and marked against the S&P 500
after 30 and 90 days: https://startupbros-com.github.io/ai-stock-calls/

These are an AI system's opinions, published for education. They are not advice.

## The record

`calls.jsonl` is the record. It is only ever added to. Each line is numbered and is one of:

- **call**: the ticker, the call (buy, hold, trim or sell), the reason, and `at`, when it was
  published. `said` is the day the system first made the call, which you can't check.
- **result**: line `of`, after `days` days. `start` and `end` are the two closes used, `stock` and
  `sp500` are the total returns between them, and `right` says whether the call was right. A hold
  has no `right`. A stock with no price has no `stock`.
- **note**: a correction to line `of`, which stays as it was.

`ref` ties a line to our own records and means nothing outside them.

`now.json` holds the running prices drawn on the page, and `earlier.json` the calls that were
already 30 days old when the record opened. Neither is part of the record.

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
