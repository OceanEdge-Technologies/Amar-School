# Amar School — UI Test Walkthrough (Registration → Login → All Roles)

Use this as a **manual UI checklist**. Every value below is copy-paste ready.
Test in the browser only; no API calls are needed.

> **Self-serve onboarding is now live:** a new user can create a school/coaching center
> from `/register` and become its Head Teacher/Director immediately; teachers, staff and
> students send join requests. See [`SELF_SERVE_ONBOARDING.md`](SELF_SERVE_ONBOARDING.md).
> The staging app is <https://amarschool.oceanedgetech.com>; the localhost URLs below are for the
> local demo stack.

---

## 0. Before you start

### URLs

| Service | URL |
| :--- | :--- |
| App (start here) | <http://localhost:3000/login> |
| Backend health | <http://localhost:8000/health/ready> |

> The landing page `/` is a developer showcase. Start at `/login`.

### Start / restart the stack

```bash
# From the repository root
docker compose up -d
docker compose exec backend python manage.py migrate
docker compose exec backend python manage.py seed_demo_data
```

Start the frontend in a second terminal:

```bash
cd frontend
corepack pnpm install
pnpm dev
```

The demo tenant is **মিরপুর আদর্শ উচ্চ বিদ্যালয় (ডেমো)** (`demo-school`), plan **PREMIUM**.

### Wipe and reseed the demo (recommended before a fresh test)

```bash
docker compose exec backend python manage.py seed_demo_data --reset
```

> `--reset` flushes the **local** database and recreates the demo. Never run it against staging or production.

### SMS OTP codes (registration / PIN reset)

In **local development**, the OTP is shown directly on the verification screen in a blue **“Development OTP”** banner. You do not need to read server logs to complete the UI flow.

The backend also logs the code as a fallback:

```bash
docker compose logs -f backend | grep --line-buffered "verification code"
```

```text
Amar School verification code: 123456. Valid for 5 minutes. Do not share this code.
```

> Development OTP echo is controlled by `OTP_DEV_ECHO`. It is `True` in `config.settings.development` and **False** in production. Never enable it in staging or production.

---

## 1. Demo accounts (copyable)

Use the same PIN for every demo account: **`246810`**

| Role | Phone | PIN | What it tests |
| :--- | :--- | :--- | :--- |
| Head Teacher | `01711000001` | `246810` | Full leadership workflow |
| Teacher | `01711000002` | `246810` | Teaching, attendance, marks, notes, leave |
| Teacher 2 | `01711000005` | `246810` | Second teacher for feedback/observations |
| Authorized Staff | `01711000003` | `246810` | Student/teacher records, documents, attendance view |
| Student | `01711000004` | `246810` | Own attendance, results, notes, leave, feedback |
| Pending Teacher | `01711000099` | `246810` | Limited waiting screen until Head Teacher approves |

The PR **pending teacher** account is already waiting for approval when the demo is seeded.
It is useful for testing approval **without** the registration/OTP flow.

> **Important:** `01711000050` is **only a new-registration test number** in section 2. It is **not** a pre-seeded login account. Logging in with it returns “Invalid mobile number or PIN” until you complete registration and the Head Teacher approves it. If you run `seed_demo_data --reset`, any account you registered earlier is removed, so use the table above again.

---

## 2. Registration → OTP → Head approval → Login

Use a phone number that does **not** exist yet. `01711000050` is free after a reset.

> This number is for **creating** a new account. Do not try to log in with it before section 2.5 (Head Teacher approval).

### Step 2.1 — Open registration

Go to <http://localhost:3000/register>.

Fill:

| Field | Value |
| :--- | :--- |
| পূর্ণ নাম (বাংলায়) | `রুমানা আক্তার` |
| Full Name (English) | `Rumana Akter` |
| মোবাইল নম্বর / Mobile | `01711000050` |
| প্রতিষ্ঠান / Institution | `মিরপুর আদর্শ উচ্চ বিদ্যালয় (ডেমো) (demo-school)` |
| ভূমিকা / Role | `শিক্ষক (Teacher)` |
| ৬ সংখ্যার পিন / PIN | `246810` |
| পিন নিশ্চিত করুন / Confirm PIN | `246810` |

Click **“OTP পাঠান” / “Send OTP”**.

**Expected:** you are taken to the 6-box OTP screen for `01711000050`.

### Step 2.2 — Read the OTP and verify

On the verification screen, copy the 6-digit code from the blue **“Development OTP”** banner and enter it. Click **Verify**.

**Expected:** you return to `/register` with a green notice saying the phone is verified and the phone field is locked. The button is now **Register / নিবন্ধন করুন**.

If the banner is not visible, read the same code from backend logs:

```bash
docker compose logs -f backend | grep --line-buffered "verification 
```

### Step 2.3 — Complete registration

Re-enter the same PIN and confirm PIN (`246810`) and submit.

**Expected:** `/registration-pending` shows:

- Reference number
- Institution: `মিরপুর আদর্শ উচ্চ বিদ্যালয় (ডেমো)`
- Masked phone: `017****0050`
- Message that a Head Teacher must approve the account

### Step 2.4 — Try to login while pending (negative test)

Go to `/login` and try:

```text
Phone: 01711000050
PIN:   246810
```

**Expected:** you are sent back to the pending screen. Logging in now shows the limited waiting screen until the Head Teacher approves.

### Step 2.5 — Head Teacher approves the registration

Log out or use a private window, then login as Head Teacher:

```text
Phone: 01711000001
PIN:   246810
```

On **Dashboard**, find the live card **“অপেক্ষমাণ নিবন্ধন অনুমোদন / Pending Registration Approvals”**.

- Confirm `রুমানা আক্তার` / `+8801711000050` appears.
- Click **Approve / অনুমোদন**.

**Expected:** success banner; the row disappears.

### Step 2.6 — Login as the newly approved user

```text
Phone: 01711000050
PIN:   246810
```

**Expected:** login succeeds and the Teacher dashboard loads.
You should also still see the seeded pending account `01711000099` in the Head Teacher approval card.

### Step 2.7 — Forgot PIN (optional but recommended)

1. Log out.
2. On `/login`, click **“পিন ভুলে গেছেন? / Forgot PIN”**.
3. Phone: `01711000004` (student) or any demo account.
4. Click **Send OTP**, read the code from backend logs, verify it.
5. Set a new PIN, e.g. `135790`, confirm, save.
6. Login with the new PIN.
7. Re-run `seed_demo_data --reset` to restore all demo PINs to `246810`.

### Step 2.8 — Registration troubleshooting

| Symptom | Cause / fix |
| :--- | :--- |
| “Invalid mobile number or PIN” at login | You are using `01711000050`, which is only a registration test number. Use a seeded account from section 1, or finish registration + approval first. |
| Register button shows a validation error | The form now shows the backend field message. The most common cause is a weak PIN: `123456` (sequential) and `111111` (repeated) are rejected. Use `246810`, `258147`, etc. |
| `"undefined" is not a valid choice` | Caused by a stale registration link that contained `role=undefined`. This is fixed: the role now defaults to Teacher. If you still have an old tab open, open <http://localhost:3000/register> fresh and select the role explicitly. |
| OTP expired | Codes are valid for 5 minutes. Go back to registration and send a new OTP after the 60-second resend cooldown. |
| “An account with this phone number already exists” | That number is already registered. Log in instead, or use a fresh number such as `01711000051`. |
| Registration succeeds but only the waiting screen appears | The membership is pending. Log in as Head Teacher (`01711000001`) and approve it on the dashboard. |
| Everything was removed after reset | `seed_demo_data --reset` flushes the local database. Previously registered test accounts no longer exist. |

---

## 3. Head Teacher workflow

Login:

```text
Phone: 01711000001
PIN:   246810
```

### 3.1 Dashboard

Check:

- [ ] Header shows your name, `মিরপুর আদর্শ উচ্চ বিদ্যালয় (ডেমো)`, and **Head Teacher**.
- [ ] Metric cards and charts render.
- [ ] Live **Pending Registration Approvals** card is visible.
- [ ] Seeded pending teacher `01711000099` can be approved or rejected.

### 3.2 Academic structure (`/academic`)

Open **একাডেমিক কাঠামো / Academic Structure**.

- [ ] **Academic Years** tab shows `২০২৬ শিক্ষাবর্ষ` as active and `২০২৭ শিক্ষাবর্ষ` as planned.

**Add year**

| Field | Value |
| :--- | :--- |
| Year name (Bangla) | `UI টেস্ট শিক্ষাবর্ষ` |
| Year name (English) | `UI Test Year` |
| Start date | `2028-01-01` |
| End date | `2028-12-31` |
| Set as active | Off |

Click **Save Year**. Expected: the new year appears.

- [ ] Click **“এই বছরটি সক্রিয় করুন / Set as Active Year”** on the new year. Expected: it becomes active and 2026 becomes inactive.
- [ ] Click **Set as Active Year** on `২০২৬ শিক্ষাবর্ষ` to restore it.

**Add holiday**

| Field | Value |
| :--- | :--- |
| Holiday title | `UI টেস্ট ছুটি` |
| Start date | `2026-12-24` |
| End date | `2026-12-24` |
| Category | `প্রাতিষ্ঠানিক ছুটি / Institutional` |
| Description | `UI walkthrough test holiday` |

Click **Add to Calendar**. Expected: holiday appears; delete it afterwards with the delete action.

### 3.3 Classes (`/classes`)

| Field | Value |
| :--- | :--- |
| Class name (Bangla) | `৭ম শ্রেণি (UI)` |
| Grade level | `7` |
| Room number | `107` |
| Seat capacity | `45` |
| Class teacher | `আহমেদ জিয়া` |

Click **Create Class**.

**Expected:** the card appears with grade 7. Click **Archive** and confirm it becomes archived.

> Room number and class teacher are display-only in this release; class name, year, capacity and active state are saved.

### 3.4 Students (`/students`)

Seeded data: 12 students across classes 8, 9 and 10. Search values: `সাকিব`, `সাদিয়া`, `ST-2026-001`, `10`.

- [ ] Search `সাকিব` → only সাকিব হাসান remains.
- [ ] Click **Details / বিস্তারিত** → drawer shows class, roll, guardian name/phone, enrollment date.
- [ ] Clear search; filter class `১০ম` and status `সক্রিয়`.

**Enroll a student**

Click **শিক্ষার্থী ভর্তি / Enroll Student** and enter:

| Field | Value |
| :--- | :--- |
| Student name (Bangla) | `রাফি ইসলাম` |
| Student name (English) | `Rafi Islam` |
| Class | `১০ম শ্রেণি` |
| Roll number | `21` |
| Guardian name | `মোঃ করিম` |
| Guardian mobile | `01811000101` |
| Student mobile | leave blank |
| Enrollment date | `2026-11-21` |

Click **Confirm Enrollment**.

**Expected:** success banner with a new student ID; the new student appears in the table and survives a page refresh.

**Promote one student**

1. Search `সাদিয়া` (class 9).
2. Open **Details**.
3. Click **পরবর্তী শ্রেণিতে উত্তীর্ণ (Promote)**.
4. Target year: `২০২৭ শিক্ষাবর্ষ`; target class: `১০ম শ্রেণি`; new roll: leave blank.
5. Click **Confirm Promotion**.

**Expected:** success banner; refresh and the student shows class 10 for 2027.

**Bulk promotion (optional, destructive)**

Click **ব্যাচ প্রমোশন / Bulk Promote**:

| Field | Value |
| :--- | :--- |
| Current class | `৯ম শ্রেণি` |
| Target class | `১০ম শ্রেণি` |

Confirm. Expected: every active class 9 student is promoted to class 10 for 2027.

> Do one promotion test at a time. Use `seed_demo_data --reset` afterwards to restore the roster.

**CSV import (optional)**

Click **CSV আমদানি / Import CSV** and upload a file containing:

```csv
student_id,name_bn,name_en,class_code,admission_number,phone_number,contact_phone,roll_number,guardian_name,guardian_phone,address
UI-ST-1001,রাফি ইসলাম,Rafi Islam,C10,ADM-1001,,,21,মোঃ করিম,01811000101,ঢাকা
```

Preview, then commit. Expected: one valid row; student appears in class 10.

### 3.5 Teachers & Staff (`/teachers`)

Seeded: Head Teacher, two Teachers, Authorized Staff.

Click **নতুন শিক্ষক/স্টাফ / Add Teacher**:

| Field | Value |
| :--- | :--- |
| Name (Bangla) | `সাবরিনা আক্তার` |
| Name (English) | `Sabrina Akter` |
| Mobile | `01711000066` |
| Role | `শিক্ষক / TEACHER` |
| Designation | `সহকারী শিক্ষক (ইংরেজি)` |
| Employee code | `EMP-100` |
| Subjects (comma separated) | `ইংরেজি, বাংলা` |

Click save. Expected: the card appears with subjects `ইংরেজি`, `বাংলা`.
Open **Profile** to verify phone, employee code, role and subjects.

### 3.6 Timetable (`/timetable`)

Click **Add Schedule / নতুন রুটিন**:

| Field | Value |
| :--- | :--- |
| Academic year | `২০২৬ শিক্ষাবর্ষ` |
| Class | `১০ম শ্রেণি` |
| Subject | `তথ্য ও যোগাযোগ প্রযুক্তি` |
| Teacher | `আহমেদ জিয়া` |
| Period | `পিরিয়ড ৫` |
| Weekday | `শুক্রবার / Friday` |

Save. Expected: a Friday period-5 row appears. Delete it with the row trash button.

### 3.7 Attendance (`/attendance`)

- [ ] Date: today
- [ ] Class: `১০ম শ্রেণি`
- [ ] Period: `পিরিয়ড ১`

Expected: 9 enrolled class-10 students are listed.

1. Click **সকলকে উপস্থিত চিহ্নিত করুন / Mark all present**.
2. Click **উপস্থিতি জমা দিন / Submit attendance**.
3. Confirm in the dialog.

Expected: success summary with created/updated counts.

4. Change one student to **অনুপস্থিত / Absent**.
5. Submit again with correction reason `UI correction test`.

Expected: record updates and the audit log records the correction.

### 3.8 Leaves (`/leaves`)

Seeded pending requests:

- Student: `সাকিব হাসান` — fever, +3 to +4 days.
- Teacher: `আহমেদ জিয়া` — family event, +7 to +8 days.

For **Head Teacher**:

- [ ] Approve the **teacher** leave with comment `অনুমোদিত (UI test)`.
- [ ] Leave the student leave pending — the Teacher role will approve it in section 4.

Expected: status changes to Approved; decision comment is visible in history.

### 3.9 Exams & Results (`/exams`)

Seeded exams:

| Exam | Status | Purpose |
| :--- | :--- | :--- |
| অর্ধবার্ষিক গণিত পরীক্ষা | PUBLISHED | Student result view |
| ৯ম শ্রেণি গণিত মূল্যায়ন | SUBMITTED | Head approval + publication |
| মাসিক বিজ্ঞান মূল্যায়ন (নম্বর এন্ট্রি) | DRAFT | Teacher marks entry |
| মাসিক ইংরেজি মূল্যায়ন | DRAFT | Second teacher marks entry |

Head Teacher test:

1. Find `৯ম শ্রেণি গণিত মূল্যায়ন` (SUBMITTED).
2. Click **Approve / অনুমোদন**, comment `UI test approval`.
3. Click **Publish / প্রকাশ করুন**.
4. Click **Results / ফলাফল** to inspect marks.

Expected: status becomes PUBLISHED and the result list shows marks/percentages.

Optional: click **New Exam**, then enter:

| Field | Value |
| :--- | :--- |
| Title | `UI টেস্ট বিজ্ঞান পরীক্ষা` |
| Exam type | `মাসিক মূল্যায়ন` |
| Academic year | `২০২৬ শিক্ষাবর্ষ` |
| Class | `৯ম শ্রেণি` |
| Subject | `বিজ্ঞান` |
| Date | `2026-11-25` |
| Maximum marks | `50` |

Save. Expected: new DRAFT exam appears.

### 3.10 Notes (`/notes`)

Click **নোট আপলোড / Upload Note**:

| Field | Value |
| :--- | :--- |
| Title | `UI টেস্ট নোট` |
| Class | `১০ম শ্রেণি` |
| Subject | `গণিত` |
| Content type | `লিখিত নোট / Written note` |
| Description | `UI walkthrough test note` |
| Content | `দ্বিঘাত সমীকরণের সূত্র: x = (-b ± √(b²-4ac)) / 2a` |

Save. Expected: note appears in the list. Delete it with the delete action.

### 3.11 Documents (`/documents`)

Create a tiny PDF if you do not have one:

```bash
python3 - <<'PY'
open('/tmp/ui-test.pdf', 'wb').write(
    b'%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n'
    b'2 0 obj<</Type/Pages/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF'
)
PY
```

Upload:

| Field | Value |
| :--- | :--- |
| Student | `সাকিব হাসান` |
| Document type | `জন্ম নিবন্ধন সনদ / Birth Certificate` |
| Description | `UI walkthrough document` |
| File | `/tmp/ui-test.pdf` |

Click **Save Document**. Expected: document row appears.

- [ ] Click **Download** → a signed link opens/downloads the file.
- [ ] As Head Teacher, click **Delete** → confirm → row is removed.

### 3.12 Reports (`/reports`)

- [ ] Select academic year `২০২৬ শিক্ষাবর্ষ` and class `১০ম শ্রেণি`.
- [ ] Verify attendance rate, average marks percentage, and marks-entry coverage cards render.
- [ ] Click **Export CSV**. Expected: a CSV file downloads.
- [ ] Review monthly attendance and grade distribution sections.

### 3.13 Settings (`/settings`)

- [ ] **Institution Profile:** change official phone to `01711000001`, save. Expected: success feedback.
- [ ] **SMS Gateway & Logs:** send:

| Field | Value |
| :--- | :--- |
| Recipient phone | `01811000001` |
| Purpose | `সাধারণ ঘোষণা / Announcement` |
| Message | `UI walkthrough test SMS` |

Click **Dispatch SMS**. Expected: a new SMS log row with status delivered/queued.

- [ ] **Audit & Security Logs:** refresh; recent actions from this walkthrough should appear (student create, attendance, notes, invitations, etc.).
- [ ] **Plan & AI Entitlements:** PREMIUM plan should show AI tools enabled.
- [ ] **AI Question Generator:** topic `ভগ্নাংশ`, class `৬`, count `3`, click **Generate Questions**. Expected: 3 mock questions appear.
- [ ] **Study Note Analyzer:** paste any Bangla paragraph and click analyze. Expected: summary, key concepts and suggested questions.

---

## 4. Teacher workflow

Login:

```text
Phone: 01711000002
PIN:   246810
```

### 4.1 Navigation and permissions

- [ ] Sidebar contains: Dashboard, Classes, Students, Teachers & Staff, Timetable, Attendance, Feedback, Exams, Leaves, Notes.
- [ ] Sidebar does **not** contain: Academic Structure, Documents, Reports, Settings.
- [ ] Open `/settings` directly → **Unauthorized** screen.
- [ ] Open `/documents` directly → **Unauthorized** screen.

### 4.2 Students and classes (read-only)

- [ ] `/students`: search `সাকিব`; no **Enroll Student**, **Bulk Promote** or **CSV Import** buttons.
- [ ] `/classes`: class cards visible; no **Add Class** / **Archive** buttons.
- [ ] `/teachers`: directory visible; no **Add Teacher** button.

### 4.3 Attendance

- [ ] `/attendance` → class `১০ম শ্রেণি`, period `পিরিয়ড ১`, today.
- [ ] Mark all present and submit. Expected: success summary.
- [ ] Change one student to absent and submit with correction reason `Teacher UI test`.

### 4.4 Exams and marks

1. `/exams`.
2. Find `মাসিক বিজ্ঞান মূল্যায়ন (নম্বর এন্ট্রি)` (DRAFT, created by this teacher).
3. Click **Marks / নম্বর এন্ট্রি**.
4. Enter marks out of 50, e.g. `45, 42, 40, 38, ...`.
5. Click **Save Marks**.
6. Click **Submit for approval / অনুমোদনের জন্য পাঠান**.

Expected: status becomes SUBMITTED. Then log in as Head Teacher and approve/publish it.

- [ ] Confirm the published exam appears in the student’s `/exams` page afterwards.

### 4.5 Notes

Upload a text note exactly like the Head Teacher steps, but use:

- Title: `শিক্ষক UI টেস্ট নোট`
- Subject: `বিজ্ঞান`
- Content: `কোষ বিভাজনের দুটি প্রধান প্রকার: মাইটোসিস ও মিয়োসিস।`

Expected: note appears and can be downloaded/deleted by the teacher.

### 4.6 Leaves

**Apply and withdraw**

- [ ] Click **Apply for leave / ছুটির আবেদন জমা দিন**.
- [ ] Start `2026-12-10`, end `2026-12-10`, reason `UI test teacher leave`.
- [ ] Submit; find it in Pending; click **Withdraw / প্রত্যাহার**.

**Approve a student leave**

- [ ] Find the pending student leave from `সাকিব হাসান`.
- [ ] Click **Approve / অনুমোদন দিন**, comment `শ্রেণি শিক্ষক কর্তৃক অনুমোদিত (UI test)`.
- [ ] Confirm status becomes APPROVED.

### 4.7 Feedback and observations

- [ ] `/feedback`: your approved student feedback summary is visible (the Head Teacher approved one in section 3).
- [ ] Open **Class Observations**: the Head Teacher’s seeded observation for `আহমেদ জিয়া` is visible.
- [ ] Enter a written response, e.g. `প্রতি ক্লাসে পাঁচটি প্রশ্ন-উত্তর সেশন রাখা হবে।`, and click **Respond / উত্তর দিন**.
- [ ] Confirm the response is displayed.

### 4.8 Timetable

- [ ] `/timetable`: weekly schedule is read-only; no Add/Delete controls.

---

## 5. Authorized Staff workflow

Login:

```text
Phone: 01711000003
PIN:   246810
```

### 5.1 Navigation and permissions

- [ ] Sidebar contains: Dashboard, Students, Teachers & Staff, Attendance, Documents.
- [ ] Sidebar does **not** contain: Academic Structure, Classes, Reports, Settings.
- [ ] Open `/settings` and `/reports` directly → **Unauthorized**.

### 5.2 Students

- [ ] `/students`: search, filter, open details.
- [ ] Enroll a student with roll `22` and guardian phone `01811000102` (optional).
- [ ] Confirm staff can see the enrollment buttons (clerical scope).

### 5.3 Attendance (read-only)

- [ ] `/attendance`: roster loads.
- [ ] Confirm **Mark all present** and **Submit attendance** are absent/disabled.
- [ ] Confirm no correction controls are available.

### 5.4 Documents

- [ ] Upload `/tmp/ui-test.pdf` for `সাকিব হাসান` as `জন্ম নিবন্ধন সনদ`.
- [ ] Download the uploaded document.
- [ ] Confirm the **Delete** action is **not** available to staff.
- [ ] Log in as Head Teacher and delete the uploaded document (Head-only deletion gate).

### 5.5 Teachers

- [ ] `/teachers`: directory visible.
- [ ] Add a teacher (optional) with phone `01711000067`, name `স্টাফ টেস্ট শিক্ষক`, subjects `বিজ্ঞান`.
- [ ] Confirm staff can view/manage teacher records as per D04.

---

## 6. Student workflow

Login:

```text
Phone: 01711000004
PIN:   246810
```

### 6.1 Navigation and permissions

- [ ] Sidebar contains: Dashboard, Timetable, Attendance, Feedback, Exams, Leaves, Notes.
- [ ] Sidebar does **not** contain: Students, Teachers, Classes, Academic, Documents, Reports, Settings.
- [ ] Open `/students` directly → **Unauthorized**.
- [ ] Open `/teachers` directly → **Unauthorized**.
- [ ] Open `/settings` directly → **Unauthorized**.

### 6.2 Dashboard

- [ ] Student dashboard renders with timetable, latest results, class notes, quick actions.
- [ ] Header shows the logged-in student’s name (`সাকিব হাসান`) and the demo institution.

> Dashboard KPI cards are seeded showcase values; use the module pages for live data.

### 6.3 Attendance

- [ ] `/attendance` shows **My Attendance Records** and summary: present, absent, approved leave, attendance rate.
- [ ] Seeded history should show multiple days of records.
- [ ] No class selector, no edit controls.

### 6.4 Timetable

- [ ] Weekly grid shows the seeded class-10 schedule (Sunday–Thursday, periods 1–4).
- [ ] No add/delete controls.

### 6.5 Exams and results

- [ ] `/exams` shows **My Published Results**.
- [ ] `অর্ধবার্ষিক গণিত পরীক্ষা` appears with marks and percentage.
- [ ] If the Head Teacher published `৯ম শ্রেণি গণিত মূল্যায়ন`, it appears only if the student is in that class (class 9 students only).
- [ ] No marks-entry, approval or publish controls.

### 6.6 Notes

- [ ] `/notes` lists the three seeded class-10 notes: Mathematics, English, Science.
- [ ] Open/download a note if a file is attached.
- [ ] No upload/delete controls for students.

### 6.7 Leaves

- [ ] Click **Apply for leave**.
- [ ] Start `2026-12-15`, end `2026-12-15`, reason `UI test student leave`.
- [ ] Submit and confirm it appears under Pending.
- [ ] Click **Withdraw** and confirm it disappears/moves to withdrawn.
- [ ] The seeded pending fever leave should be visible if not yet approved by the teacher.

### 6.8 Feedback

- [ ] `/feedback` → **Submit Teacher Feedback**.
- [ ] Teacher: `আহমেদ জিয়া`; Subject: `বিজ্ঞান` (this combination is not pre-seeded).
- [ ] Rate all five dimensions (1–5), e.g. clarity 5, helpfulness 4, pace 4, conduct 5, effectiveness 5.
- [ ] Comment: `UI test student feedback`.
- [ ] Submit. Expected: appears under **My Feedback** as Pending.
- [ ] Log in as Head Teacher, moderate it (Approve), then check the teacher’s feedback summary.

---

## 7. Cross-role security and session checks

- [ ] **Wrong PIN:** `01711000001` / `000000` → invalid credentials message; no dashboard.
- [ ] **Pending account login:** `01711000099` / `246810` before approval → pending screen, not dashboard.
- [ ] **Role route guard:** each role opening a page outside its sidebar gets the Unauthorized screen, not data.
- [ ] **Refresh persistence:** log in, press `F5` on `/dashboard` → session restores (HttpOnly cookie) and you stay logged in.
- [ ] **Logout:** top-right user menu → **Logout**. Expected: redirected to `/login`; protected pages redirect back to login.
- [ ] **Language toggle:** top-right `বাংলা / English` switches UI labels on auth and app pages.
- [ ] **Tenant isolation:** all screens show only `মিরপুর আদর্শ উচ্চ বিদ্যালয় (ডেমো)` data.

---

## 8. Page-to-role matrix

| Page | Head Teacher | Teacher | Authorized Staff | Student |
| :--- | :---: | :---: | :---: | :---: |
| `/dashboard` | ✅ | ✅ | ✅ | ✅ |
| `/academic` | ✅ | — | — | — |
| `/classes` | ✅ | 👁 read | — | — |
| `/students` | ✅ | 👁 read | ✅ manage | — |
| `/teachers` | ✅ | 👁 read | ✅ manage | — |
| `/timetable` | ✅ manage | 👁 read | — | 👁 read |
| `/attendance` | ✅ record | ✅ record | 👁 read | 👁 own |
| `/feedback` | ✅ moderate | ✅ respond | — | ✅ submit |
| `/exams` | ✅ approve/publish | ✅ marks | — | 👁 published |
| `/leaves` | ✅ decide | ✅ apply/decide | — | ✅ apply |
| `/notes` | ✅ upload | ✅ upload | — | 👁 read |
| `/documents` | ✅ upload/delete | — | ✅ upload | — |
| `/reports` | ✅ | — | — | — |
| `/settings` | ✅ | — | — | — |

---

## 9. Known limitations (so you are not surprised)

1. **Dashboards are showcase/fixture-driven.** KPI cards, charts and activity feeds show seeded sample numbers, not live aggregates. The Head Teacher “Pending Registration Approvals” card is live.
2. **Landing page `/` is a developer showcase**, including a demo role switcher. It does not log you in. Use `/login`.
3. **Class room number / class teacher** are display-only fields; the class name, year, capacity and active state persist.
4. **Promotion / bulk promotion / withdrawal mutate demo data.** Reset afterwards with `seed_demo_data --reset`.
5. **SMS is mocked.** Messages are recorded in the local SMS log but not sent to a real phone. OTP codes appear only in backend logs.
6. **AI tools are mock previews**, even though the plan is PREMIUM.
7. **Private document links expire** (15 minutes by default). If a download link expires, click Download again.
8. **Only the school tenant is seeded.** Coaching Center batches are implemented in the UI but not seeded; use a coaching institution if you want to test `/batches`.
9. **Assistant Head Teacher** is not a backend role; use HEAD_TEACHER.
10. **The reset command flushes the entire local database**, then recreates the demo. Do not use it on shared/staging data.

---

## 10. Quick reset between roles

```bash
docker compose exec backend python manage.py seed_demo_data --reset
```

Then use the account table in section 1 again. All PINs return to `246810`.

---

## 11. What “pass” looks like

A successful walkthrough means:

- Registration requests an OTP, verifies the phone, creates a pending membership, and the Head Teacher can approve it.
- All five demo accounts can log in with `246810`.
- Each role sees only its permitted navigation and pages.
- Head Teacher can manage academic structure, classes, students, teachers, timetable, attendance, leaves, exams, notes, documents, reports and settings.
- Teacher can record attendance, enter/submit marks, manage notes, apply for leave, approve a student leave and respond to observations.
- Authorized Staff can manage student/teacher records and documents but cannot delete documents or open leadership-only pages.
- Student can see only their own attendance, timetable, published results, notes and feedback, and can apply for/withdraw leave.
- Refresh keeps the session; logout ends it.
