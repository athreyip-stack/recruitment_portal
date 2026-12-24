# QA report

**Result: 57 of 57 cases passed.** Run on 2026-12-24 16:22 UTC with Node.js v22.24.0 and Chrome 159.0.8154.112. All data is synthetic.

This file is written by `npm run validate` from observed results. A case passes only when the observed text is exactly the expected text.

## Release decision

All cases passed, so this version is ready for a demo deployment. The checks are run before each deployment.

## What was tested

| Area | Cases | Question |
|---|---|---|
| Browser | 11 | Does a person see the right result, and does the data stay correct? |
| Moves | 27 | Every status to every status, with a Recruiter pass, a Viewer pass and no pass |
| Access | 11 | Can the guard be tricked with a made-up, edited, claimed or returned pass? |
| Input and data | 8 | Normal, missing, empty and unreadable input, and data that stays correct |

Each case starts with a fresh copy of the original data. After every attempted move, the stored status is read back from the server, so a refusal counts only if nothing changed.

The expected answers are written by hand in `src/checks.js`, separately from the portal's rules. A mistake in the rules therefore makes a case fail.

| Code | Meaning |
|---|---|
| 200 | Allowed |
| 400 | The input is missing or cannot be used |
| 401 | No valid pass |
| 403 | The pass does not permit this |
| 404 | No such application |
| 409 | The workflow has no such move |

## Browser cases

| ID | Case | Expected | Observed | Result | Evidence |
|---|---|---|---|---|---|
| T01 | Normal input: a Recruiter starts the review of 0001 | Allowed. 0001 moved from Pending to Open.; rooms 9/10/5 | Allowed. 0001 moved from Pending to Open.; rooms 9/10/5 | PASS | [Screenshot](output/evidence/T01.png) |
| T02 | Missing or empty input: 0003 has no submitted date (temporary copy of the file) | Submitted shown as Missing; rooms 10/9/5 | Submitted shown as Missing; rooms 10/9/5 | PASS | [Screenshot](output/evidence/T02.png) |
| T03 | Constraint violation: a Recruiter tries to send 0004 from Closed to Pending | Refused. closed → pending is not an allowed move. 0004 was not moved.; rooms 10/9/5 | Refused. closed → pending is not an allowed move. 0004 was not moved.; rooms 10/9/5 | PASS | [Screenshot](output/evidence/T03.png) |
| T04 | Invalid move by dragging: 0004 is dropped in the Pending room | Refused. closed → pending is not an allowed move. 0004 was not moved.; rooms 10/9/5 | Refused. closed → pending is not an allowed move. 0004 was not moved.; rooms 10/9/5 | PASS | [Screenshot](output/evidence/T04.png) |
| T05 | Unauthorized: a Viewer tries to start the review of 0002 | Refused. A Viewer pass can look, but cannot move applications. 0002 was not moved.; rooms 10/9/5 | Refused. A Viewer pass can look, but cannot move applications. 0002 was not moved.; rooms 10/9/5 | PASS | [Screenshot](output/evidence/T05.png) |
| T06 | Unauthorized: a visitor with no pass tries to look inside | Refused. You need a pass to do this.; applications on screen 0 | Refused. You need a pass to do this.; applications on screen 0 | PASS | [Screenshot](output/evidence/T06.png) |
| T07 | Unauthorized: a visitor with no pass tries to move 0001 | Refused. You need a pass to do this.; rooms afterwards 10/9/5 | Refused. You need a pass to do this.; rooms afterwards 10/9/5 | PASS | [Screenshot](output/evidence/T07.png) |
| T08 | Pass handed back: applications leave the screen | Before 24 on screen; after 0 on screen | Before 24 on screen; after 0 on screen | PASS | [Screenshot](output/evidence/T08.png) |
| T09 | Door log: allowed and refused attempts are both recorded | Refused, Viewer, 0001: Pending to Open; Allowed, Recruiter, 0001: Pending to Open | Refused, Viewer, 0001: Pending to Open; Allowed, Recruiter, 0001: Pending to Open | PASS | [Screenshot](output/evidence/T09.png) |
| T10 | Reset after a change | Rooms 9/10/5, then 10/9/5 | Rooms 9/10/5, then 10/9/5 | PASS | [Screenshot](output/evidence/T10.png) |
| T11 | Keyboard only: a Recruiter selects 0001 and opens Start review | Focus stays on 0001, then on Start review; rooms 9/10/5 | Focus stays on 0001, then on Start review; rooms 9/10/5 | PASS | [Screenshot](output/evidence/T11.png) |

## Invalid moves and permissions

| ID | Case | Expected | Observed | Result | Evidence |
|---|---|---|---|---|---|
| M01 | Recruiter pass: pending to pending | 409; stored status pending | 409; stored status pending | PASS | [Requests](output/evidence/api-checks.json) |
| M02 | Recruiter pass: pending to open | 200; stored status open | 200; stored status open | PASS | [Requests](output/evidence/api-checks.json) |
| M03 | Recruiter pass: pending to closed | 200; stored status closed | 200; stored status closed | PASS | [Requests](output/evidence/api-checks.json) |
| M04 | Recruiter pass: open to pending | 200; stored status pending | 200; stored status pending | PASS | [Requests](output/evidence/api-checks.json) |
| M05 | Recruiter pass: open to open | 409; stored status open | 409; stored status open | PASS | [Requests](output/evidence/api-checks.json) |
| M06 | Recruiter pass: open to closed | 200; stored status closed | 200; stored status closed | PASS | [Requests](output/evidence/api-checks.json) |
| M07 | Recruiter pass: closed to pending | 409; stored status closed | 409; stored status closed | PASS | [Requests](output/evidence/api-checks.json) |
| M08 | Recruiter pass: closed to open | 200; stored status open | 200; stored status open | PASS | [Requests](output/evidence/api-checks.json) |
| M09 | Recruiter pass: closed to closed | 409; stored status closed | 409; stored status closed | PASS | [Requests](output/evidence/api-checks.json) |
| M10 | Viewer pass: pending to pending | 403; stored status pending | 403; stored status pending | PASS | [Requests](output/evidence/api-checks.json) |
| M11 | Viewer pass: pending to open | 403; stored status pending | 403; stored status pending | PASS | [Requests](output/evidence/api-checks.json) |
| M12 | Viewer pass: pending to closed | 403; stored status pending | 403; stored status pending | PASS | [Requests](output/evidence/api-checks.json) |
| M13 | Viewer pass: open to pending | 403; stored status open | 403; stored status open | PASS | [Requests](output/evidence/api-checks.json) |
| M14 | Viewer pass: open to open | 403; stored status open | 403; stored status open | PASS | [Requests](output/evidence/api-checks.json) |
| M15 | Viewer pass: open to closed | 403; stored status open | 403; stored status open | PASS | [Requests](output/evidence/api-checks.json) |
| M16 | Viewer pass: closed to pending | 403; stored status closed | 403; stored status closed | PASS | [Requests](output/evidence/api-checks.json) |
| M17 | Viewer pass: closed to open | 403; stored status closed | 403; stored status closed | PASS | [Requests](output/evidence/api-checks.json) |
| M18 | Viewer pass: closed to closed | 403; stored status closed | 403; stored status closed | PASS | [Requests](output/evidence/api-checks.json) |
| M19 | No pass: pending to pending | 401; stored status pending | 401; stored status pending | PASS | [Requests](output/evidence/api-checks.json) |
| M20 | No pass: pending to open | 401; stored status pending | 401; stored status pending | PASS | [Requests](output/evidence/api-checks.json) |
| M21 | No pass: pending to closed | 401; stored status pending | 401; stored status pending | PASS | [Requests](output/evidence/api-checks.json) |
| M22 | No pass: open to pending | 401; stored status open | 401; stored status open | PASS | [Requests](output/evidence/api-checks.json) |
| M23 | No pass: open to open | 401; stored status open | 401; stored status open | PASS | [Requests](output/evidence/api-checks.json) |
| M24 | No pass: open to closed | 401; stored status open | 401; stored status open | PASS | [Requests](output/evidence/api-checks.json) |
| M25 | No pass: closed to pending | 401; stored status closed | 401; stored status closed | PASS | [Requests](output/evidence/api-checks.json) |
| M26 | No pass: closed to open | 401; stored status closed | 401; stored status closed | PASS | [Requests](output/evidence/api-checks.json) |
| M27 | No pass: closed to closed | 401; stored status closed | 401; stored status closed | PASS | [Requests](output/evidence/api-checks.json) |

## Unauthorized access

| ID | Case | Expected | Observed | Result | Evidence |
|---|---|---|---|---|---|
| A01 | Read the list with no pass | 401; no application data in the answer | 401; no application data in the answer | PASS | [Requests](output/evidence/api-checks.json) |
| A02 | Use a made-up pass | 401; stored status pending | 401; stored status pending | PASS | [Requests](output/evidence/api-checks.json) |
| A03 | Claim to be a recruiter without a pass | 401; stored status pending | 401; stored status pending | PASS | [Requests](output/evidence/api-checks.json) |
| A04 | Viewer claims to be a recruiter | 403; stored status pending | 403; stored status pending | PASS | [Requests](output/evidence/api-checks.json) |
| A05 | Viewer edits the pass to say recruiter | 401; stored status pending | 401; stored status pending | PASS | [Requests](output/evidence/api-checks.json) |
| A06 | Use a pass after handing it back | 401; stored status pending | 401; stored status pending | PASS | [Requests](output/evidence/api-checks.json) |
| A07 | Viewer tries to reset the data | 403; counts still 9/10/5 | 403; counts still 9/10/5 | PASS | [Requests](output/evidence/api-checks.json) |
| A08 | Ask for a pass that does not exist | 400; pass null | 400; pass null | PASS | [Requests](output/evidence/api-checks.json) |
| A09 | Recruiter uses an address that is not on the list | 403; counts still 10/9/5 | 403; counts still 10/9/5 | PASS | [Requests](output/evidence/api-checks.json) |
| A10 | Viewer reads the list | 200; 24 applications | 200; 24 applications | PASS | [Requests](output/evidence/api-checks.json) |
| A11 | Live demo: a visitor edits their saved data | 200; stored status pending | 200; stored status pending | PASS | [Requests](output/evidence/api-checks.json) |

## Input and data

| ID | Case | Expected | Observed | Result | Evidence |
|---|---|---|---|---|---|
| D01 | Normal input: read the supplied file | 200; 24 applications; 10/9/5 | 200; 24 applications; 10/9/5 | PASS | [Requests](output/evidence/api-checks.json) |
| D02 | Missing input: move with no status | 400; stored status pending | 400; stored status pending | PASS | [Requests](output/evidence/api-checks.json) |
| D03 | Empty input: move with a blank status | 400; stored status pending | 400; stored status pending | PASS | [Requests](output/evidence/api-checks.json) |
| D04 | Unreadable request | 400; stored status pending | 400; stored status pending | PASS | [Requests](output/evidence/api-checks.json) |
| D05 | Move an application that does not exist | 404; counts still 10/9/5 | 404; counts still 10/9/5 | PASS | [Requests](output/evidence/api-checks.json) |
| D06 | Blank date in the source file | 200; date left blank | 200; date left blank | PASS | [Requests](output/evidence/api-checks.json) |
| D07 | Original file after a move | 200; original file unchanged | 200; original file unchanged | PASS | [Requests](output/evidence/api-checks.json) |
| D08 | Live demo: move on one server, read from another | 200; stored status open; 1 line in the door log | 200; stored status open; 1 line in the door log | PASS | [Requests](output/evidence/api-checks.json) |

## Live demo check

Done by hand on https://recruitment-portal-sandy.vercel.app on 24 December 2026, after deploying commit `034dfbc`. Every version was checked with the automated cases before it was deployed.

| ID | Case | Expected | Observed | Result |
|---|---|---|---|---|
| L01 | No pass: look inside | Refused, no applications shown | Refused. You need a pass to do this. No applications shown | PASS |
| L02 | Viewer: start the review of 0002 | Refused, 0002 stays in Pending | Refused. A Viewer pass can look, but cannot move applications. Rooms 10/9/5 | PASS |
| L03 | Recruiter: start the review of 0001 | Allowed, rooms 9/10/5 | Allowed. 0001 moved from Pending to Open. Rooms 9/10/5 | PASS |
| L04 | Recruiter: send 0004 from Closed to Pending | Refused, 0004 stays in Closed | Refused. closed → pending is not an allowed move. Rooms 9/10/5 | PASS |
| L05 | Reload the page | Rooms 9/10/5 and four lines in the door log | Rooms 9/10/5 and four lines in the door log | PASS |
| L06 | Run the server checks on Vercel | 46 of 46 | 46 of 46 | PASS |

[Screenshot after L04](output/evidence/live-demo.jpg)

## Defects found and fixed during testing

| Defect | Found by | Fix |
|---|---|---|
| Choosing a pass sent an "erase" cookie just before the new one. Clients that read only the first cookie were treated as having no pass | First run of the server checks: 42 of 44 automated tests failed | `src/access.js` now cancels the old pass and sends one cookie |
| After every selection or move, the keyboard lost its place on the page | Repeating the browser cases on the live demo | `public/js/plan.js` now returns focus to the same button. T11 was added to check it |
| On the live demo, a move was reported as allowed but the application stayed where it was. Vercel was running several copies of the server, each with its own data | Repeating the browser cases on the live demo | Each visitor's statuses and door log now travel in a signed cookie (`src/visitor-copy.js`). D08 and A11 were added to check it |

## Were the tests able to fail?

Two rules were broken on purpose, one at a time, then restored:

| Change | Cases that failed |
|---|---|
| Viewer pass allowed to move applications | M10 to M18 and A04 |
| Closed to Pending allowed | M07 |

These two trials were run by hand on 24 December 2026 and are not part of `npm run validate`.

## Not tested

- Load, many people at once, and browsers other than Chrome.
