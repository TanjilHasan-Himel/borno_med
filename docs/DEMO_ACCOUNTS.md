# Demo Credentials (100% Fictional Data)

All seeded accounts share the password: **`Demo@1234`** *(override via `SEED_PASSWORD` env var when seeding).*

| Role | Email | Branch | What to Try |
|---|---|---|---|
| **Patient** | `patient@haspataltech.demo` | Panthapath | Book a slot, track live serial & ETA, view approved HbA1c report, print QR A4 Visit/Rx slip, check invoices & alerts |
| **Receptionist** | `reception@haspataltech.demo` | Panthapath | Cross-branch phone/MRN lookup, walk-in booking, billing ledger (discount cap, partial pay, refund), audit log, Email/SMS preview outbox |
| **Doctor** | `doctor@haspataltech.demo` | Panthapath | Call next / complete / skip serials, write Rx notes, multi-select lab tests at once, share public profile (`/doctors/[id]`), trigger Emergency Delay |
| **Lab Tech** | `lab@haspataltech.demo` | Panthapath | Collect sample by booth (`Sample Booth 1`, `X-Ray Room 105`, `ECG Room 108`), enter results, submit for review |
| **Pathologist** | `pathologist@haspataltech.demo` | Panthapath | Review `PENDING_REVIEW` orders and single or batch **Approve & Publish** (triggers patient alert & report unlock) |
| **Admin** | `admin@haspataltech.demo` | All branches | Full branch-wise KPIs, Onboard New Doctor form (`/reception` -> Branch KPIs), audit log across all centers, unrestricted doctor & queue oversight |

Additional fictional doctors exist at Dhanmondi (`doctor2@haspataltech.demo`) and Uttara (`doctor3@haspataltech.demo`), plus a second patient (`patient2@haspataltech.demo`) to demonstrate cross-patient IDOR protection (`403`).
