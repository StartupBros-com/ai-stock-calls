import { h, render } from "./vendor/preact.js";
import { useState } from "./vendor/hooks.js";
import htm from "./vendor/htm.js";
import { Mismatch, check } from "./check.js";

const html = htm.bind(h);
const WORDS = [
  ["buy", "Buy"],
  ["sell", "Sell"],
  ["trim", "Trim"],
  ["hold", "Hold"],
];
const DAYS = [30, 90];
/** Below this many different start days, a share of calls that were right says nothing. */
const FEW = 10;

const utc = (text) => new Date(text.length === 10 ? `${text}T00:00:00Z` : text);
const day = (text) =>
  utc(text).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/New_York" });
/** A date with no time in it, which no time zone may move. */
const date = (text) =>
  utc(text).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const count = (n, one, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
const points = (value, fund = "the S&P\u00a0500") =>
  `${Math.abs(value * 100).toFixed(1)} points ${value < 0 ? "behind" : "ahead of"} ${fund}`;
const list = (words) => (words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`);

/** The record's lines as calls, each carrying its own industry, results, notes and replacement. */
function read(text) {
  const calls = new Map();
  const about = new Map();
  for (const row of text.split("\n").filter(Boolean)) {
    const line = JSON.parse(row);
    if (line.kind === "call") {
      calls.set(line.n, { ...line, results: {}, notes: [] });
      if (line.replaces) calls.get(line.replaces).replaced = line;
    }
    const call = calls.get(line.n) ?? about.get(line.of) ?? calls.get(line.of);
    if (!call) continue;
    about.set(line.n, call);
    if (line.kind === "industry") call.industry = line;
    if (line.kind === "result") call.results[line.days] = line;
    if (line.kind === "note") call.notes.push(line);
  }
  return [...calls.values()];
}

/** What a call's reading is: waiting, right, wrong, shown (a hold) or unpriced. */
function state(call, days) {
  if (call.same_bet) return "same";
  const result = call.results[days];
  if (!result) return "waiting";
  if (result.stock === undefined) return "unpriced";
  return result.right === undefined ? "shown" : result.right ? "right" : "wrong";
}

const plus = (text, days) => {
  const at = utc(text.slice(0, 10));
  at.setUTCDate(at.getUTCDate() + days);
  return at.toISOString().slice(0, 10);
};

function Page({ calls, now, earlier, proofs, record }) {
  const opened = calls[0].at;
  return html`
    <header>
      <p class="mark">AI stock calls</p>
      <p>By <a href="https://houseofvibe.ai">House of Vibe</a></p>
    </header>
    <main>
      <div class="top"><section class="lead">
        <h1>Our AI makes stock calls. Every one stays here, right or wrong.</h1>
        <p>
          Since ${day(opened)}, new calls go up every evening, each with its reason. After 30 and
          90 days a call is marked against the S&P 500. No call is ever changed or taken down.
        </p>
        <p>
          This page opened with our latest call on each of 99 stocks and funds. 46 earlier calls that
          we had already changed are not shown.
        </p>
      </section>
      <${Score} calls=${calls} opened=${opened} /></div>
      <${Calls} calls=${calls} now=${now} />
      ${earlier.length > 0 && html`<${Earlier} rows=${earlier} />`}
      <${Rules} />
      <${Dates} proofs=${proofs} record=${record} total=${record.reduce((n, byte) => n + (byte === 10), 0)} />
      <${Small} />
    </main>
  `;
}

const LEGEND = [
  ["waiting", "Still running"],
  ["right", "Right"],
  ["wrong", "Wrong"],
  ["shown", "Hold, not marked"],
  ["unpriced", "No price"],
];

/** One square for every call, filled in as its result comes. */
function Score({ calls, opened }) {
  const [days, setDays] = useState(30);
  const bets = calls.filter((call) => !call.same_bet);
  const of = (wanted) => bets.filter((call) => state(call, days) === wanted);
  const [right, wrong] = [of("right"), of("wrong")];
  const marked = right.length + wrong.length;
  const starts = new Set([...right, ...wrong].map((call) => call.results[days].start)).size;
  const held = [...right, ...wrong].map((call) => call.results[days].right_industry).filter((mark) => mark !== undefined);
  const beat = held.filter(Boolean).length;
  const shown = LEGEND.filter(([key]) => of(key).length || key === "right" || key === "wrong");
  return html`
    <section class="score" aria-labelledby="score">
      <h2 id="score">
        ${marked ? `${right.length} right and ${wrong.length} wrong after ${days} days` : `No call is ${days} days old yet`}
      </h2>
      <p>
        ${marked
          ? starts < FEW
            ? `These calls started on only ${count(starts, "day")}, so read them one at a time. It is too few to say how good the system is.`
            : `Out of ${count(marked, "marked call")}, started on ${starts} different days.`
          : `The first results go up on the evening of ${date(plus(opened, days + 1))} or soon after. Until then every square is empty.`}
      </p>
      ${held.length > 0 &&
      html`<p class="beside">
        Against a fund of each stock's industry or wider sector instead, ${beat} ${beat === 1 ? "was" : "were"} right and${" "}
        ${held.length - beat} wrong. That takes out much of what the whole group did.
        ${marked > held.length && ` ${count(marked - held.length, "call")} had no industry comparison.`}
      </p>`}
      <div class="pick" role="group" aria-label="How long after the call">
        ${DAYS.map((n) => html`<button type="button" aria-pressed=${n === days} onClick=${() => setDays(n)}>${n} days</button>`)}
      </div>
      <dl class="squares">
        ${WORDS.map(([word, name]) => {
          const row = bets.filter((call) => call.call === word);
          return (
            row.length > 0 &&
            html`<div>
              <dt>${name} <b>${row.length}</b></dt>
              <dd aria-label=${list(shown.map(([key, label]) => `${row.filter((c) => state(c, days) === key).length} ${label.toLowerCase()}`))}>
                ${row.map((call) => html`<i class=${state(call, days)} title=${`${call.ticker}: ${label(state(call, days))}`}></i>`)}
              </dd>
            </div>`
          );
        })}
      </dl>
      <ul class="legend" aria-hidden="true">
        ${shown.map(([key, name]) => html`<li><i class=${key}></i>${name}</li>`)}
      </ul>
    </section>
  `;
}

const label = (key) => LEGEND.find(([name]) => name === key)?.[1] ?? "";
const RANK = Object.fromEntries(WORDS.map(([word], at) => [word, at]));

function Calls({ calls, now }) {
  const [only, setOnly] = useState(null);
  const rows = calls
    .filter((call) => !only || call.call === only)
    .sort((a, b) => (a.at === b.at ? RANK[a.call] - RANK[b.call] || (a.ticker < b.ticker ? -1 : 1) : a.at < b.at ? 1 : -1));
  const some = WORDS.filter(([word]) => calls.some((call) => call.call === word));
  return html`
    <section aria-labelledby="calls">
      <h2 id="calls">The calls, and why</h2>
      <p>
        Some reasons are thin. Where the system wrote down no reason about the company, or was only tidying
        its list, we say so.
      </p>
      <div class="pick" role="group" aria-label="Show">
        <button type="button" aria-pressed=${!only} onClick=${() => setOnly(null)}>All ${calls.length}</button>
        ${some.map(
          ([word, name]) => html`<button type="button" aria-pressed=${only === word} onClick=${() => setOnly(word)}>
            ${name} ${calls.filter((call) => call.call === word).length}
          </button>`,
        )}
      </div>
      <ol class="calls">
        ${rows.map((call) => html`<${Row} key=${call.n} call=${call} path=${now.paths[call.n]} />`)}
      </ol>
    </section>
  `;
}

function Row({ call, path }) {
  const said = day(call.at) !== date(call.said) ? `First said ${date(call.said)}. ` : "";
  return html`
    <li id=${call.n} class=${call.replaced ? "over" : null}>
      <p class=${`word ${call.call}`}>${call.call}</p>
      <h3><b>${call.ticker}</b> ${call.company}</h3>
      <div class="why">
        <p>${call.why ?? "No reason was written for the public."}</p>
        ${call.notes.map((note) => html`<p class="note"><b>Note, ${day(note.at)}:</b> ${note.text}</p>`)}
        <p class="when">
          ${said}Published ${day(call.at)}${call.model && `, written by ${call.model}`}.
          ${call.industry && html` Industry fund: ${call.industry.fund} (${call.industry.label}).`}
          ${call.replaced && html` <a href=${`#${call.replaced.n}`}>Changed to ${call.replaced.call} on ${day(call.replaced.at)}</a>.`}
          ${call.same_bet && html` Same bet as <a href=${`#${call.replaces}`}>the call before it</a>, so it is not marked again.`}
        </p>
      </div>
      <div class="then">
        ${path?.length > 1 && !call.results[90] && html`<${Path} values=${path} />`}
        ${DAYS.map((days) => call.results[days] && html`<${Mark} call=${call} days=${days} />`)}
      </div>
    </li>
  `;
}

function Mark({ call, days }) {
  const result = call.results[days];
  const key = state(call, days);
  if (key === "unpriced") return html`<p><i class="unpriced"></i>${days} days: the stock had no price</p>`;
  return html`<p>
    <i class=${key}></i><b>${key === "shown" ? `After ${days} days` : `${label(key)} at ${days} days`}</b>
    <span>${points(result.stock - result.sp500)}</span>
    ${result.industry !== undefined && html`<span>${points(result.stock - result.industry, call.industry.fund)}</span>`}
  </p>`;
}

/** The stock minus the index since the call, drawn from zero. */
function Path({ values }) {
  const [w, h] = [140, 34];
  const top = Math.max(0.01, ...values);
  const low = Math.min(-0.01, ...values);
  const y = (value) => ((top - value) / (top - low)) * (h - 4) + 2;
  const last = values.at(-1);
  const line = values.map((value, at) => `${((at / (values.length - 1)) * (w - 6) + 2).toFixed(1)},${y(value).toFixed(1)}`).join(" ");
  return html`<figure>
    <svg viewBox=${`0 0 ${w} ${h}`} width=${w} height=${h} aria-hidden="true">
      <line x1="0" x2=${w} y1=${y(0)} y2=${y(0)} />
      <polyline points=${line} />
      <circle cx=${w - 4} cy=${y(last)} r="3" />
    </svg>
    <figcaption>So far ${points(last)}</figcaption>
  </figure>`;
}

function Earlier({ rows }) {
  const right = rows.filter((row) => row.right === true).length;
  const wrong = rows.filter((row) => row.right === false).length;
  const holds = rows.length - right - wrong;
  return html`
    <section aria-labelledby="earlier">
      <h2 id="earlier">Before this page: ${right} right, ${wrong} wrong</h2>
      <p>
        ${count(rows.length, "call")} had already had 30 days when this page opened.
        ${holds > 0 && ` ${holds === 1 ? "One was a hold, which is" : `${holds} were holds, which are`} not marked.`}${" "}
        You can't check when we made them, so they count for nothing above.
      </p>
      <ul class="earlier">
        ${rows.map(
          (row) => html`<li>
            <i class=${row.right === null ? "shown" : row.right ? "right" : "wrong"}></i>
            <span><b>${row.ticker}</b> ${row.call}, ${date(row.said)}</span>
            <span>${points(row.points)}${row.right !== null && `: ${row.right ? "right" : "wrong"}`}</span>
          </li>`,
        )}
      </ul>
    </section>
  `;
}

/** The newest fingerprint covers every line before it, so a few of them are check enough. */
const MOST = 10;

const Rules = () => html`
  <section aria-labelledby="rules">
    <h2 id="rules">How a call is marked</h2>
    <dl class="rules">
      <div><dt>Buy</dt><dd>Right if the stock beats the S&P 500.</dd></div>
      <div><dt>Sell and trim</dt><dd>Right if the stock trails it. Trim means sell part.</dd></div>
      <div><dt>Hold</dt><dd>Never marked, because it does not bet either way. You still see how the stock did.</dd></div>
      <div>
        <dt>Its industry</dt>
        <dd>
          Each stock is also held against a fund of its industry, or of its wider sector where we have no
          closer one, because a call can look right when a whole group moved. Yahoo Finance's label picks
          the fund from${" "}<a href="https://github.com/StartupBros-com/ai-stock-calls#the-industry-funds">one fixed table</a>,
          so some fits are loose. It is named here before any result. Right and wrong stay against the S&P 500.
        </dd>
      </div>
      <div><dt>The clock</dt><dd>Starts at the first market close after the call appears here, so the price it starts from is one you could have had too.</dd></div>
      <div><dt>The prices</dt><dd>Count dividends on both sides, and leave out trading costs and taxes. The S&P 500 is the SPY fund.</dd></div>
      <div><dt>A changed mind</dt><dd>The new call goes up beside the old one. The old one is still marked.</dd></div>
      <div><dt>A mistake</dt><dd>We add a note beside it. The line itself stays as it was.</dd></div>
    </dl>
  </section>
`;

function Dates({ proofs, record, total }) {
  const [found, setFound] = useState(null);
  const [wrong, setWrong] = useState(null);
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    setWrong(null);
    try {
      const rows = [];
      for (const [at, proof] of proofs.entries()) {
        if (at >= proofs.length - MOST) rows.push(await check(proof, record, proofs[at - 1]?.lines));
      }
      setFound(rows);
    } catch (problem) {
      setWrong(problem);
    }
    setBusy(false);
  };
  const dated = found?.filter((row) => row.time) ?? [];
  const covered = Math.max(0, ...dated.map((row) => row.lines));
  return html`
    <section aria-labelledby="dates">
      <h2 id="dates">Don't take our word for the dates</h2>
      <p>
        Each time the record grows, its fingerprint is stored in Bitcoin. If we changed an old line, the
        fingerprints would no longer match. If we added one with an earlier date, its fingerprint would be too new.
        The button checks both in your own browser, against a public copy of Bitcoin.
        ${proofs.length > MOST && ` It checks the newest ${MOST}.`}
      </p>
      ${proofs.length
        ? html`<button type="button" class="go" disabled=${busy} onClick=${run}>${busy ? "Checking…" : "Check the dates"}</button>`
        : html`<p><b>The first fingerprint is not stored yet.</b></p>`}
      <div role="status">
        ${wrong &&
        html`<p class="problem"><b>${wrong instanceof Mismatch ? "This does not match." : "The check could not be finished, which says nothing about the record."}</b> ${wrong.message}.</p>`}
        ${dated.length > 0 &&
        html`<ul class="proofs">
          ${dated.map(
            (row) => html`<li>
              <b>Lines 1 to ${row.lines}</b> existed by ${day(row.time)}:
              <a href=${`https://blockstream.info/block/${row.id}`}>Bitcoin block ${row.height.toLocaleString("en-US")}</a>
              holds their fingerprint.
              ${row.late && html` <b>${row.late}</b>, but can only be shown to exist by ${day(row.time)}.`}
            </li>`,
          )}
        </ul>`}
        ${found && covered < total && html`<p>The newest ${count(total - covered, "line")} ${total - covered === 1 ? "is" : "are"} waiting for Bitcoin, which takes a few hours.</p>`}
      </div>
      <p>
        <a href="calls.jsonl">The record</a> is one plain file, and anyone can check it without this page.${" "}
        <a href="https://github.com/StartupBros-com/ai-stock-calls">How to do that, and every past version</a>.
      </p>
    </section>
  `;
}

const Small = () => html`
  <section class="small" aria-labelledby="small">
    <h2 id="small">Before you act on any of this</h2>
    <p>
      These are an AI system's opinions, published for education and the same for every reader. They are not advice
      about your situation, and we are not registered investment advisers. We may own, buy or sell any stock shown
      here, and may have traded on a call before it appeared. Results are worked out from market prices, not from
      anyone's account. Past results do not predict future ones.
    </p>
  </section>
`;

const get = async (name) => {
  const answer = await fetch(name, { cache: "no-cache" });
  if (!answer.ok) throw new Error(`${name} did not load`);
  return answer;
};

const root = document.getElementById("page");
try {
  const [record, now, earlier, proofs] = await Promise.all([
    get("calls.jsonl").then((a) => a.arrayBuffer()).then((b) => new Uint8Array(b)),
    ...["now.json", "earlier.json"].map((name) => get(name).then((a) => a.json())),
    get("proofs/index.json").then((a) => a.json()).catch(() => []),
  ]);
  const calls = read(new TextDecoder().decode(record));
  root.replaceChildren();
  render(html`<${Page} ...${{ calls, now, earlier, proofs, record }} />`, root);
  if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
} catch (problem) {
  root.textContent = `The calls did not load. Try again in a minute. (${problem.message})`;
}
