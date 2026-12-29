# Demo Credentials (100% Fictional Data)

All seeded accounts share the password: **`Demo@1234`** *(override via `SEED_PASSWORD` env var when seeding).*

| Role | Email | Branch | What to Try |
|---|---|---|---|
| **Patient** | `patient@haspataltech.demo` | Panthapath | Book a slot, track live serial & ETA, view approved HbA1c report, check invoices & alerts |
| **Receptionist** | `reception@haspataltech.demo` | Panthapath | Cross-branch phone/MRN lookup, walk-in booking, billing ledger (discount cap, partial pay, refund), audit log, process outbox |
| **Doctor** | `doctor@haspataltech.demo` | Panthapath | Call next / complete / skip serials (watch `/queue` update live), order lab test, trigger Emergency Delay |
| **Lab Tech** | `lab@haspataltech.demo` | Panthapath | Collect sample, enter results, submit for review, test optimistic lock `409` across two tabs |
| **Pathologist** | `pathologist@haspataltech.demo` | Panthapath | Review `PENDING_REVIEW` CBC order and click **Approve & Publish** (triggers patient alert & report unlock) |
| **Admin** | `admin@haspataltech.demo` | All branches | Full branch-wise KPIs, audit log across all centers, unrestricted doctor & queue oversight |

Additional fictional doctors exist at Dhanmondi (`doctor2@haspataltech.demo`) and Uttara (`doctor3@haspataltech.demo`), plus a second patient (`patient2@haspataltech.demo`) to demonstrate cross-patient IDOR protection (`403`).
