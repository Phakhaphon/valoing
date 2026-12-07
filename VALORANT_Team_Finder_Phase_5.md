# VALORANT Team Finder — Phase 5
## Match History, Feedback, Player Reputation & Trust & Safety

เอกสารนี้กำหนด Phase 5 ต่อจาก Phase 1–4 โดยเน้นระบบหลังจบ Match ประวัติการจับคู่ Feedback, Report, Block, Reputation และ Moderation

> เป้าหมาย: เพิ่มความน่าเชื่อถือและความปลอดภัยของชุมชน โดยไม่ให้ Feedback หรือ Report กลายเป็นเครื่องมือกลั่นแกล้งผู้เล่น

---

# 1. เป้าหมายและขอบเขต

## In Scope
- Match History และ Match Completion
- Post-Match Feedback
- Player Report
- Block / Unblock
- Player Reputation
- Moderation Queue และ Admin Review
- Warning / Sanction / Appeal
- Abuse Prevention
- In-app Notification
- Admin Analytics และ Audit Log
- Privacy และ Data Retention

---

# 2. User Roles & Permissions

| Role | สิทธิ์ |
|---|---|
| Player | ดูประวัติตนเอง, ส่ง Feedback, Report, Block |
| Moderator | ตรวจสอบ Report และดำเนินการตาม Policy |
| Admin | จัดการ Policy, Moderator, Sanction และ Configuration |
| System | สร้าง Match History, Aggregate และ Notification |

หลักการ:
- ผู้เล่นดู Report ของผู้อื่นไม่ได้
- ผู้ถูกรายงานไม่เห็นตัวตนผู้รายงาน
- Moderator ทำงานตามสิทธิ์ที่ได้รับ
- Admin Action ทุกครั้งต้องมีเหตุผลและ Audit Log
- ตรวจ Authorization ฝั่ง Server ทุก Endpoint

---

# 3. Match Lifecycle & Match History

## 3.1 Match Status

ต่อยอดจาก Phase 3:

| Status | ความหมาย |
|---|---|
| `FOUND` | สร้างทีมสำเร็จ |
| `ACTIVE` | เริ่มใช้งาน Match |
| `COMPLETED` | จบ Match |
| `CANCELLED` | ยกเลิก |
| `EXPIRED` | หมดอายุ |
| `DISPUTED` | มีข้อโต้แย้งเกี่ยวกับ Match |

การเปลี่ยนสถานะต้องผ่าน Server-side Service และตรวจ Transition ที่อนุญาต

## 3.2 Completion Policy

- สมาชิกแต่ละคนกด `I have finished` เพื่อยืนยันจบ Match
- บันทึก Confirmation แยกรายคน
- เมื่อถึงเกณฑ์ที่กำหนด ให้เปลี่ยน Match เป็น `COMPLETED`
- หากสมาชิกบางคนไม่ตอบ อาจ Finalize หลัง Timeout ตาม Policy
- ระบุให้ชัดว่าเป็นการยืนยันจากสมาชิกหรือ System Finalization
- ผู้เล่นแจ้ง Dispute ได้ภายในช่วงเวลาที่กำหนด

ห้ามถือว่าการกดจบจากสมาชิกคนเดียวเป็นหลักฐานว่า Match จบจริงโดยอัตโนมัติ

## 3.3 Match History UI

แสดง:
- Match Code
- วันที่และเวลาที่จับคู่
- สมาชิกทั้ง 5 คน
- Team Leader
- Match Status
- Rank / Role Snapshot ที่เปิดเผยได้
- Matching Score และ Role Relaxation Stage หากเปิดเผย
- Compatibility Result
- สถานะการส่ง Feedback

ไม่แสดง Riot Invite Code / Invite URL ในประวัติหลังหมดอายุหรือถูกใช้เสร็จแล้ว

---

# 4. Post-Match Feedback

## 4.1 Categories

| Category | รายละเอียด |
|---|---|
| `TEAMWORK` | การทำงานเป็นทีม |
| `COMMUNICATION` | การสื่อสาร |
| `SPORTSMANSHIP` | น้ำใจนักกีฬา |
| `RELIABILITY` | ความรับผิดชอบ |
| `POSITIVE_EXPERIENCE` | ประสบการณ์ที่ดี |

Feedback เป็นข้อมูลประสบการณ์ร่วมทีม ไม่ใช่การวัดฝีมือโดยตรง

## 4.2 Rules

- ส่งได้เฉพาะสมาชิกใน Match เดียวกัน
- Match ต้องอยู่ในสถานะที่อนุญาต เช่น `COMPLETED`
- ผู้ใช้ส่ง Feedback ให้สมาชิกคนเดิมใน Match เดียวกันได้หนึ่งครั้ง
- กำหนด Deadline หลังจบ Match
- อนุญาตแก้ไขได้เฉพาะภายในช่วงเวลาที่กำหนด
- ไม่แสดง Feedback รายบุคคลแบบ Real-time
- ป้องกัน Reciprocal Rating Abuse และการนัดกันปั่นคะแนน
- ไม่บังคับให้ส่ง Feedback เพื่อเข้าคิวครั้งต่อไป

## 4.3 Comment

หากเปิดช่อง Comment:
- จำกัดความยาว
- ตรวจ Stored XSS และเนื้อหาที่ไม่เหมาะสม
- เตือนผู้ใช้ไม่ให้ใส่ข้อมูลส่วนตัว
- ไม่แสดง Public เป็นค่าเริ่มต้น
- Moderator เข้าถึงได้เมื่อจำเป็น
- กำหนด Retention Policy

---

# 5. Player Reputation

## 5.1 หลักการ

Reputation เป็นตัวชี้วัดความน่าเชื่อถือภายในแพลตฟอร์ม ไม่ใช่ Skill Score, Rank หรือ Riot MMR

เริ่มจากแสดงหลาย Metric แทนการใช้คะแนนเดียว:

| Metric | รายละเอียด |
|---|---|
| Completed Matches | จำนวน Match ที่จบ |
| Participation Rate | อัตราการเข้าร่วม Match ที่ยืนยันแล้ว |
| Positive Feedback Rate | สัดส่วน Feedback เชิงบวก |
| Confirmed Conduct Actions | การดำเนินการที่ผ่านการตรวจสอบ |
| Reputation Confidence | ความน่าเชื่อถือจากปริมาณข้อมูล |

## 5.2 Rules

- Report ที่ยังไม่ตรวจสอบห้ามลด Reputation
- Feedback จากผู้เล่นคนเดียวไม่ควรทำให้คะแนนลดลงรุนแรง
- Match จำนวนต่ำต้องแสดง Confidence ต่ำ
- ไม่ใช้ข้อมูลอ่อนไหวหรือข้อมูลที่ไม่เกี่ยวข้อง
- เก็บ Model Version ของสูตรคำนวณ
- ผู้เล่นต้องมีช่องทาง Appeal เมื่อได้รับ Sanction

## 5.3 Visibility

- เจ้าของ Profile ดูรายละเอียดของตนเองได้
- ผู้เล่นอื่นเห็นเฉพาะ Summary ที่ระบบอนุญาต
- ไม่แสดงชื่อผู้ให้ Feedback
- ไม่เปิดเผยรายละเอียด Report
- แสดง Sanction เฉพาะข้อมูลที่จำเป็นตาม Policy

---

# 6. Player Report

## 6.1 Report Categories

| Code | Category | ตัวอย่าง |
|---|---|---|
| `HARASSMENT` | คุกคามหรือกลั่นแกล้ง | ใช้ถ้อยคำคุกคาม |
| `HATEFUL_CONDUCT` | แสดงความเกลียดชัง | เหยียดหยามหรือโจมตีกลุ่มบุคคล |
| `CHEATING_SUSPICION` | สงสัยว่าทุจริต | พฤติกรรมที่ผู้รายงานเห็นว่าน่าสงสัย |
| `SABOTAGE` | จงใจทำลายประสบการณ์ทีม | รบกวนการเล่น |
| `AFK_OR_ABANDONMENT` | ไม่เข้าร่วมหรือออกจากเกม | ไม่กลับมาเล่น |
| `INAPPROPRIATE_NAME` | ชื่อไม่เหมาะสม | Riot ID หรือชื่อในระบบ |
| `OTHER` | อื่น ๆ | รายละเอียดเพิ่มเติม |

`CHEATING_SUSPICION` เป็นเพียงข้อสงสัยจากผู้ใช้ ไม่ใช่ข้อสรุปว่าบุคคลนั้นโกง

## 6.2 Rules

- Report ได้เฉพาะสมาชิกใน Match เดียวกัน หรือกรณีที่ Policy อนุญาต
- ต้องเลือก Category
- Description เป็น Optional และจำกัดความยาว
- Rate Limit และป้องกัน Report ซ้ำเพื่อก่อกวน
- ไม่เปิดเผยตัวตน Reporter
- Report เข้าสู่ Moderation Queue
- Report ที่ยังไม่ตรวจสอบไม่มีผลต่อ Reputation หรือ Matching Priority

## 6.3 Evidence

หากรองรับไฟล์หลักฐาน:
- จำกัดชนิดและขนาดไฟล์
- เก็บใน Private Storage
- ใช้ Signed URL อายุสั้น
- จำกัดสิทธิ์เข้าถึงเฉพาะผู้เกี่ยวข้อง
- กำหนดวันหมดอายุ
- ห้ามอัปโหลดรหัสผ่าน, Access Token หรือข้อมูลลับ

---

# 7. Moderation Workflow

## 7.1 Report Status

| Status | ความหมาย |
|---|---|
| `SUBMITTED` | ส่งแล้ว |
| `UNDER_REVIEW` | กำลังตรวจสอบ |
| `NEEDS_INFORMATION` | ต้องการข้อมูลเพิ่ม |
| `ACTION_TAKEN` | ดำเนินการแล้ว |
| `NO_ACTION` | ไม่พบเหตุให้ดำเนินการ |
| `CLOSED` | ปิดเรื่อง |

## 7.2 Workflow

1. Player ส่ง Report
2. ระบบ Validate และ Rate Limit
3. สร้าง Report เป็น `SUBMITTED`
4. จัดลำดับความสำคัญตาม Category และความเสี่ยง
5. Moderator ตรวจสอบข้อมูล Match และหลักฐานที่ได้รับอนุญาต
6. Moderator เลือก Action หรือ No Action พร้อมเหตุผล
7. ระบบบันทึก Audit Log
8. แจ้งสถานะตามระดับที่ Policy อนุญาต
9. ผู้ได้รับ Sanction สามารถ Appeal ได้

## 7.3 Moderation Actions

- `NO_ACTION`
- `WARNING`
- `TEMPORARY_RESTRICTION`
- `QUEUE_RESTRICTION`
- `TEMPORARY_SUSPENSION`
- `PERMANENT_SUSPENSION`

ทุก Action ต้องมี Policy, Reason Code, ผู้ดำเนินการ, วันเริ่ม/สิ้นสุด และ Appeal Process

Sanction มีผลเฉพาะแพลตฟอร์มนี้ ไม่ได้แบนบัญชี Riot หรือเกม VALORANT

## 7.4 Appeal

- ผู้ใช้ยื่น Appeal ต่อ Case ได้ตาม Policy
- ควรให้ผู้ตรวจ Appeal เป็นคนละคนกับผู้ตัดสินครั้งแรกเมื่อทำได้
- ผลลัพธ์: `UPHELD`, `REVERSED`, `MODIFIED`
- แจ้งผลและเหตุผลแก่ผู้ยื่น

---

# 8. Player Block System

## 8.1 Rules

- Block / Unblock ผู้เล่นได้
- ห้าม Block ตัวเอง
- ป้องกัน Duplicate Block
- Block List เป็นข้อมูลส่วนตัว
- ผู้ถูก Block ไม่ได้รับ Notification ว่าใคร Block
- Block ไม่ใช่หลักฐานการกระทำผิดและไม่สร้าง Sanction

## 8.2 Matching Integration

- Candidate Team ที่มีคู่ผู้เล่น Block กันตาม Policy ต้องถูกตัดออก
- ตรวจทั้ง A Block B และ B Block A
- ไม่เปิดเผยว่าใคร Block ใคร
- ไม่ผ่อนปรน Block เพียงเพราะ Queue นาน
- หากหา Team ไม่ได้ ให้แสดงข้อความทั่วไปโดยไม่เปิดเผย Block Relationship
- Block ที่เกิดหลัง Match Found ไม่มีผลย้อนกลับไปแก้สมาชิก Match

---

# 9. Queue Integrity & Penalty Policy

ป้องกัน:
- Spam Join / Cancel
- Request ซ้ำ
- จงใจรบกวน Queue
- ใช้หลายบัญชีหลบ Restriction ตามข้อมูลที่แพลตฟอร์มมีสิทธิ์ใช้

หลักการ:
- แยก Technical Failure จาก User Intent
- Network หรือ Server Error ไม่ควรถูกลงโทษอัตโนมัติ
- Cancel ก่อน Match Found ไม่ควรถูกลงโทษหนัก
- ใช้ Warning ก่อนในกรณีเหมาะสม
- Sanction ต้องมีเหตุผล ระยะเวลา และ Appeal
- ไม่ลงโทษจากจำนวน Report หรือ Feedback เชิงลบเพียงอย่างเดียว

| Event | แนวทาง |
|---|---|
| Cancel ก่อน Match Found | โดยทั่วไปไม่ลงโทษ |
| Network Retry | ใช้ Idempotency ป้องกัน Queue ซ้ำ |
| Match Found แล้วไม่เข้าร่วม | ใช้ Policy ที่ประกาศและตรวจ System Failure |
| Abuse ซ้ำ | ส่ง Review |
| Confirmed Harassment | ดำเนินการตาม Moderation Policy |

---

# 10. Database Schema — Supabase PostgreSQL

> เป็น Schema เป้าหมาย ต้องตรวจชื่อ Table และ Foreign Key จริงจาก Phase 1–4 ก่อนสร้าง Migration

## 10.1 `match_completions`

| Column | Type | Description |
|---|---|---|
| id | UUID | PK |
| match_id | UUID | FK `matches.id` |
| user_id | UUID | FK User |
| status | TEXT | `CONFIRMED`, `DISPUTED` |
| confirmed_at | TIMESTAMPTZ | เวลายืนยัน |
| created_at | TIMESTAMPTZ | เวลาสร้าง |

Constraint: `UNIQUE(match_id, user_id)`

## 10.2 `player_feedback`

| Column | Type | Description |
|---|---|---|
| id | UUID | PK |
| match_id | UUID | FK Match |
| reviewer_user_id | UUID | ผู้ให้ Feedback |
| target_user_id | UUID | ผู้ได้รับ Feedback |
| category | TEXT | Feedback Category |
| rating | SMALLINT | Optional |
| comment | TEXT | Optional private comment |
| created_at | TIMESTAMPTZ | เวลาส่ง |
| updated_at | TIMESTAMPTZ | เวลาแก้ไข |

Constraints:
- `reviewer_user_id <> target_user_id`
- `UNIQUE(match_id, reviewer_user_id, target_user_id)`
- ตรวจว่าทั้งสองคนเป็นสมาชิก Match
- ตรวจ Match Status และ Feedback Deadline

## 10.3 `player_blocks`

| Column | Type | Description |
|---|---|---|
| id | UUID | PK |
| blocker_user_id | UUID | ผู้ Block |
| blocked_user_id | UUID | ผู้ถูก Block |
| reason_category | TEXT | Optional |
| created_at | TIMESTAMPTZ | เวลาสร้าง |

Constraints:
- `blocker_user_id <> blocked_user_id`
- `UNIQUE(blocker_user_id, blocked_user_id)`

## 10.4 `player_reports`

| Column | Type | Description |
|---|---|---|
| id | UUID | PK |
| match_id | UUID | Nullable FK Match |
| reporter_user_id | UUID | ผู้รายงาน |
| reported_user_id | UUID | ผู้ถูกรายงาน |
| category | TEXT | Report Category |
| description | TEXT | Optional |
| status | TEXT | Report Status |
| priority | TEXT | `LOW`, `NORMAL`, `HIGH`, `URGENT` |
| assigned_moderator_id | UUID | Nullable |
| submitted_at | TIMESTAMPTZ | เวลาส่ง |
| updated_at | TIMESTAMPTZ | เวลาแก้ไข |
| closed_at | TIMESTAMPTZ | Nullable |

ตรวจความสัมพันธ์ Reporter/Reported User กับ Match และห้ามรายงานตัวเอง

## 10.5 `report_evidence`

| Column | Type | Description |
|---|---|---|
| id | UUID | PK |
| report_id | UUID | FK Report |
| storage_path | TEXT | Private Storage Path |
| file_type | TEXT | ประเภทไฟล์ |
| file_size | BIGINT | ขนาด |
| uploaded_by | UUID | ผู้ส่ง |
| created_at | TIMESTAMPTZ | เวลาส่ง |
| expires_at | TIMESTAMPTZ | วันหมดอายุ |

## 10.6 `moderation_cases`

| Column | Type | Description |
|---|---|---|
| id | UUID | PK |
| report_id | UUID | Nullable FK Report |
| target_user_id | UUID | ผู้ถูกตรวจสอบ |
| status | TEXT | Case Status |
| assigned_moderator_id | UUID | ผู้รับผิดชอบ |
| decision_code | TEXT | ผลการพิจารณา |
| decision_reason | TEXT | เหตุผล |
| decided_at | TIMESTAMPTZ | Nullable |
| created_at | TIMESTAMPTZ | เวลาสร้าง |
| updated_at | TIMESTAMPTZ | เวลาแก้ไข |

## 10.7 `user_sanctions`

| Column | Type | Description |
|---|---|---|
| id | UUID | PK |
| user_id | UUID | ผู้ได้รับ Sanction |
| case_id | UUID | FK Moderation Case |
| sanction_type | TEXT | ประเภท |
| reason_code | TEXT | เหตุผล |
| starts_at | TIMESTAMPTZ | เวลาเริ่ม |
| expires_at | TIMESTAMPTZ | Nullable |
| revoked_at | TIMESTAMPTZ | Nullable |
| created_by | UUID | Moderator/Admin |
| created_at | TIMESTAMPTZ | เวลาสร้าง |

## 10.8 `moderation_appeals`

| Column | Type | Description |
|---|---|---|
| id | UUID | PK |
| sanction_id | UUID | FK Sanction |
| user_id | UUID | ผู้ยื่น |
| reason | TEXT | เหตุผล |
| status | TEXT | Appeal Status |
| reviewer_id | UUID | ผู้ตรวจ |
| decision_reason | TEXT | เหตุผลตัดสิน |
| created_at | TIMESTAMPTZ | เวลายื่น |
| decided_at | TIMESTAMPTZ | Nullable |

## 10.9 `moderation_audit_logs`

| Column | Type | Description |
|---|---|---|
| id | UUID | PK |
| actor_user_id | UUID | ผู้ดำเนินการ |
| action | TEXT | Action |
| target_type | TEXT | ประเภทข้อมูล |
| target_id | UUID | ID เป้าหมาย |
| reason | TEXT | เหตุผล |
| metadata | JSONB | ข้อมูลประกอบที่ไม่เป็นความลับ |
| created_at | TIMESTAMPTZ | เวลา |

ควรเป็น Append-only และจำกัดสิทธิ์แก้ไข/ลบ

## 10.10 `player_reputation_snapshots`

| Column | Type | Description |
|---|---|---|
| id | UUID | PK |
| user_id | UUID | FK User |
| reputation_score | NUMERIC | Optional aggregate |
| completed_matches | INTEGER | จำนวน Match |
| participation_rate | NUMERIC | อัตราเข้าร่วม |
| positive_feedback_rate | NUMERIC | Feedback เชิงบวก |
| confidence_score | NUMERIC | Confidence |
| model_version | TEXT | สูตรที่ใช้ |
| calculated_at | TIMESTAMPTZ | เวลาคำนวณ |

## 10.11 `user_notifications`

| Column | Type | Description |
|---|---|---|
| id | UUID | PK |
| user_id | UUID | ผู้รับ |
| type | TEXT | Notification Type |
| title | TEXT | หัวข้อ |
| body | TEXT | ข้อความ |
| reference_type | TEXT | ประเภทอ้างอิง |
| reference_id | UUID | ID อ้างอิง |
| read_at | TIMESTAMPTZ | Nullable |
| created_at | TIMESTAMPTZ | เวลาสร้าง |

ห้ามใส่ Reporter Identity หรือข้อมูล Report ที่เป็นความลับใน Notification ของผู้ถูกรายงาน

---

# 11. RLS & Security

- ผู้ใช้ดู Match History ของตนเองได้
- ผู้ใช้ดู Feedback ที่ตนส่งได้
- Feedback Summary ต้องผ่าน View/API ที่ควบคุมข้อมูล
- ผู้ใช้ดูและจัดการ Block List ของตนเองได้
- Report และ Evidence ห้ามอ่านแบบ Public
- Moderator อ่านเฉพาะ Case ตามสิทธิ์
- ผู้ถูกรายงานไม่สามารถอ่าน Reporter Identity
- ผู้ใช้ดู Sanction และ Appeal ของตนเองได้
- ใช้ Service Role เฉพาะ Server
- ป้องกัน IDOR, Stored XSS และ Rate Limit Bypass
- Evidence ใช้ Private Storage และ Signed URL อายุสั้น
- ห้ามเก็บ Access Token หรือ Secret ใน Logs

---

# 12. API Design — Next.js Route Handlers

ทุก Endpoint ต้องตรวจ Authentication, Authorization และ Validation

## Match History
- `GET /api/matches/history`
- `GET /api/matches/[id]/history`
- `POST /api/matches/[id]/complete`
- `POST /api/matches/[id]/dispute`

## Feedback
- `POST /api/matches/[id]/feedback`
- `GET /api/profile/feedback`

## Report
- `POST /api/reports`
- `GET /api/reports/me`
- `POST /api/reports/[id]/evidence`

## Block
- `POST /api/blocks`
- `DELETE /api/blocks/[userId]`
- `GET /api/blocks`

## Moderator / Admin
- `GET /api/admin/moderation/reports`
- `GET /api/admin/moderation/cases/[id]`
- `POST /api/admin/moderation/cases/[id]/assign`
- `POST /api/admin/moderation/cases/[id]/decision`
- `POST /api/admin/moderation/sanctions`
- `GET /api/admin/moderation/audit-logs`

## Appeals
- `POST /api/appeals`
- `GET /api/appeals/me`
- `POST /api/admin/appeals/[id]/decision`

---

# 13. Matching Engine Integration

ก่อนคำนวณ Matching Score ให้ตรวจ:

1. Queue Integrity
2. Active Sanctions ที่มีผลต่อ Queue
3. Block Relationships ระหว่างสมาชิก Candidate Team
4. Active Match Conflict
5. Competitive Compatibility จาก Phase 4
6. Rank / Skill / Role Score
7. Fairness Policy
8. Atomic Match Creation จาก Phase 3

ข้อกำหนด:
- Report ที่ยังไม่ตรวจสอบไม่ใช่ Hard Constraint
- Block เป็น User Preference/Restriction ไม่ใช่ Sanction
- Sanction ต้อง Active และยังไม่หมดอายุ
- Block List ที่เปลี่ยนก่อน Match Creation ต้องถูกนำมาพิจารณา
- เมื่อ Match ถูกสร้างแล้ว ห้ามแก้สมาชิกย้อนหลังเพราะมี Block ใหม่

---

# 14. Notification

| Event | Recipient |
|---|---|
| Match Completed | สมาชิก Match |
| Feedback Reminder | สมาชิกที่ยังไม่ส่ง |
| Report Status Updated | Reporter |
| Moderation Action | ผู้ได้รับ Action ตาม Policy |
| Appeal Status Updated | ผู้ยื่น Appeal |
| Sanction Expiring | ผู้ได้รับ Sanction |
| Block Updated | ผู้ดำเนินการเท่านั้น |

เริ่มจาก In-app Notification และเพิ่ม Email/Push ภายหลังได้ Notification ต้องไม่เปิดเผย Reporter Identity หรือข้อมูลลับ

---

# 15. Admin Dashboard & Analytics

## Match Analytics
- Total Matches
- Completed / Cancelled / Expired
- Completion Rate
- Queue-to-Match Conversion
- Feedback Submission Rate
- Average Queue Time
- Matching Score Distribution

## Trust & Safety Analytics
- Reports by Category
- Open Reports
- Average Review Time
- Action / No Action Ratio
- Appeal Rate
- Appeal Reversal Rate
- Confirmed Violations

ข้อควรระวัง: จำนวน Report ไม่เท่ากับจำนวนผู้กระทำผิด ต้องแยก `Submitted Reports` กับ `Confirmed Violations`

## Admin Controls
- จัดการ Report Queue
- Assign Moderator
- ดู Match Context
- ตัดสิน Case
- ออก/ยกเลิก Sanction
- ตรวจ Appeal
- จัดการ Policy Version
- ดู Audit Log

---

# 16. Abuse Prevention

1. Rate Limit สำหรับ Report, Feedback และ Block
2. Idempotency สำหรับ Request ที่ส่งซ้ำได้
3. ตรวจการนัดกันปั่น Feedback
4. ตรวจ Report จำนวนมากจากบัญชีหรือกลุ่มที่สัมพันธ์กัน
5. ตรวจการสร้างบัญชีจำนวนมากเพื่อหลบ Sanction ตามข้อมูลที่มีสิทธิ์ใช้
6. จำกัดการแก้ Feedback หลังส่ง
7. ตรวจ Comment ด้วย Moderation Rules
8. เก็บ Audit Trail
9. Human Review ก่อน Sanction ระดับรุนแรง
10. มี Appeal Process

Detection เป็นเพียง Signal สำหรับ Review ไม่ใช่หลักฐานตัดสินความผิดโดยอัตโนมัติ

---

# 17. Privacy & Data Retention

กำหนด Retention Policy แยกตามชนิดข้อมูล:

| Data | Policy |
|---|---|
| Match History | เก็บตามความจำเป็นและนโยบายที่ประกาศ |
| Feedback | เก็บตามช่วงเวลาที่กำหนด |
| Reports | เก็บตามความจำเป็นด้าน Moderation |
| Evidence | จำกัดอายุและลบเมื่อหมดความจำเป็น |
| Audit Logs | เก็บตามข้อกำหนดความปลอดภัย |
| Notifications | ลบหรือ Archive ตามอายุ |
| Reputation Snapshots | เก็บเท่าที่จำเป็นต่อการตรวจสอบ |

ต้องประกาศ Privacy Policy, เก็บข้อมูลเท่าที่จำเป็น, จำกัดสิทธิ์เข้าถึง และมีกระบวนการลบหรือทำให้ข้อมูลไม่สามารถระบุตัวบุคคลได้ตามข้อกำหนดและกฎหมายที่เกี่ยวข้อง

---

# 18. Testing Strategy

## Unit Tests
- Match Completion Threshold
- Feedback Eligibility / Duplicate Prevention
- Report Validation / Rate Limit
- Block / Unblock
- Block Matching Filter
- Reputation Calculation / Confidence
- Sanction Expiration
- Appeal Decision
- Notification Permission

## Integration Tests
- ผู้ไม่ใช่สมาชิก Match ส่ง Feedback ไม่ได้
- ส่ง Feedback ซ้ำไม่ได้
- Report ผู้เล่นนอก Match ไม่ได้ตาม Policy
- อ่าน Report ของคนอื่นไม่ได้
- Reporter Identity ไม่รั่วไหล
- Block ทำให้ Candidate Team ถูกตัดออก
- Unreviewed Report ไม่ลด Reputation
- Sanction หมดอายุแล้วไม่บล็อก Queue
- Moderator ที่ไม่มีสิทธิ์ตัดสิน Case ไม่ได้
- Admin Action สร้าง Audit Log
- Evidence URL หมดอายุและไม่เป็น Public

## Security Tests
- IDOR
- Stored XSS
- CSRF ตาม Authentication Model
- Rate Limit Bypass
- Privilege Escalation
- Unauthorized Evidence Access
- Reporter Identity Leakage
- Audit Log Tampering
- Duplicate Requests
- SQL Injection ผ่าน Input/Query Layer

---

# 19. Acceptance Criteria

- [ ] ผู้ใช้ดู Match History ของตนเองได้
- [ ] Match Completion เก็บ Confirmation แยกรายคน
- [ ] ส่ง Feedback ให้สมาชิกใน Match ได้
- [ ] ป้องกัน Feedback ซ้ำ
- [ ] Feedback ไม่ถูกใช้เป็น Skill Score โดยอัตโนมัติ
- [ ] ส่ง Report พร้อม Category ได้
- [ ] Report มี Moderation Workflow
- [ ] ผู้ไม่เกี่ยวข้องอ่าน Report ไม่ได้
- [ ] Reporter Identity ไม่รั่วไหล
- [ ] Moderator ดำเนินการพร้อมบันทึกเหตุผลได้
- [ ] Sanction มีวันเริ่ม/หมดอายุและ Audit Log
- [ ] ผู้ใช้ยื่น Appeal ได้
- [ ] Block / Unblock ทำงานได้
- [ ] Matching Engine ตัด Candidate ที่มี Block Conflict ตาม Policy
- [ ] Report ที่ยังไม่ตรวจสอบไม่ถูกใช้ลงโทษ
- [ ] Reputation มี Confidence และ Model Version
- [ ] Notification ไม่เปิดเผยข้อมูลลับ
- [ ] มี Admin Dashboard
- [ ] มี Privacy และ Data Retention Policy
- [ ] Unit, Integration และ Security Tests ผ่าน

---

# 20. Implementation Plan

## Step 1 — Match History
- สร้าง Match History API
- สร้าง Match Completion Records
- สร้างหน้า Match History และ Match Detail
- เพิ่ม Dispute Flow

## Step 2 — Feedback
- สร้าง Schema และ API
- สร้าง Feedback UI
- กำหนด Deadline
- เพิ่ม Abuse Prevention

## Step 3 — Block
- สร้าง Block / Unblock API
- สร้าง Block List UI
- เชื่อม Block Filter กับ Matching Engine
- ทดสอบ Block ทางเดียวและสองทาง

## Step 4 — Report & Moderation
- สร้าง Report API
- สร้าง Private Evidence Storage
- สร้าง Moderation Queue และ Review UI
- สร้าง Sanction, Appeal และ Audit Log

## Step 5 — Reputation
- กำหนด Reputation Signals
- สร้าง Calculation Version
- คำนวณ Confidence
- สร้าง Reputation Snapshot
- แสดง Summary ใน Profile

## Step 6 — Notification & Analytics
- สร้าง In-app Notification
- สร้าง Admin Analytics
- เพิ่ม Background Jobs และ Monitoring

## Step 7 — Security & Release
- ตรวจ RLS และ Authorization
- ทดสอบ Abuse Cases
- ทดสอบ Data Retention
- เปิดใช้แบบจำกัดกลุ่มและ Monitor

---

# 21. Handoff ไป Phase 6

แนวทางต่อยอด:
- Friend System
- Follow Player
- Favorite Teammates
- Requeue with Previous Team
- Party Recommendation
- Scheduled Team Sessions
- Team Coordination / Chat
- Advanced Player Statistics
- Personalized Matching Preferences
- Tournament / Community Events
- Subscription หรือ Monetization หากจำเป็น

ก่อนเพิ่ม Social Features ควรตรวจ Privacy, Block, Report และ Moderation ให้พร้อม เพื่อไม่ให้ช่องทางใหม่เพิ่มความเสี่ยงต่อการคุกคาม

---

# 22. ข้อสรุปการออกแบบ

Phase 5 ทำให้ระบบดูแลประสบการณ์หลัง Match และความปลอดภัยของชุมชน โดยยึดหลัก:

1. **Match History:** ตรวจสอบประวัติการจับคู่ได้
2. **Fair Feedback:** Feedback ไม่เป็นเครื่องมือกลั่นแกล้งหรือปั่นคะแนน
3. **Report with Review:** Report เป็นข้อกล่าวอ้างที่ต้องผ่านการตรวจสอบ
4. **Player Control:** Block เป็นสิทธิ์ของผู้ใช้และไม่เปิดเผยตัวผู้ Block
5. **Accountability:** Sanction มีเหตุผล Audit Log และ Appeal
6. **Privacy:** Report, Evidence และ Feedback มีการควบคุมสิทธิ์และ Retention
7. **Responsible Reputation:** Reputation แยกจาก Skill Score และไม่ลงโทษจากข้อมูลที่ยังไม่ผ่านการตรวจสอบ

เมื่อ Phase 5 ผ่าน Acceptance Criteria ระบบจะมีวงจรหลังการจับคู่ครบ ตั้งแต่ประวัติ Match, Feedback, Report, Block ไปจนถึงการดูแลความปลอดภัยของผู้เล่น
