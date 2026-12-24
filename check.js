// Checks the record's dates in the reader's own browser. An OpenTimestamps proof is a list of
// steps from a file's fingerprint to the fingerprint printed in a Bitcoin block. We take the
// steps ourselves and compare the end with a public copy of the block, so a wrong date on this
// page would show.

const MAGIC = 31; // bytes of file header before the version
const SHA256 = 0x08;
const BITCOIN = "0588960d73d71901";
const EXPLORER = "https://blockstream.info/api";
/** How far a line's own date may run ahead of the block that holds it before the reader is told.
    Bitcoin takes hours; a fingerprint service that is down takes until a later evening. */
const SLACK_DAYS = 3;

/** The record is not what was dated. Any other error means the check could not be made. */
export class Mismatch extends Error {}

export const hex = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
export const sha256 = async (bytes) => new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));

const join = (a, b) => {
  const both = new Uint8Array(a.length + b.length);
  both.set(a);
  both.set(b, a.length);
  return both;
};

/** The file fingerprint a proof is about, and each Bitcoin block it leads to. */
export async function readProof(bytes) {
  let at = MAGIC;
  const next = () => {
    if (at >= bytes.length) throw new Error("the proof ends early");
    return bytes[at++];
  };
  const number = (from = next) => {
    let value = 0;
    let shift = 1;
    let byte;
    do {
      byte = from();
      value += (byte & 0x7f) * shift;
      shift *= 128;
    } while (byte & 0x80);
    return value;
  };
  const take = (length) => {
    if (at + length > bytes.length) throw new Error("the proof ends early");
    at += length;
    return bytes.subarray(at - length, at);
  };
  if (number() !== 1 || next() !== SHA256) throw new Error("this proof is of a kind we do not read");
  const file = take(32);
  const blocks = [];

  const step = async (tag, message) => {
    if (tag === 0x00) {
      const kind = hex(take(8));
      const payload = take(number());
      if (kind === BITCOIN) {
        let i = 0;
        // Bitcoin prints its fingerprints back to front.
        blocks.push({ height: number(() => payload[i++]), root: hex([...message].reverse()) });
      }
      return;
    }
    let result;
    if (tag === 0xf0) result = join(message, take(number()));
    else if (tag === 0xf1) result = join(take(number()), message);
    else if (tag === SHA256) result = await sha256(message);
    else throw new Error("this proof has a step we do not know");
    await walk(result);
  };
  const walk = async (message) => {
    let tag = next();
    while (tag === 0xff) {
      await step(next(), message);
      tag = next();
    }
    await step(tag, message);
  };
  await walk(file);
  return { file: hex(file), blocks };
}

const ask = async (url, kind) => {
  const answer = await fetch(url);
  if (!answer.ok) throw new Error(`${url} answered ${answer.status}`);
  return answer[kind]();
};

/** The first `count` lines of the record, as bytes, exactly as they were stamped. */
export function firstLines(bytes, count) {
  let end = 0;
  for (let line = 0; line < count; line += 1) {
    end = bytes.indexOf(10, end) + 1;
    if (end === 0) throw new Mismatch("The record is shorter than its proof");
  }
  return bytes.subarray(0, end);
}

/** Which lines, in words, have a date their block cannot show. */
const early = (numbers) => {
  const [first, last] = [numbers[0], numbers.at(-1)];
  if (first === last) return `Line ${first} carries an earlier date`;
  const every = numbers.length === last - first + 1;
  return `${every ? "Lines" : `${numbers.length} of lines`} ${first} to ${last} carry earlier dates`;
};

/**
 * Check one proof against the record. Answers `{ lines, time, height, id }`, or throws. `late` is
 * there too when lines after `before`, which no earlier proof covers, claim a date well ahead of
 * their block. A fingerprint stored late looks like that, and so would a backdated line, so the
 * page says only what the block shows.
 */
export async function check(proof, record, before = 0) {
  const { file, blocks } = await readProof(new Uint8Array(await ask(proof.file, "arrayBuffer")));
  const covered = firstLines(record, proof.lines);
  if (hex(await sha256(covered)) !== file) {
    throw new Mismatch(`The first ${proof.lines} lines are not the ones that were dated`);
  }
  if (!blocks.length) return { lines: proof.lines, time: null };
  const { height, root } = blocks.reduce((a, b) => (a.height < b.height ? a : b));
  const id = await ask(`${EXPLORER}/block-height/${height}`, "text");
  const block = await ask(`${EXPLORER}/block/${id.trim()}`, "json");
  if (block.merkle_root !== root) throw new Mismatch(`Bitcoin block ${height} does not hold the fingerprint`);
  const added = new TextDecoder().decode(covered.subarray(firstLines(record, before).length));
  const late = [];
  for (const line of added.trimEnd().split("\n").map((row) => JSON.parse(row))) {
    const ahead = block.timestamp * 1000 - Date.parse(line.at);
    if (Number.isNaN(ahead)) throw new Mismatch(`Line ${line.n} gives no date`);
    if (ahead > SLACK_DAYS * 86_400_000) late.push(line.n);
  }
  const time = new Date(block.timestamp * 1000).toISOString();
  return { lines: proof.lines, time, height, id: id.trim(), ...(late.length && { late: early(late) }) };
}
