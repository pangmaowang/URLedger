# URLedger

> **Your ledger is the URL.**

Split group expenses without asking anyone to register, install an app, or
create a shared account. URLedger stores the editable ledger in the link itself.

![URLedger settlement list](gallery/01-settlement-list.png)

## Product pitch

URLedger is a local-first expense splitter for trips, dinners, shared purchases,
and other short-lived groups. Add the people and expenses, then URLedger works
out who should pay whom using a short settlement plan.

Click **Share link** and send the copied URL to the group. Anyone who opens it
gets the full ledger in their browser, can add more expenses, and can share a
new version back. The URL fragment carries the data, so the app needs no
account, database, or backend API.

**One ledger. One link. Zero setup.**

## Why we built it

Small group expenses should not require group infrastructure. A weekend trip
may last two days, while the account setup, invitations, permissions, and app
downloads can take longer than entering the costs.

Spreadsheets solve the storage problem but feel heavy on a phone. Chat messages
and screenshots travel well, but recipients cannot edit them. Full expense
platforms offer more features than many groups need and place the ledger on a
company server.

URLedger treats the link as a portable document. You can open it, change it, and
pass it on with the same action people already use to share anything else.

## The pain points

| Group expense problem | URLedger's answer |
| --- | --- |
| Friends must create accounts or install the same app | Open one link in a browser |
| A screenshot or text summary cannot accept new expenses | Share the full editable ledger |
| Raw expenses leave the group with too many payments to coordinate | Calculate a settlement of at most `n - 1` transfers |
| A hosted service stores names and spending data | Keep state in the URL hash and browser storage |
| A spreadsheet hides the final answer in rows and formulas | Show balances and transfers in List or Graph view |

## How to use it

1. **Add people.** Enter each group member once in the People panel.
2. **Record an expense.** Choose who paid, enter the amount, select the people
   who shared that expense, and add an optional description.
3. **Read the settlement.** URLedger updates each balance and the payment plan
   after every expense. Use **List** for exact instructions or **Graph** to see
   the flow between debtors and creditors.
4. **Share the ledger.** Click **Share link** and paste the URL into the group
   chat. The recipient can open, edit, and share the updated link.
5. **Send payment instructions.** Click **Copy summary** when the group only
   needs a compact text settlement.

### Collaboration model

Each URL is a snapshot of the ledger at the moment someone copies it. URLedger
does not merge concurrent edits. If two people change the same snapshot, they
create two new links. The group chooses one link as the next version and adds
any missing expense by hand.

This constraint keeps URLedger local, small, and understandable. Groups that
need live multi-user editing, permissions, or a permanent audit log need a
server-backed product.

### Privacy and link size

The browser does not send URL fragments such as `#s=...` to the web server
during an HTTP request. URLedger also keeps a local backup in `localStorage`.
Anyone who receives the link can read its names and expenses, so treat the URL
as private group data.

The link grows with the number of people and expenses. URLedger targets small
and medium short-lived ledgers rather than years of transaction history.

## Built with Codex and GPT-5.6

We used Codex as a product-design and engineering collaborator throughout the
build. The work started with the expense-splitting concept, then moved through
UI mockups, working browser builds, screenshots, and direct visual feedback.

Codex helped us make the product choices that define URLedger:

- We replaced static image sharing with an editable URL.
- We kept collaboration snapshot-based instead of adding accounts, sync, and
  merge conflicts.
- We explored two visual directions with image generation, selected the compact
  terminal-inspired design, and retained both List and Graph settlement views.

GPT-5.6 completed part of the coding work for the redesigned interface, URL
sharing flow, responsive polish, and targeted UI fixes. It also ran the money
logic tests and browser checks after changes. The human owner set the scope,
selected the design, made the feature tradeoffs, and reviewed each iteration.

## How the URL becomes the database

URLedger serializes the complete state as JSON, compresses the UTF-8 bytes with
the browser's native `CompressionStream` (deflate), encodes the result as
URL-safe Base64, and places it after `#s=`:

```text
members + expenses
        ↓ JSON → UTF-8 → deflate → Base64URL
https://example.com/#s=q1bKTc1NSi0qVrKKjtVRSq0oSM0rTgXzagE
```

Ledger JSON repeats the same names and keys, which deflate compresses well: a
realistic 8-person, 30-expense trip drops from ~6,200 characters to about 535.
Opening the link reverses the process — decompress, then decode — and
reconstructs the editable ledger. Decoding falls back to plain Base64 JSON, so
links made before compression still open. The app performs all balance and
settlement calculations in the browser.

### Money and settlement logic

- URLedger stores money as integer cents to avoid floating-point errors.
- It distributes indivisible cents by sorted participant name, which makes the
  result deterministic and keeps each share within one cent.
- The settlement algorithm matches the largest debtor with the largest
  creditor until each balance reaches zero. It produces at most `n - 1`
  transfers.

Finding the true minimum number of transfers is NP-hard. The greedy approach
keeps the implementation small and produces practical plans for the groups this
project serves.

## Run locally

URLedger has no runtime dependencies. Serve the directory with any static HTTP
server because the browser loads an ES module:

```bash
python3 -m http.server 8642 -d .
```

Open [http://localhost:8642](http://localhost:8642).

## Test

```bash
node --test
```

The 19 tests cover cent-exact splitting, balance conservation, settlement,
amount parsing and formatting, malformed input, Unicode state round trips,
compression round trips, and URL payload growth. The suite includes a
12-person trip scenario.

## Project structure

```text
index.html       Single-page interface and local state flow
splitter.js      Money math, settlement, and URL codec
test.mjs         Node test suite
gallery/         Product screenshots
```

The app is about 700 lines of HTML, CSS, and JavaScript with zero production
dependencies.
