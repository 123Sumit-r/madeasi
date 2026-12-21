# MADEASI V1.1 · Hospital discovery and booking

Verified 21 December 2026 on the original Windows application at [localhost:5173](http://localhost:5173). The patient directory returned **9 hospitals and 27 doctors**, all explicitly marked demo. The local database also contains one earlier QA hospital and one QA doctor. Both remain stored and excluded from patient discovery.

## Try the workflow

1. Sign in with a patient account. Open **Patient Dashboard**. The two hospital searches sit directly below the welcome panel. Use synthetic information for demo visits.
2. In **Find Hospital by Location**, try `Noida`, `Sector 18`, `201301` or `Indirapuram`. Choose a suggestion or submit the typed text.
3. Alternatively, use **Clear Search** and enter `riverleaf` in **Find Hospital by Name**. The three branches have separate addresses. Enter `Noida` in the location box and submit the **name** search to combine both criteria. The location button uses just the location.
4. On **Riverleaf Hospital · Noida (Demo)**, choose **View Hospital**. Filter by **General Medicine → General Practice**. Select **View Profile** on **Dr Ira Sen (Demo)**. Back returns to the same filters and results.
5. Check the fee, conditions treated, qualifications, consultation hours and calendar. Choose **Book Appointment**, a date, an open time, visit type and a synthetic chief complaint. Select **Confirm Appointment**. Both searches carry the registered hospital and doctor IDs through the same form.
6. On the dashboard, select **My Appointments → Upcoming Appointments → View Details**. Today's waiting visits show a live queue position. Reschedule with **Reschedule → choose date and time → Save Slot** or use **Cancel**. Closed visits move to **Appointment History**.
7. For the alternate doctor entry point use **Find Doctors & Hospitals → Doctors → View Profile**. For a doctor's own calendar, use an authorized doctor session and select **Doctor Dashboard → Profile & availability → Availability → Week**. **OPD Consultation Queue → Call next** advances today's queue. Demo staff logins are disabled after verification.

## Actual PostgreSQL records

The original `mediqueue_db` now contains 10 hospital rows, 28 doctor rows, 45 users, six patients and three original appointments. New rows include nine hospital administrator identities, 27 doctor identities, nine hospitals, 27 doctors and 27 saved schedules. Locations come from the registered hospital rows. Each doctor name below carries the displayed prefix “Dr” and suffix “(Demo)”.

| ID | Registered hospital name | Locality and PIN | General practice | Dermatology | Orthopaedic surgery |
|---|---|---|---|---|---|
| 86 | Riverleaf Hospital · Noida (Demo) | Sector 18, 201301 | Ira Sen | Dev Mehra | Ria Sethi |
| 87 | Orchid Family Clinic · Noida (Demo) | Sector 62, 201309 | Nikhil Roy | Aditi Jain | Anil Suri |
| 88 | Meadow Care Hospital · Noida (Demo) | Sector 137, 201305 | Sana Gupta | Pia Kapoor | Omar Shah |
| 89 | Riverleaf Hospital · Delhi (Demo) | Dwarka Sector 12, 110078 | Leena Batra | Nitin Rao | Maya Kaur |
| 90 | Orchid Family Clinic · Delhi (Demo) | Lajpat Nagar, 110024 | Tara Joshi | Arjun Saini | Isha Das |
| 91 | Meadow Care Hospital · Delhi (Demo) | Rohini Sector 9, 110085 | Kunal Bose | Reva Nair | Anya Paul |
| 92 | Riverleaf Hospital · Ghaziabad (Demo) | Indirapuram, 201014 | Vivek Gill | Rhea Jain | Varun Sen |
| 93 | Orchid Family Clinic · Ghaziabad (Demo) | Vaishali Sector 4, 201010 | Asha Singh | Neha Ali | Naman Roy |
| 94 | Meadow Care Hospital · Ghaziabad (Demo) | Raj Nagar, 201002 | Kiara Sood | Rahul Kapoor | Diya Rao |

All nine sites list daily hours of 08:00–22:00 IST. The three specialties have daily schedules of 09:00–22:00, 10:00–20:00 and 11:00–21:00 respectively. Visits last 30 minutes, with a 13:00–14:00 break. Recorded fees span ₹425–₹825. Contact numbers and reserved-domain mailboxes are fictional. Demo bookings create real local appointment records and provide no medical service.

| Screen | Filters and values observed |
|---|---|
| Doctors | City (Delhi, Ghaziabad, Noida), availability (today or tomorrow), language (English, Hindi), consultation type (In-person, Online) |
| Hospitals | City or location (including localities and PINs), hospital type (Clinic, Multi-specialty, Private) |
| Hospital details | Department (General Medicine, Dermatology, Orthopaedics), specialization (General Practice, Dermatology, Orthopaedic Surgery), availability (today or tomorrow) |

All filters allow an unrestricted selection. The doctor tab matches names or specializations. The hospital tab matches hospital names. Both tabs return six cards per page by default.

## Implementation and files

- [Migration 12](../../database/migrations/12_local_discovery.sql) adds demo flags, locality, opening hours, conditions treated and optional latitude, longitude and external place ID. [Seed 12](../../database/seeds/12_local_demo_directory.sql) is an explicit local operation. Replay preserves registration IDs, identities and schedules. It does not run on every restart. See [migration instructions](../../DATABASE_MIGRATION_GUIDE.md).
- Under `backend/src/main/java/com/mediqueue`, `controller/DiscoveryController.java` and `service/DiscoveryService.java` supply patient-only options, combined location/name matching, details by hospital ID and filtered doctor lists. `controller/DoctorProfileController.java`, `service/DoctorCalendar.java` and `service/impl/AppointmentServiceImpl.java` reuse the calendar and booking checks. The booking transaction holds the provider and registration locks while checking availability. `controller/PatientEmergencyController.java` and `repository/AppointmentRepository.java` separate all upcoming visits from paged history and return provider details, positions and unread counts for the signed-in patient.
- [API reference](../../API_ENDPOINTS.md) covers `GET /api/v1/search/options`, extended `/search/hospitals`, `/search/doctors`, doctor profile/calendar and paged `/patients/me/emergency-updates`. Both search paths use the existing `POST /api/v1/appointments`. Future external results can link to a registered hospital through its optional place ID. Booking requires an active local hospital and a doctor registered there. No maps, GPS or external discovery service is connected.
- Under `frontend/src`, `App.jsx`, `account/HospitalFinder.jsx`, `account/discovery.js`, `pages/Discovery.jsx`, `pages/DoctorVisit.jsx` and `account/DoctorProfile.jsx` share the results, hospital details, profile and booking routes. Router history retains criteria, result page and hospital filters. `pages/dashboards/PatientDashboard.jsx`, `services/dashboardService.js` and `account/usePatientCalendar.js` handle dashboard data and live refresh. `beta/LegacyBooking.jsx` keeps the previous form available only outside the original local account flow. No changes to JWT, Resend configuration, Docker, AI logic or the Day 17 socket protocol.
- Focused tests in `frontend/tests/discovery.test.mjs` and `backend/src/test/java/com/mediqueue/controller/DiscoveryControllerTest.java` cover filter sets, URL encoding, booking dates, access checks, binding and caching.

## Verification

| Check | Observed result |
|---|---|
| Backend | Offline Maven test suite on an isolated PostgreSQL copy of the schema with mock mail. 171 passed, zero failed or skipped, including four live socket tests. |
| Frontend | 26 Node tests passed. Oxlint with warnings denied and the original local accounts Vite production build passed. |
| AI | Five Python unittest cases passed. A synthetic dashboard triage request displayed AI Live Service. |
| Seeding | Running the seed twice preserved counts and IDs. Each city returned three hospitals with nine doctors. |
| Search | Authenticated API checks passed for all three cities, partial and mixed case, complete name, repeated branch names, sector, locality, PIN, combined filters, invalid inputs and hidden QA data. Chrome verified the autocomplete data, empty states, Clear Search, Clear Filters, both default counts, four doctor filters and two hospital filters. |
| Navigation and booking | Both dashboard paths opened hospital 86 and doctor 53. Both confirmed with HTTP 201 and entered the waiting lifecycle. Browser Back restored the query and hospital filters. The direct Doctors tab also confirmed a visit on a 390 px viewport and opened View Details. |
| Appointment protection | The first reservation disappeared from another patient's available times. A duplicate returned 409. Two simultaneous requests for one slot returned 201 and 409. An inactive doctor or hospital produced no slots and rejected both booking and rescheduling. Paused availability and emergency leave blocked new bookings. |
| Lifecycle and live queue | Rescheduling succeeded. Cancellation moved the specific visit into history and changed the active total from two to one. Calling the first patient showed Your turn and moved the second from position two to one. Completion appeared on the patient dashboard. |
| Emergency leave and privacy | The doctor preview identified one affected visit. The dashboard alerted automatically. One notice survived sign-out and fresh login, the other patient had none, and the private reason was absent from checked patient data. Withdrawal restored the waiting position. |
| Authentication | Synthetic patient, doctor, hospital admin and system admin signed in. A different hospital's availability edit and doctor access to patient search options both returned 403. |
| Responsive layout | Local Chrome at 1440, 1280, 820 and 390 CSS pixels showed no document overflow on the dashboard, both search tabs, hospital details and doctor profile. These were browser viewport checks. No physical-device or cross-browser test was run. |

The original dashboard tied Health ID rendering to secondary requests and used limited appointment data for counts. The revised flow loads patient identity first, avoids the second appointment list request, retains the same patient's current page during refresh and retries transient failures. The existing socket handles live changes with the 20-second disconnected fallback. No 502 or persistent reconnect occurred during the final journeys. A stopped or restarting upstream server can still interrupt requests.

Temporary patients, visits, leave, test alerts and isolated regression databases were removed. Demo staff access was disabled again. No real email or SMS was sent. All three application listeners were verified on loopback. PostgreSQL itself listens on all interfaces with host access rules restricted to IPv4 and IPv6 loopback. No network settings were changed.

## Screenshots

| View | Evidence |
|---|---|
| Desktop dashboard | [Before](before-1440.png) · [After](after-1440.png) |
| Mobile dashboard | [Before](before-390.png) · [After](after-390.png) |
| Discovery | [Doctors](Doctors.png) · [Hospitals](Hospitals.png) · [Hospital details](hospital-details.png) |
| Calendars | [Doctor week](doctor-calendar.png) · [Patient profile and calendar](doctor-profile.png) |
| Patient journey | [Confirmed visit and queue](booked.png) · [Emergency alert](emergency-alert.png) |

## Local startup

The original application is already running. To start it again from PowerShell with this installation's existing private configuration, run

```powershell
Set-Location C:\mediqueue
.\start-madeasi.cmd
Start-Process -FilePath 'http://localhost:5173'
```

No reseeding is needed. Use the existing patient login. The temporary test identities shown in screenshots are unavailable for manual sign-in.
