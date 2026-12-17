# Beta data and repeatable setup

Only use the repository-root manager. On a new installation follow [setup](PUBLIC_BETA_SETUP_GUIDE.md). With the stack running, run `node beta/manage.cjs seed`. Add `--qa` for the separate verification project. The manager checks Compose labels, the database name, bootstrap role and named mount before feeding an in-memory staff list to `beta/seed.sql` over stdin. The SQL transaction checks the target, matches bcrypt hashes on rerun and uses unique keys to avoid duplicate rows. A key mismatch stops the transaction. Do not run the SQL independently. Existing appointments, feedback and status changes survive a seed rerun.

All sites have the suffix **Demo Hospital** and use Demo City, Fictional District 000000. Verified is a simulated database flag. There is no real affiliation or clinical credential.

| Site | Fictional address | Doctors and corresponding demo clinics |
| --- | --- | --- |
| Juniper | 11 Aster Lane | Aster · General Medicine, Birch · Cardiology, Coral · Orthopedics |
| Moonstone | 12 Ripple Way | Dune · Dermatology, Ember · Pediatrics, Flint · General Medicine |
| Sunbird | 13 Mosaic Road | Grove · Cardiology, Hazel · Orthopedics, Indigo · Dermatology |
| Fern Valley | 14 Lantern Walk | Jade · Pediatrics, Kite · General Medicine, Lumen · Cardiology |
| Blue Orchard | 15 Orbit Avenue | Maple · Orthopedics, Nova · Dermatology, Opal · Pediatrics |

Each doctor is marked Demo. Each department has a corresponding service. The existing availability API computes 16 half-hour slots per doctor per open future day, 09:00 to 16:30, ending at 17:00 demo time. Reservations remove active slots. Empty placeholder appointments are unnecessary. The test checks all 240 slots on an unused date. There are 21 restricted staff accounts, including five hospital administrators and one system administrator. Tester patients are generated at signup.

## Fresh round without deleting records

Stop the connector first if applicable. Use a new unique lowercase name of 3 to 16 alphanumeric characters starting with a letter. Each round has its own project, keys and volume. Only one non-QA round can occupy port 18111.

```powershell
node beta/manage.cjs stop
node beta/manage.cjs init --round=classone
node beta/manage.cjs up --round=classone
node beta/manage.cjs status --round=classone
node beta/manage.cjs stop --round=classone
node beta/manage.cjs up
```

The example returns to the original beta. Use the same round flag every time for the fresh cohort. Never reuse a name or transfer data from the development environment. A stopped project retains its volume. Track retained rounds and arrange owner-approved disposal when due. Feedback expiry runs while the backend is online and at startup.
