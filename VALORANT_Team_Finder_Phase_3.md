# VALORANT Team Finder — Phase 3
## Matching Queue, Team Assembly & Match Found

เอกสารนี้กำหนดขอบเขตและแนวทางพัฒนา Phase 3 ของ VALORANT Team Finder โดยต่อยอดจาก Phase 1 (บัญชีผู้ใช้และ Player Profile) และ Phase 2 (Party Management)

> **เป้าหมาย Phase 3:** ให้ผู้เล่น Solo และ Party สามารถเข้าคิวเดียวกัน ระบบรวม Queue Units ให้เป็นทีมที่มีผู้เล่นครบ 5 คน โดยไม่แยกสมาชิก Party เดิม จากนั้นสร้าง Match และแสดงข้อมูลสมาชิกพร้อม Riot Invite Information ของผู้เล่นที่เป็น Team Leader

---

# 1. ขอบเขตของ Phase 3

## 1.1 สิ่งที่ต้องพัฒนา

- Matching Lobby
- Solo Queue
- Party Queue
- การรวม Solo และ Party เพื่อให้ครบ 5 คน
- การป้องกันไม่ให้สมาชิก Party เดิมถูกแยกออกจากกัน
- การเลือก Team Leader สำหรับ Match
- การสร้าง Match แบบ Atomic
- Queue Status และ Match Status
- Match Found Screen
- การแสดง Riot ID ของสมาชิกทั้ง 5 คน
- การแสดงและคัดลอก Riot Party Code / Invite Link ของ Team Leader
- Supabase Realtime สำหรับอัปเดตสถานะ
- Security, RLS และการป้องกัน Race Condition

## 1.2 สิ่งที่ยังไม่ทำใน Phase 3

รายการต่อไปนี้เป็นขอบเขตของ Phase 4 หรือ Phase ถัดไป:

- Matching ตาม Rank / RR
- Skill Score และการคำนวณความใกล้เคียงของฝีมือ
- Matching ตาม K/D/A, KAD, Win Rate, HS%, ACS
- Main Role / Secondary Role Matching
- Dynamic Role Relaxation
- Agent / Map Preference Matching
- Competitive Compatibility Checker ตามกฎ Rank ของ VALORANT
- ระบบ Rating หรือ Feedback หลังเล่น
- การดึง Party Invite Code จาก Riot API โดยอัตโนมัติ

Phase 3 จะใช้ Basic Matching เพื่อพิสูจน์การทำงานของ Queue และการประกอบทีมก่อน

---

# 2. แนวคิดหลักของ Matching

## 2.1 Queue Unit

ระบบจะไม่จับคู่ผู้เล่นทีละคนเสมอไป แต่จะใช้หน่วยที่เรียกว่า **Queue Unit**

Queue Unit มี 2 ประเภท:

| ประเภท | จำนวนสมาชิก | ความหมาย |
|---|---:|---|
| SOLO | 1 | ผู้เล่นที่เข้าคิวคนเดียว |
| PARTY | 2–5 | Party ที่ Leader ส่งเข้าคิวแทนสมาชิกทั้งกลุ่ม |

ระบบจะรวม Queue Unit หลายรายการให้มีสมาชิกครบ 5 คน โดยต้องไม่แยกสมาชิกภายใน Party เดียวกัน

## 2.2 ตัวอย่างการรวมทีม

| Queue Units | จำนวนผู้เล่น | ผลลัพธ์ |
|---|---:|---|
| Party 2 + Party 2 + Solo 1 | 5 | จับคู่ได้ |
| Party 2 + Party 3 | 5 | จับคู่ได้ |
| Party 4 + Solo 1 | 5 | จับคู่ได้ |
| Solo 1 + Solo 1 + Solo 1 + Solo 1 + Solo 1 | 5 | จับคู่ได้ |
| Party 3 + Party 2 | 5 | จับคู่ได้ |
| Party 3 + Party 3 | 6 | จับคู่ไม่ได้ |
| Party 4 + Party 2 | 6 | จับคู่ไม่ได้ |
| Party 2 + Party 2 | 4 | ยังไม่ครบทีม |
| Party 5 + Solo 1 | 6 | จับคู่ไม่ได้ |

**กฎสำคัญ:** จำนวนสมาชิกใน Match ต้องเท่ากับ 5 เท่านั้น ห้ามเกิน 5 และห้ามดึงสมาชิกบางส่วนออกจาก Party เพื่อทำให้จำนวนครบ

## 2.3 การรวม Party จากหลายกลุ่ม

สมาชิกของ Party เดิมต้องอยู่ใน Match เดียวกันเสมอ ตัวอย่างเช่น Party A มี 2 คน และ Party B มี 2 คน ระบบสามารถรวมกับ Solo 1 คนได้ แต่ห้ามเลือกสมาชิกเพียงคนเดียวจาก Party A

---

# 3. User Flow

## 3.1 Solo Matching Flow

1. ผู้ใช้ Login เข้าระบบ
2. ผู้ใช้ต้องเชื่อม Riot Account ตามเงื่อนไขของระบบ
3. ผู้ใช้เปิดหน้า Matching Lobby
4. เลือก Solo Matching
5. กรอก Riot Party Code หรือ Invite Link ของตนเอง
6. ระบบตรวจสอบข้อมูลที่กรอกและบันทึกแบบเข้ารหัส
7. ผู้ใช้กด Join Queue
8. ระบบสร้าง Queue Unit ประเภท `SOLO`
9. ผู้ใช้เห็นสถานะ Waiting
10. Matching Worker ค้นหา Queue Units ที่สามารถรวมเป็นทีมครบ 5 คน
11. เมื่อจับคู่ได้ ระบบสร้าง Match ทันทีโดยไม่ต้องมี Ready / Accept
12. ผู้ใช้ถูกนำไปหน้า Match Found

หมายเหตุ: Riot Party Code / Invite Link ต้องเป็นข้อมูลที่ผู้ใช้กรอกเองใน MVP ระบบไม่ควรสมมติว่าสามารถสร้างหรืออ่านข้อมูลนี้จาก Riot API ได้

## 3.2 Party Matching Flow

1. Party ต้องมีสมาชิกอย่างน้อย 2 คน
2. เฉพาะ Party Leader เท่านั้นที่กด Join Queue ได้
3. Leader ตรวจสอบสมาชิกและข้อมูล Riot Invite ของ Party
4. Leader กด Join Queue
5. ระบบสร้าง Queue Unit ประเภท `PARTY` โดยเก็บสมาชิก Party ทั้งกลุ่มเป็นชุดเดียวกัน
6. สมาชิกทุกคนใน Party เปลี่ยนสถานะเป็น Queued
7. Matching Worker นำ Party Unit ไปประกอบทีมร่วมกับ Solo หรือ Party อื่น
8. เมื่อครบ 5 คน ระบบสร้าง Match ทันที
9. สมาชิกทุกคนใน Match เห็นข้อมูลทีมเดียวกัน

ห้ามให้สมาชิกคนอื่นใน Party กดเข้าคิวแยกจาก Party ขณะที่ Party นั้นอยู่ใน Queue

## 3.3 การยกเลิก Queue

- Solo: เจ้าของ Queue สามารถยกเลิกได้
- Party: เฉพาะ Party Leader หรือผู้มีสิทธิ์ตามกฎระบบเท่านั้นที่ยกเลิก Queue ได้
- เมื่อยกเลิก Party Queue ต้องยกเลิกทั้ง Queue Unit ไม่ใช่เฉพาะสมาชิกบางคน
- Queue ที่ถูก Match ไปแล้วไม่สามารถยกเลิกด้วย Endpoint ยกเลิกคิวได้
- การออกจาก Party ขณะอยู่ใน Queue ต้องถูกป้องกัน หรือให้ระบบยกเลิก Party Queue ก่อน แล้วจึงอนุญาตให้ออกจาก Party

---

# 4. Riot Invite Information Design

ส่วนนี้ต้องออกแบบให้รองรับทั้ง Solo และ Party โดยไม่ผูก Invite กับข้อมูล Party เพียงอย่างเดียว

## 4.1 หลักการ

- Solo Player ต้องมี Invite Information ของตนเอง
- Party ใช้ Invite Information ที่ Party Leader เป็นผู้กรอก
- Invite Information ต้องมีเจ้าของข้อมูลชัดเจน (`owner_user_id`)
- Match ต้องเลือก Team Leader จากผู้เล่นที่มี Invite Information ที่ใช้งานได้จริง
- ห้ามเลือกผู้เล่นคนหนึ่งเป็น Team Leader แต่กลับนำ Invite ของอีกคนมาแสดงโดยไม่ระบุเจ้าของ
- Invite Code / Link เป็นข้อมูลลับ ต้องเข้ารหัสก่อนบันทึก
- ห้ามส่ง Invite Secret ผ่าน Realtime Broadcast หรือเขียนลง Application Logs

## 4.2 ตารางที่แนะนำ: `queue_invite_secrets`

ใช้เก็บ Invite Information ที่ผู้เล่นส่งให้ระบบสำหรับการเข้าคิว โดยรองรับทั้ง Solo และ Party

| Column | Type | รายละเอียด |
|---|---|---|
| id | UUID | Primary Key |
| queue_id | UUID | อ้างอิง `matching_queue.id` |
| owner_user_id | UUID | เจ้าของ Invite Information |
| source_type | TEXT | `SOLO` หรือ `PARTY` |
| encrypted_value | TEXT | ค่า Invite ที่เข้ารหัสแล้ว |
| value_type | TEXT | `PARTY_CODE` หรือ `INVITE_URL` |
| status | TEXT | `ACTIVE`, `CONSUMED`, `EXPIRED`, `REVOKED` |
| expires_at | TIMESTAMPTZ | วันหมดอายุ |
| created_at | TIMESTAMPTZ | วันที่สร้าง |
| updated_at | TIMESTAMPTZ | วันที่แก้ไข |

ข้อกำหนด:
- `owner_user_id` ต้องเป็นผู้ใช้ที่อยู่ใน Queue Unit นั้น
- Queue Unit หนึ่งรายการอาจมี Invite Secret ได้มากกว่าหนึ่งรายการ หากออกแบบให้รองรับการเลือก Leader จากสมาชิกหลายคน
- สำหรับ Party ใน MVP สามารถใช้ Invite ของ Party Leader เป็นค่าเริ่มต้นได้
- สำหรับ Solo ให้ใช้ Invite ของ Solo Player คนนั้น
- ควรเก็บค่าเข้ารหัสด้วย Server-side encryption key จาก Environment Variables
- ไม่ควรส่ง `encrypted_value` ไปยัง Client โดยตรง

## 4.3 ความสัมพันธ์กับ `party_invite_secrets` ใน Phase 2

- `party_invite_secrets` ยังคงเป็นข้อมูล Invite ที่ผูกกับ Party ในบริบท Party Management
- เมื่อ Party Leader ส่ง Party เข้า Queue ระบบควรสร้าง Queue-scoped secret ใน `queue_invite_secrets` จากข้อมูลที่ผ่านการตรวจสอบแล้ว หรือใช้กระบวนการ server-side ที่ปลอดภัย
- ห้ามคัดลอก Secret แบบ plaintext ไปยัง Client
- เมื่อ Queue ถูกยกเลิกหรือหมดอายุ ให้เปลี่ยนสถานะ Secret เป็น `REVOKED` หรือ `EXPIRED`
- เมื่อสร้าง Match แล้ว ให้คัดลอก Secret ที่เลือกไปยัง `match_invite_secrets` แบบเข้ารหัส

## 4.4 Team Leader Selection

แนวทาง MVP:

1. รวบรวมสมาชิกทั้ง 5 คนของ Match
2. รวบรวม Invite Information ที่มีสถานะ `ACTIVE` และยังไม่หมดอายุ
3. เลือกเจ้าของ Invite หนึ่งคนเป็น Team Leader
4. หากมี Invite ของ Party Leader ให้สามารถกำหนด Priority สูงกว่า Solo ได้ตามนโยบายที่ระบบเลือกใช้
5. หากมี Candidate หลายคนใน Priority เดียวกัน ให้สุ่มเลือกหรือใช้กติกาที่กำหนดไว้ชัดเจน
6. บันทึก `team_leader_user_id` และ `invite_owner_user_id` ใน Match

**ข้อกำหนดสำคัญ:** ใน MVP ควรกำหนดให้ `team_leader_user_id` ต้องเท่ากับ `invite_owner_user_id` เพื่อไม่ให้เกิดกรณีแสดง Invite ของคนหนึ่งแต่ระบุอีกคนเป็น Leader

หากภายหลังต้องการให้ Team Leader เป็นคนละคนกับเจ้าของ Invite ต้องมีขั้นตอนส่งมอบสิทธิ์และการยืนยันที่ชัดเจนก่อน

---

# 5. Queue และ Match Status

## 5.1 Queue Status

| Status | ความหมาย |
|---|---|
| `WAITING` | กำลังรอจับคู่ |
| `MATCHED` | ถูกนำไปสร้าง Match แล้ว |
| `CANCELLED` | ผู้ใช้หรือ Party ยกเลิกคิว |
| `EXPIRED` | Queue หมดอายุ |
| `FAILED` | เกิดข้อผิดพลาดที่ไม่สามารถดำเนินการต่อได้ |

## 5.2 Match Status

| Status | ความหมาย |
|---|---|
| `FOUND` | ระบบประกอบทีมครบแล้ว |
| `ACTIVE` | ทีมเริ่มใช้งาน Match แล้ว |
| `COMPLETED` | Match สิ้นสุดตามการยืนยันของผู้ใช้ |
| `CANCELLED` | Match ถูกยกเลิกตามเงื่อนไขระบบ |
| `EXPIRED` | Match หมดอายุ |

Phase 3 สามารถสร้าง Match เป็น `FOUND` ก่อน และให้สมาชิกหรือผู้ใช้เปลี่ยนเป็น `COMPLETED` เมื่อเล่นเสร็จในภายหลัง

## 5.3 Queue Expiration

- กำหนด Queue Timeout ผ่าน Environment หรือ System Settings
- เมื่อหมดเวลา Queue ที่ยัง `WAITING` เปลี่ยนเป็น `EXPIRED`
- Queue Expiration ต้องไม่ทำให้ Queue ที่ถูก Match แล้วกลับมา Waiting
- การเปลี่ยนสถานะต้องทำผ่าน Server-side transaction เท่านั้น

---

# 6. Matching Algorithm — Phase 3 Basic Version

## 6.1 หลักการ

Phase 3 ยังไม่พิจารณา Rank, Skill หรือ Role โดยจะใช้เงื่อนไขหลักดังนี้:

1. เลือก Queue Unit ที่มีสถานะ `WAITING`
2. เรียงตาม `created_at` จากเก่าไปใหม่
3. ตรวจว่า Queue Unit ยังมีสมาชิกครบตามจำนวนที่บันทึกไว้
4. ตรวจว่าไม่มี User ID ซ้ำกันระหว่าง Queue Units
5. รวม Queue Units โดยไม่แยก Party
6. จำนวนสมาชิกที่รวมกันต้องเท่ากับ 5 พอดี
7. ต้องมี Invite Information ที่ Active อย่างน้อยหนึ่งรายการ
8. เลือก Team Leader จากเจ้าของ Invite ที่ใช้ได้
9. สร้าง Match และเปลี่ยน Queue Status เป็น `MATCHED` ภายใน Transaction เดียว

## 6.2 Pseudocode

```text
function runMatching():
    waitingUnits = getWaitingQueueUnitsOrderedByCreatedAt()

    for each possible combination of waitingUnits:
        members = combineAllMembersWithoutSplittingUnits()

        if members.count != 5:
            continue

        if hasDuplicateUserIds(members):
            continue

        inviteCandidates = getActiveInviteOwners(members)

        if inviteCandidates.count == 0:
            continue

        teamLeader = selectTeamLeader(inviteCandidates)

        transaction:
            lock selected queue units
            re-check every queue unit is WAITING
            re-check membership and unit sizes
            re-check no member is in another active match
            re-check selected invite is ACTIVE and not expired
            create match
            create 5 match_members
            create encrypted match invite secret
            update selected queue units to MATCHED
            mark selected queue invite secrets as CONSUMED
            write matching events

        return MATCH_FOUND

    return NO_MATCH
```

Pseudocode นี้เป็นแนวทางอธิบาย ไม่ใช่โค้ดที่นำไปใช้ Production ได้ทันที การเลือก Combination และการ Lock ต้องทำในฝั่ง Server/Database อย่างปลอดภัย

## 6.3 การเลือก Combination

เนื่องจาก Queue Unit มีขนาด 1–5 คน ให้พิจารณา Combination ที่รวมแล้วเท่ากับ 5 เท่านั้น

แนวทางเริ่มต้น:
- พิจารณา Queue ที่รอนานที่สุดก่อน
- พยายามรวม Queue Unit เก่าก่อนเพื่อลดเวลารอ
- ห้ามเลือก Queue Unit ที่มีจำนวนสมาชิกรวมเกิน 5
- ห้ามดึงสมาชิกบางคนออกจาก Party
- ห้ามนำ Queue Unit เดียวไปสร้างมากกว่าหนึ่ง Match

Phase 4 สามารถเพิ่มการคำนวณ Rank/Skill/Role Score เข้ามาแทนการเลือกแบบ FIFO อย่างเดียวได้

---

# 7. Database Schema — Supabase PostgreSQL

> Schema ด้านล่างเป็นโครงสร้างเป้าหมาย ควรสร้างผ่าน Supabase SQL Editor หรือ Migration และปรับชื่อ Foreign Key ให้ตรงกับตารางจริงจาก Phase 1 และ Phase 2 ก่อนรัน

## 7.1 `matching_queue`

เก็บ Queue Unit หนึ่งรายการต่อการเข้าคิวหนึ่งครั้ง

| Column | Type | Constraint / Description |
|---|---|---|
| id | UUID | PK, `gen_random_uuid()` |
| queue_type | TEXT | `SOLO` หรือ `PARTY` |
| party_id | UUID | Nullable, FK ไป `parties.id` |
| created_by | UUID | FK ไป `users.id` หรือ `auth.users.id` ตามโครงสร้างจริง |
| status | TEXT | Queue Status |
| member_count | SMALLINT | จำนวนสมาชิกของ Queue Unit |
| created_at | TIMESTAMPTZ | Default `now()` |
| matched_at | TIMESTAMPTZ | Nullable |
| expires_at | TIMESTAMPTZ | Nullable |
| cancelled_at | TIMESTAMPTZ | Nullable |
| updated_at | TIMESTAMPTZ | Default `now()` |

กฎ:
- `SOLO` ต้องมี `party_id IS NULL` และ `member_count = 1`
- `PARTY` ต้องมี `party_id IS NOT NULL` และ `member_count BETWEEN 2 AND 5`
- `created_by` ต้องเป็นเจ้าของการส่ง Queue; กรณี Party ต้องเป็น Party Leader
- Queue ที่ `MATCHED` แล้วต้องไม่กลับไป `WAITING`

## 7.2 `matching_queue_members`

เก็บสมาชิกของแต่ละ Queue Unit เพื่อให้ระบบรักษาความเป็นกลุ่มของ Party

| Column | Type | Constraint / Description |
|---|---|---|
| id | UUID | PK |
| queue_id | UUID | FK ไป `matching_queue.id` |
| user_id | UUID | FK ไป User |
| party_id | UUID | Nullable |
| created_at | TIMESTAMPTZ | Default `now()` |

Constraints:
- `UNIQUE(queue_id, user_id)`
- Queue Unit แบบ Solo มีสมาชิกหนึ่งคน
- Queue Unit แบบ Party ต้องมีสมาชิกครบตาม `member_count`
- ห้าม User คนเดียวมี Queue Unit ที่ยัง Active มากกว่าหนึ่งรายการ
- `party_id` ของสมาชิกต้องสอดคล้องกับ Queue Unit ที่ส่งเข้า Queue

การตรวจสมาชิกครบและป้องกัน Active Queue ซ้ำควรทำใน Database Function/Transaction ไม่ควรพึ่ง Client validation อย่างเดียว

## 7.3 `matches`

| Column | Type | Constraint / Description |
|---|---|---|
| id | UUID | PK |
| match_code | TEXT | Unique, รหัสอ้างอิง Match |
| status | TEXT | `FOUND`, `ACTIVE`, `COMPLETED`, `CANCELLED`, `EXPIRED` |
| team_leader_user_id | UUID | FK ไป User |
| invite_owner_user_id | UUID | FK ไป User |
| member_count | SMALLINT | ต้องเท่ากับ 5 |
| created_at | TIMESTAMPTZ | Default `now()` |
| found_at | TIMESTAMPTZ | Default `now()` |
| expires_at | TIMESTAMPTZ | Nullable |
| completed_at | TIMESTAMPTZ | Nullable |
| updated_at | TIMESTAMPTZ | Default `now()` |

กฎ:
- `member_count = 5`
- `team_leader_user_id` ต้องเป็นสมาชิกใน Match
- ใน MVP `team_leader_user_id = invite_owner_user_id`
- Match Code ต้องไม่ซ้ำและไม่ใช้เป็น Secret สำหรับเข้าถึง Invite

## 7.4 `match_members`

| Column | Type | Constraint / Description |
|---|---|---|
| id | UUID | PK |
| match_id | UUID | FK ไป `matches.id` |
| user_id | UUID | FK ไป User |
| source_queue_id | UUID | FK ไป `matching_queue.id` |
| source_party_id | UUID | Nullable |
| joined_at | TIMESTAMPTZ | Default `now()` |

Constraints:
- `UNIQUE(match_id, user_id)`
- Match หนึ่งรายการต้องมีสมาชิก 5 คนพอดี
- User หนึ่งคนต้องไม่อยู่ใน Active Match มากกว่าหนึ่งรายการในเวลาเดียวกัน

## 7.5 `match_invite_secrets`

| Column | Type | Constraint / Description |
|---|---|---|
| id | UUID | PK |
| match_id | UUID | FK ไป `matches.id`, Unique |
| owner_user_id | UUID | FK ไป User |
| encrypted_value | TEXT | Encrypted Invite |
| value_type | TEXT | `PARTY_CODE` หรือ `INVITE_URL` |
| status | TEXT | `ACTIVE`, `CONSUMED`, `EXPIRED`, `REVOKED` |
| expires_at | TIMESTAMPTZ | Nullable |
| created_at | TIMESTAMPTZ | Default `now()` |
| updated_at | TIMESTAMPTZ | Default `now()` |

ข้อกำหนด:
- Secret ต้องถูกถอดรหัสเฉพาะ Server เมื่อผู้ใช้ที่มีสิทธิ์เรียกดู
- Client ต้องไม่อ่านตารางนี้โดยตรง
- `owner_user_id` ต้องตรงกับ `matches.invite_owner_user_id`
- ห้ามบันทึกค่า Invite แบบ Plaintext ใน Logs

## 7.6 `matching_events`

ใช้บันทึกประวัติการเปลี่ยนสถานะโดยไม่เก็บ Secret

| Column | Type | Description |
|---|---|---|
| id | UUID | PK |
| queue_id | UUID | Nullable |
| match_id | UUID | Nullable |
| event_type | TEXT | ประเภท Event |
| actor_user_id | UUID | Nullable |
| metadata | JSONB | ข้อมูลประกอบที่ไม่เป็นความลับ |
| created_at | TIMESTAMPTZ | Default `now()` |

Event ที่แนะนำ:
- `QUEUE_JOINED`
- `QUEUE_CANCELLED`
- `QUEUE_EXPIRED`
- `QUEUE_MATCHED`
- `MATCH_CREATED`
- `MATCH_FOUND`
- `MATCH_ACTIVATED`
- `MATCH_COMPLETED`
- `MATCH_CANCELLED`
- `MATCH_EXPIRED`
- `MATCH_LEADER_SELECTED`

ห้ามใส่ Riot Party Code, Invite URL, Access Token หรือ Secret ลงใน `metadata`

---

# 8. Database Integrity และ Concurrency

การ Matching เป็นงานที่มีโอกาสเกิด Race Condition เช่น Worker สองตัวอ่าน Queue ชุดเดียวกันพร้อมกันแล้วพยายามสร้าง Match ซ้ำ

## 8.1 ข้อกำหนด

- Matching Worker ต้องทำงานฝั่ง Server ไม่พึ่ง Browser ของผู้ใช้
- ใช้ PostgreSQL Transaction สำหรับการสร้าง Match
- Lock Queue Rows ที่กำลังจะถูกใช้ เช่น `SELECT ... FOR UPDATE SKIP LOCKED`
- ตรวจ Queue Status ซ้ำภายใน Transaction
- ตรวจสมาชิก Queue ซ้ำภายใน Transaction
- ตรวจว่า User ไม่ได้อยู่ใน Active Match อื่น
- สร้าง `matches`, `match_members`, `match_invite_secrets` และเปลี่ยน Queue เป็น `MATCHED` ใน Transaction เดียวกัน
- หากขั้นตอนใดล้มเหลว ต้อง Rollback ทั้ง Transaction
- ใช้ Unique Constraints และ Partial Unique Indexes ป้องกันข้อมูลซ้ำในระดับ Database

## 8.2 แนวทาง Worker

MVP สามารถใช้ Server-side Worker ที่ทำงานเป็นรอบสั้น ๆ หรือถูก Trigger จากการ Join Queue ได้ แต่ต้องมีวิธีป้องกัน Worker ทำงานซ้อนกัน

ตัวเลือก:
- Scheduled Worker / Cron
- Background Worker แยกจาก Next.js Web Process
- Database Function ที่เรียกผ่าน Server-side Service

ไม่ควรให้ Browser ของผู้ใช้เป็นผู้ตัดสินใจสร้าง Match เพราะผู้ใช้อาจปิดหน้าเว็บหรือส่ง Request ซ้ำได้

## 8.3 Idempotency

Endpoint ที่สร้าง Queue ต้องรองรับการส่ง Request ซ้ำ:
- Client ส่ง `Idempotency-Key`
- Server ตรวจว่าคำขอนี้เคยถูกประมวลผลหรือยัง
- หากเคยสร้าง Queue แล้ว ให้คืน Queue เดิมแทนการสร้างรายการใหม่

การยกเลิก Queue และการสร้าง Match ต้องตรวจสถานะปัจจุบันก่อนเปลี่ยนทุกครั้ง

---

# 9. API Design — Next.js Route Handlers

ทุก Endpoint ต้องตรวจ Authentication และ Authorization ฝั่ง Server

## 9.1 Queue APIs

### `POST /api/queue/join`

ใช้เข้าคิวทั้ง Solo และ Party

ตัวอย่าง Request — Solo:

```json
{
  "queueType": "SOLO",
  "invite": {
    "valueType": "INVITE_URL",
    "value": "USER_PROVIDED_RIOT_INVITE"
  }
}
```

ตัวอย่าง Request — Party:

```json
{
  "queueType": "PARTY",
  "partyId": "PARTY_UUID"
}
```

สำหรับ Party ระบบต้องอ่านสมาชิกและ Invite Information จาก Database ฝั่ง Server ไม่เชื่อรายชื่อสมาชิกที่ Client ส่งมา

การทำงาน:
1. ตรวจ Session
2. ตรวจ Riot Account Link ตาม Requirement ของระบบ
3. ตรวจว่า User ไม่มี Active Queue หรือ Active Match ที่ขัดกัน
4. หาก Solo ตรวจและบันทึก Invite แบบเข้ารหัส
5. หาก Party ตรวจว่า Requester เป็น Party Leader
6. ตรวจ Party Status และสมาชิก
7. สร้าง Queue Unit และ Queue Members
8. บันทึก Event
9. เรียกหรือแจ้ง Matching Worker
10. คืน Queue ID และ Status

Response:

```json
{
  "success": true,
  "queueId": "QUEUE_UUID",
  "status": "WAITING",
  "queueType": "SOLO",
  "memberCount": 1
}
```

### `GET /api/queue/me`

ดึง Queue ปัจจุบันของผู้ใช้ พร้อมสมาชิก Queue Unit และเวลาที่รอ

### `POST /api/queue/cancel`

ยกเลิก Queue ปัจจุบัน:
- Solo: เจ้าของ Queue
- Party: Party Leader หรือผู้มีสิทธิ์ตาม Policy
- ปฏิเสธหาก Queue ถูก Match ไปแล้ว

## 9.2 Match APIs

### `GET /api/matches/[id]`

ดึงข้อมูล Match ที่ผู้ใช้เป็นสมาชิกเท่านั้น

### `GET /api/matches/[id]/team`

ดึงข้อมูลสมาชิกทั้ง 5 คน:
- Riot ID
- ชื่อที่แสดงในระบบ
- Team Leader
- สถานะ Match

### `GET /api/matches/[id]/invite`

ดึง Invite Information โดย:
1. ตรวจ Session
2. ตรวจว่าผู้ใช้เป็นสมาชิก Match
3. ตรวจ Match Status และ Secret Expiration
4. ถอดรหัส Secret ฝั่ง Server
5. ส่งค่าให้ Client ผ่าน HTTPS เท่านั้น
6. ห้าม Cache Response
7. ห้ามเขียน Secret ลง Logs

แนะนำ Response Header:
- `Cache-Control: no-store`
- `Pragma: no-cache`

### `POST /api/matches/[id]/complete`

ให้ผู้ใช้แจ้งว่าเล่นเสร็จแล้ว โดยกำหนด Policy ว่าต้องให้สมาชิกกี่คนยืนยันก่อนเปลี่ยน Match เป็น `COMPLETED`

### `POST /api/matches/[id]/leave`

ให้ผู้ใช้แจ้งออกจาก Match ตาม Policy ของระบบ การออกจาก Match ไม่ควรทำให้สมาชิกที่เหลือถูกลบหรือทำให้ Match ถูกสร้างใหม่โดยอัตโนมัติ

---

# 10. Supabase Realtime

ใช้ Supabase Realtime เพื่อแจ้งสถานะ Queue และ Match ให้ผู้ใช้เห็นแบบทันที

## 10.1 Events

| Event | ผู้รับ |
|---|---|
| `QUEUE_JOINED` | สมาชิกใน Queue |
| `QUEUE_STATUS_UPDATED` | สมาชิกใน Queue |
| `QUEUE_CANCELLED` | สมาชิกใน Queue |
| `MATCH_FOUND` | สมาชิกทั้ง 5 คน |
| `MATCH_UPDATED` | สมาชิก Match |
| `MATCH_COMPLETED` | สมาชิก Match |
| `MATCH_CANCELLED` | สมาชิก Match |
| `MATCH_EXPIRED` | สมาชิก Match |

## 10.2 Realtime Security

- ผู้ใช้ Subscribe ได้เฉพาะ Channel ที่ตนมีสิทธิ์
- ใช้ RLS หรือ Authorization Policy สำหรับ Realtime
- Broadcast เฉพาะข้อมูลที่ไม่เป็นความลับ
- ห้าม Broadcast Riot Invite Code / Invite URL
- เมื่อได้รับ `MATCH_FOUND` ให้ Client เรียก `GET /api/matches/[id]` เพื่อโหลดข้อมูลที่มีสิทธิ์เข้าถึง
- หาก Realtime หลุด ให้ Client Poll สถานะผ่าน API เป็น Fallback

---

# 11. UI/UX Screens

## 11.1 Matching Lobby

องค์ประกอบ:
- แสดง Riot Account ที่เชื่อมอยู่
- แสดง Riot ID
- แสดง Rank Snapshot หากมี
- ปุ่ม Solo Matching
- แสดง Party ปัจจุบัน
- ปุ่ม Party Matching เฉพาะ Leader
- แสดงจำนวนสมาชิก Party
- แสดงสถานะว่า Party พร้อมเข้าคิวหรือไม่
- แสดงคำอธิบายว่า Invite Information จะถูกใช้เพื่อให้ทีมเชิญสมาชิกเข้าเกม

## 11.2 Invite Information Form

สำหรับ Solo:
- ช่องกรอก Riot Party Code หรือ Invite Link
- เลือกประเภทข้อมูล
- Validation รูปแบบเบื้องต้น
- แสดงคำเตือนว่า Invite เป็นข้อมูลที่สมาชิก Match จะเห็นได้
- ไม่แสดง Secret ใน URL หรือ Browser Logs

สำหรับ Party:
- แสดงว่าใช้ Invite Information ของ Party Leader
- Leader สามารถตรวจสอบหรืออัปเดตข้อมูลก่อนเข้าคิว
- สมาชิกทั่วไปไม่สามารถแก้ไข Invite ของ Party ได้

## 11.3 Queue Waiting Screen

แสดง:
- Queue Status
- Queue Type: Solo / Party
- สมาชิกที่อยู่ใน Queue Unit
- เวลา Waiting
- ปุ่ม Cancel Queue
- ข้อความว่าระบบกำลังค้นหาผู้เล่นเพื่อเติมทีมให้ครบ 5 คน

ห้ามแสดงข้อมูล Queue ของผู้เล่นอื่นที่ไม่เกี่ยวข้อง

## 11.4 Match Found Screen

เมื่อจับคู่สำเร็จให้แสดง:

- Match Code
- สถานะ Match: Found
- Riot ID สมาชิกทั้ง 5 คน
- ระบุ Team Leader ให้ชัดเจน
- Riot Party Code / Invite Link ของ Team Leader
- ปุ่ม Copy Riot ID รายคน
- ปุ่ม Copy Party Code / Invite Link
- ปุ่ม Copy All Team Information
- คำแนะนำให้ Team Leader เชิญสมาชิกที่เหลือเข้าเกม

ตัวอย่าง Layout:

```text
MATCH FOUND

Your Team

1. PlayerOne#TH1       [TEAM LEADER]
2. PlayerTwo#TH2
3. PlayerThree#TH3
4. PlayerFour#TH4
5. PlayerFive#TH5

Team Leader Invite
[Hidden / Reveal Invite]
[Copy Invite]

[Copy All Team Information]
```

ข้อกำหนด:
- แสดง Invite ให้เฉพาะสมาชิก Match
- ซ่อน Invite เป็นค่าเริ่มต้น และให้ผู้ใช้กด Reveal
- ปุ่ม Copy ต้องแจ้งผลสำเร็จ
- ห้ามส่ง Invite ไปยัง Analytics หรือ Error Tracking
- รองรับ Responsive ทั้ง Desktop และ Mobile

---

# 12. Security Requirements

1. ทุก Queue และ Match API ต้องตรวจ Authentication
2. ตรวจ Authorization ทุกครั้ง ไม่เชื่อ `user_id` ที่ Client ส่งมา
3. Party Queue ต้องตรวจ Party Leader จาก Database
4. Match Details ต้องเปิดให้เฉพาะสมาชิก Match
5. Invite Secret ต้องเข้ารหัสก่อนบันทึก
6. ถอดรหัส Invite เฉพาะ Server
7. ห้าม Secret ปรากฏใน Logs, Analytics หรือ Realtime Broadcast
8. ใช้ RLS สำหรับตารางที่ Client เข้าถึงผ่าน Supabase
9. ตาราง Secret ควรปิดการอ่านจาก Client โดยตรง
10. จำกัด Rate Limit สำหรับ Join/Cancel Queue และ Invite Retrieval
11. ใช้ HTTPS
12. ตั้ง Expiration ให้ Queue และ Match
13. ป้องกัน IDOR โดยตรวจสิทธิ์จาก Session และ Database ทุกครั้ง
14. ใช้ Environment Variables สำหรับ Supabase Service Role และ Encryption Key
15. ห้ามส่ง Supabase Service Role Key ไปยัง Browser

---

# 13. Implementation Plan

แนะนำให้พัฒนาเรียงลำดับดังนี้:

## Step 1 — Database

- สร้าง `matching_queue`
- สร้าง `matching_queue_members`
- สร้าง `queue_invite_secrets`
- สร้าง `matches`
- สร้าง `match_members`
- สร้าง `match_invite_secrets`
- สร้าง `matching_events`
- สร้าง Foreign Keys, Check Constraints, Unique Constraints และ Indexes
- กำหนด RLS Policies

## Step 2 — Queue Service

- สร้าง Queue Service ฝั่ง Server
- Implement Solo Join
- Implement Party Join
- Implement Queue Status
- Implement Cancel Queue
- Implement Idempotency
- ตรวจ Active Queue ซ้ำ

## Step 3 — Matching Engine

- สร้าง Matching Worker
- ดึง Queue Units ที่ Waiting
- สร้าง Combination ที่รวมได้ 5 คน
- ตรวจสมาชิกซ้ำ
- เลือก Team Leader จาก Invite Candidate
- สร้าง Match แบบ Transaction
- ป้องกัน Race Condition

## Step 4 — Match Service

- ดึง Match Detail
- ดึง Team Members
- ดึง Invite แบบตรวจสิทธิ์
- Complete Match
- Leave Match
- Expire Match

## Step 5 — Realtime

- Queue Status Updates
- Match Found Notification
- Match Status Updates
- Authorization ของ Channel
- Polling Fallback

## Step 6 — UI

- Matching Lobby
- Invite Information Form
- Queue Waiting Screen
- Match Found Screen
- Loading / Empty / Error States
- Responsive Layout

## Step 7 — Testing

- ทดสอบ Solo
- ทดสอบ Party
- ทดสอบหลาย Party รวมกัน
- ทดสอบ Queue Cancel
- ทดสอบ Timeout
- ทดสอบ Worker ทำงานพร้อมกัน
- ทดสอบสิทธิ์เข้าถึง Match และ Invite

---

# 14. Acceptance Criteria

ถือว่า Phase 3 ผ่านเมื่อ:

- [ ] ผู้ใช้ Solo สามารถกรอก Invite Information และเข้าคิวได้
- [ ] Party Leader สามารถส่ง Party เข้าคิวได้
- [ ] สมาชิกทั่วไปไม่สามารถส่ง Party เข้า Queue แทน Leader ได้
- [ ] Party ถูกเก็บเป็น Queue Unit เดียว
- [ ] ระบบรวม Solo และ Party ให้ครบ 5 คนได้
- [ ] ระบบไม่แยกสมาชิก Party
- [ ] ระบบไม่สร้าง Match ที่มีสมาชิกเกินหรือน้อยกว่า 5 คน
- [ ] ระบบไม่ใช้ User คนเดิมซ้ำใน Match เดียว
- [ ] ระบบเลือก Team Leader จากเจ้าของ Invite ที่ Active
- [ ] ระบบสร้าง Match และเปลี่ยน Queue เป็น Matched แบบ Atomic
- [ ] Worker หลายตัวไม่สามารถนำ Queue เดียวกันไปสร้าง Match ซ้ำ
- [ ] สมาชิก Match เห็น Riot ID ครบทั้ง 5 คน
- [ ] สมาชิก Match สามารถดูและ Copy Invite ของ Team Leader ได้
- [ ] ผู้ที่ไม่ใช่สมาชิก Match ไม่สามารถอ่านข้อมูล Match หรือ Invite ได้
- [ ] Invite Secret ไม่ถูกส่งผ่าน Realtime Broadcast
- [ ] Queue และ Match มีระบบ Expiration
- [ ] UI ใช้งานได้บน Desktop และ Mobile

---

# 15. Test Scenarios

| # | Scenario | Expected Result |
|---:|---|---|
| 1 | Solo 5 คนเข้าคิว | สร้าง Match 5 คน |
| 2 | Party 2 + Party 2 + Solo 1 | สร้าง Match 5 คน |
| 3 | Party 2 + Party 3 | สร้าง Match 5 คน |
| 4 | Party 4 + Solo 1 | สร้าง Match 5 คน |
| 5 | Party 3 + Party 3 | ไม่ Match เพราะเกิน 5 |
| 6 | Party 2 + Party 2 | รอต่อเพราะมีเพียง 4 คน |
| 7 | Party Leader ยกเลิก Queue | ยกเลิก Queue Unit ทั้งชุด |
| 8 | Party Member พยายามยกเลิก Queue | ปฏิเสธตาม Policy |
| 9 | Solo ไม่มี Invite | ไม่อนุญาตให้เข้าคิว |
| 10 | Invite หมดอายุระหว่างรอ | ไม่นำ Invite นั้นไปสร้าง Match |
| 11 | Worker 2 ตัวอ่าน Queue เดียวกัน | สร้าง Match ได้เพียงรายการเดียว |
| 12 | User พยายาม Join Queue ซ้ำ | คืน Queue เดิมหรือปฏิเสธ ไม่สร้างซ้ำ |
| 13 | Non-member เรียก Match API | 403 Forbidden |
| 14 | Non-member เรียก Invite API | 403 Forbidden |
| 15 | Realtime หลุด | Client Polling แล้วเห็นสถานะล่าสุด |
| 16 | Queue หมดเวลา | เปลี่ยนเป็น EXPIRED |
| 17 | Match มีสมาชิกไม่ครบ 5 | Database/Service ปฏิเสธการสร้าง |
| 18 | Invite Owner ไม่ตรง Team Leader | Database/Service ปฏิเสธใน MVP |

---

# 16. Deliverables

เมื่อจบ Phase 3 ควรมี:

1. Supabase Migration สำหรับ Queue และ Match
2. Queue Service
3. Matching Worker
4. Match Service
5. API Route Handlers
6. RLS Policies
7. Realtime Authorization
8. Matching Lobby UI
9. Queue Waiting UI
10. Match Found UI
11. Unit Tests สำหรับ Matching Algorithm
12. Integration Tests สำหรับ Transaction และ Authorization
13. เอกสาร API และ Database Schema ที่อัปเดตแล้ว

---

# 17. Handoff ไป Phase 4

Phase 4 จะเพิ่ม Smart Matching โดยใช้ข้อมูลจาก Phase 1, Phase 2 และ Phase 3

ข้อมูลที่เตรียมใช้:
- Current Rank
- RR
- Rank Snapshot
- K/D/A
- KAD
- Win Rate
- Headshot Percentage
- ACS
- Skill Score ภายในระบบ
- Main Role / Secondary Role
- Agent Preferences
- Map Preferences
- Party Role Composition
- Queue Wait Time

ระบบ Phase 4 ควรมีองค์ประกอบ:

1. Rank Compatibility
2. Skill Similarity
3. Role Composition Matching
4. Secondary Role Support
5. Dynamic Role Relaxation ตามเวลารอ
6. Competitive Compatibility Checker
7. Matching Score และเหตุผลที่เลือกทีม

**ข้อควรระวัง:** Skill Score เป็นคะแนนภายในแพลตฟอร์ม ไม่ใช่ Riot MMR และ Competitive Compatibility Checker ต้องแยกจาก Matching Score อย่างชัดเจน

---

# 18. ข้อสรุปการออกแบบ

Phase 3 มุ่งเน้นการทำให้ระบบ Queue และ Team Assembly ทำงานได้ถูกต้องก่อน โดยมีหลักการสำคัญ 4 ข้อ:

1. **Party Integrity:** ห้ามแยกสมาชิก Party เดิม
2. **Exactly Five:** Match ต้องมีสมาชิกครบ 5 คนพอดี
3. **Invite Ownership:** Invite ต้องมีเจ้าของชัดเจน และ Team Leader ต้องเป็นเจ้าของ Invite ใน MVP
4. **Atomic Matching:** การสร้าง Match และเปลี่ยน Queue Status ต้องสำเร็จหรือ Rollback พร้อมกัน

เมื่อ Phase 3 ผ่าน Acceptance Criteria แล้ว จึงเริ่ม Phase 4 เพื่อพัฒนา Smart Matching ตาม Rank, Skill และ Role ได้อย่างปลอดภัย
