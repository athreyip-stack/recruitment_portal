# Recruitment portal

A recruitment portal drawn as a floor plan. The three statuses are rooms, the allowed moves are doors, and your pass decides which doors open. Locked doors can still be tried: the request really goes to the server, and the server refuses it.

**All records are synthetic practice data.**

| | |
|---|---|
| **Live demo** | **https://recruitment-portal-sandy.vercel.app** |
| **QA report** | [QA-REPORT.md](QA-REPORT.md) |
| **Repository** | https://github.com/athreyip-stack/recruitment_portal |

![A Viewer pass is refused at the door](output/evidence/T05.png)

## Quick start

You need [Node.js](https://nodejs.org) 18.17 or newer.

```bash
git clone https://github.com/athreyip-stack/recruitment_portal.git
cd recruitment_portal
npm install
npm start
```

Open **http://localhost:4100**. Press Ctrl+C in the terminal to stop. If the port is busy, run `PORT=4101 npm start` and open http://localhost:4101.

| Command | What it does |
|---|---|
| `npm start` | Starts the portal |
| `npm test` | Runs the 46 server checks |
| `npm run validate` | Runs 11 browser cases and the 46 server checks, then writes the evidence and `QA-REPORT.md`. Needs Google Chrome |
| `npm run release-check` | Runs both. Do this before every deployment: it stops with an error if anything fails |
| `npm run reset` | Deletes the working copy, so the next start uses the original data (stop the portal first) |

If Chrome is not in the usual place, set `CHROME_PATH`.

## Try it in one minute

1. **No pass:** use a "Try it" button. The server refuses and shares nothing.
2. **Recruiter:** select 0001, then the green **Start review** door. It moves to Open.
3. **Recruiter:** select 0004, then **No door to Pending**. Refused: a closed application cannot go back to Pending.
4. **Viewer:** select 0002, then a red door. Refused: a Viewer can only look.
5. **Test report:** select any square to see what was sent and what came back.

You can also drag an application into a room.

## Rules

**Moves**

| From | To Pending | To Open | To Closed |
|---|---|---|---|
| Pending | No | Start review | Withdraw |
| Open | Return to queue | No | Close |
| Closed | **No** | Reopen | No |

**Passes**

| | Recruiter | Viewer | No pass |
|---|---|---|---|
| See applications and the door log | Yes | Yes | No |
| Move an application | Yes | No | No |
| Reset the data | Yes | No | No |
| Read the test report | Yes | Yes | Yes |
| Run the checks again | Yes | Yes | No |

The server signs each pass it gives out, and refuses a pass that was made up, edited, expired or handed back. The browser keeps the pass in a cookie that page scripts cannot read. Any address that is not on the list in `src/access.js` is refused.

## Deployment

The live demo runs on Vercel. `vercel.json` serves `public/` as files and sends every `/api` request to `api/index.js`, which runs the same server code and guard as on localhost.

1. Run `npm run release-check`. Deploy only if everything passes.
2. Push to `main`, then start a new deployment in Vercel. Pushing alone does not update the live demo, because the Vercel project is not linked to GitHub. Its build fetches the latest `main` from this repository.
3. During the build, `scripts/make-pass-key.js` makes a new random key for signing passes. It is never in the repository.

## From original input to output

1. **Original input:** `data/original/practice-data.csv` (24 records, 5 fields), with `data-dictionary.csv` and `validation-template.csv`. None of them is ever changed.
2. **Checks on start:** columns, IDs and allowed values.
3. **Working copy:** `output/applications.working.json`, created on the first start. Only `status` changes, and only through an allowed move. A `source` label and the move history are added.
4. **Evidence:** `output/validation-results.csv` uses the columns of the supplied template. Screenshots and the requests sent are in `output/evidence/`.

| Field | Values in the file |
|---|---|
| `application_id` | APPLICATION-0001 to APPLICATION-0024 |
| `role` | 10 owner, 8 agent, 6 requester |
| `status` | 10 pending, 9 open, 5 closed |
| `submitted_date` | Placeholders such as `Submitted Date 1` |
| `reviewer_role` | 15 recruiter, 9 viewer |

No values are missing. The missing-value tests blank one date in a temporary copy.

## Assumptions

- **The inputs do not define the move rules or permissions.** The rules above are my own.
- **Pass names** come from `reviewer_role`. Your pass decides what you may do. The `reviewer_role` on an application is shown as information only.
- **`role`** describes the application and gives no permission.
- **Dates:** the data dictionary says `submitted_date` is an ISO date/time, but the file has placeholders. They are shown as supplied. A missing date is shown as "Missing", never filled in.

## Limitations

- **Choosing a pass stands in for signing in.** Anyone can choose any pass, so this shows permissions, not proof of identity. Real use needs real accounts.
- On localhost, everyone using the running portal shares one set of data.
- The door log and the list of handed-back passes are kept in memory, so a restart clears them. A pass lasts 8 hours.
- **On the live demo, each visitor has their own copy of the data**, kept in a signed cookie for 8 hours, because Vercel can run several servers that share no memory. Editing the cookie does not work, but restoring an older one brings back that visitor's older data. A handed-back pass could also work again on another server until it expires.
- The live demo's door log keeps about the last 10 attempts.
- The page does not refresh by itself when someone else moves an application.
- The portal needs a running Node.js server. A files-only host such as GitHub Pages cannot enforce the rules.

## Project structure

```
server.js             starts the portal on port 4100
api/index.js          starts the portal on Vercel
vercel.json           Vercel settings
src/access.js         passes and permissions
src/visitor-copy.js   each visitor's own data on the live demo
src/portal.js         the server: page, passes, guard, door log
src/checks.js         the 46 server checks
application-api/      the applications API: data, input checks and move rules
public/               the page
data/original/        supplied files, unchanged
scripts/validate.mjs  browser cases and the QA report
test/                 automated tests
output/               results and evidence
```

Built with Node.js, Express and plain HTML, CSS and JavaScript. The Barlow typeface is included under the SIL Open Font License (`public/fonts/BARLOW-LICENSE.txt`).
