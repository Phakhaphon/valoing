# VALORANT Team Finder --- Phase 2

## Party Management, Party Members และ Riot Party Code

-   **เอกสาร:** Phase 2 Specification & Implementation Plan
-   **เวอร์ชัน:** 1.0
-   **วันที่:** 5 ธันวาคม 2026
-   **สถานะ:** Draft สำหรับใช้เป็นขอบเขตการพัฒนา
-   **Prerequisite:** ต้องผ่าน Acceptance Criteria ของ Phase 1 ก่อนเริ่ม
    Phase 2

------------------------------------------------------------------------

## 1. วัตถุประสงค์

Phase 2 พัฒนาระบบจัดการ Party เพื่อให้ผู้เล่นรวมกลุ่มเพื่อนก่อนเข้าสู่ Matching ใน Phase
3

เมื่อจบ Phase 2 ผู้ใช้ควรสามารถ: 1. สร้าง Party ภายในเว็บไซต์ได้ 2. เข้าร่วม Party
ด้วย Web Party Code ได้ 3. ออกจาก Party ได้ 4. ดูรายชื่อสมาชิกและหัวหน้า Party ได้
5. จัดการสมาชิกตามสิทธิ์ Leader/Member ได้ 6. ให้ Leader กรอก Riot Party Code
หรือ Invite Link ของเกม 7. กำหนด Role Composition โดยผลรวมต้องเท่ากับ 5 8.
เห็นสถานะ Party ที่อัปเดตได้ 9. ป้องกันผู้ใช้หนึ่งคนอยู่ในหลาย Active Party พร้อมกัน 10.
เตรียมข้อมูล Party สำหรับ Matching Queue ใน Phase 3

> Phase 2 ยังไม่ทำ Matching Queue, Matching Algorithm หรือจับคู่หลาย Party
> เข้าด้วยกัน

## 2. คำศัพท์สำคัญ

ต้องแยก Code สองประเภทอย่างชัดเจน:

  ชื่อ                              ความหมาย                   ใช้ที่ไหน
  ------------------------------- -------------------------- ----------------------
  Web Party Code                  รหัสเข้าร่วมกลุ่มในเว็บไซต์       VALORANT Team Finder
  Riot Party Code / Invite Link   รหัสหรือลิงก์เชิญเข้าปาร์ตี้ในเกม   VALORANT

Web Party Code ไม่ใช่ Riot Party Code ห้ามใช้ชื่อฟิลด์หรือข้อความ UI
ที่ทำให้ผู้ใช้เข้าใจว่าเป็นรหัสเดียวกัน

สำหรับ MVP ให้หัวหน้า Party กรอก Riot Party Code/Invite Link ด้วยตนเอง
ไม่สมมติว่ามี Public API ที่สร้างหรืออ่าน Invite Code ของ Party ในเกมได้

## 3. บทบาทและสิทธิ์

### 3.1 Party Leader

Leader สามารถ: - แก้ไขรายละเอียด Party - กำหนด Role Composition - เพิ่ม แก้ไข
หรือลบ Riot Party Code/Invite Link - เตะสมาชิก - โอนตำแหน่ง Leader - ปิด
Party - ดูรายชื่อสมาชิกและสถานะทั้งหมด

### 3.2 Party Member

Member สามารถ: - ดูรายละเอียด Party และสมาชิก - ดู Role Composition - ออกจาก
Party - คัดลอก Web Party Code ตามสิทธิ์ที่กำหนด - ดูและคัดลอก Riot Invite
Information เมื่อ Party มีข้อมูลและยังใช้งานได้

Member ไม่สามารถแก้ไข Role Composition, Invite Information, เตะสมาชิก, ปิด
Party หรือโอน Leader ได้

### 3.3 ผู้ที่ยังไม่มี Party

สามารถสร้าง Party หรือเข้าร่วมด้วย Web Party Code ได้

## 4. Party Rules

### 4.1 จำนวนสมาชิก

-   Party มีสมาชิกได้สูงสุด 5 คน
-   ผู้สร้างเป็นสมาชิกคนแรกและเป็น Leader
-   ผู้ใช้หนึ่งคนมี Active Membership ได้เพียงหนึ่ง Party
-   ตรวจสอบจำนวนสมาชิกทุกครั้งก่อน Join
-   การ Join พร้อมกันต้องไม่ทำให้สมาชิกเกิน 5 คน

### 4.2 Create Party

1.  ตรวจสอบ Authentication
2.  ตรวจสอบว่าผู้ใช้ไม่มี Active Party
3.  สร้าง Party
4.  สุ่ม Web Party Code ที่ไม่ซ้ำ
5.  เพิ่มผู้สร้างเป็นสมาชิกและ Leader
6.  ตั้งสถานะ `OPEN`
7.  สร้าง Role Composition เริ่มต้น Duelist 2, Controller 1, Initiator 1,
    Sentinel 1

### 4.3 Join Party

1.  ผู้ใช้กรอก Web Party Code
2.  Server ตรวจสอบรูปแบบ Code
3.  ค้นหา Party
4.  ตรวจสอบสถานะว่ายังเปิดรับสมาชิก
5.  ตรวจสอบว่ายังไม่เต็ม
6.  ตรวจสอบว่าผู้ใช้ไม่มี Active Party อื่น
7.  เพิ่มสมาชิก
8.  เปลี่ยนสถานะเป็น `FULL` เมื่อครบ 5 คน
9.  บันทึก Activity Log และแจ้ง Realtime Update

ข้อความ Error ที่ควรรองรับ: - ไม่พบ Party นี้ - Party นี้ปิดรับสมาชิกแล้ว - Party
เต็มแล้ว - คุณอยู่ใน Party อื่นอยู่แล้ว - ไม่สามารถเข้าร่วม Party นี้ได้

### 4.4 Leave Party

-   สมาชิกออกจาก Party ได้เอง
-   หาก Member ออก ให้เปลี่ยน Membership เป็น `LEFT`
-   หาก Leader ออก ให้โอน Leader ให้สมาชิกที่อยู่ใน Party นานที่สุดโดยอัตโนมัติ
-   หากไม่มีสมาชิกเหลือ ให้ปิด Party
-   หาก Party ที่เคยเต็มมีสมาชิกออก ให้เปลี่ยนสถานะกลับเป็น `OPEN`

### 4.5 Kick Member

-   ทำได้เฉพาะ Leader
-   Leader ห้ามเตะตัวเอง
-   บันทึก Membership เป็น `KICKED`
-   บันทึก Activity Log
-   ผู้ถูกเตะต้องไม่สามารถเข้าถึงข้อมูลภายใน Party ได้อีก

### 4.6 Transfer Leader

-   Leader ปัจจุบันเลือกสมาชิกคนใหม่ได้
-   ผู้รับตำแหน่งต้องเป็น Active Member
-   เปลี่ยน Leader ใน Transaction เดียว
-   Party หนึ่งมี Leader ได้เพียงหนึ่งคน

### 4.7 Close Party

-   Leader เป็นผู้ปิด Party ได้
-   Party ที่ปิดแล้วไม่รับสมาชิกใหม่
-   Invite Information ต้องถูกลบหรือทำให้ใช้ไม่ได้
-   เก็บ Activity Log เพื่อการตรวจสอบ

## 5. Party Status

  Status        ความหมาย
  ------------- ----------------------
  `OPEN`        เปิดรับสมาชิก
  `FULL`        มีสมาชิกครบ 5 คน
  `CLOSED`      ปิดโดย Leader หรือระบบ
  `CANCELLED`   ยกเลิก Party

`FULL` หมายถึงมีสมาชิกครบเท่านั้น ไม่ได้หมายความว่า Matching สำเร็จแล้ว

## 6. Riot Party Code / Invite Link

### 6.1 กติกา

-   Leader เป็นผู้กรอกข้อมูลเพียงคนเดียว
-   Leader แก้ไขหรือลบข้อมูลได้
-   Member ดูและ Copy ได้เมื่อเป็นสมาชิก Party เดียวกัน
-   แสดงสถานะว่ามี Invite Information หรือไม่
-   MVP ให้กรอกด้วยตนเอง ไม่เชื่อมการสร้าง Invite ผ่าน Riot API

### 6.2 Flow

1.  Leader เปิด Party Room
2.  เลือก Add Riot Party Code / Invite Link
3.  วาง Code หรือ Link
4.  Server ตรวจสอบรูปแบบและความยาว
5.  เข้ารหัสข้อมูลก่อนจัดเก็บ
6.  สมาชิก Party ที่ได้รับอนุญาตสามารถ Copy ได้

### 6.3 Security

Invite Code/Link อาจใช้เชิญเข้าสู่ Party ในเกมได้ จึงต้องถือเป็นข้อมูลลับ: - เข้ารหัสฝั่ง
Server ก่อนจัดเก็บ - เก็บ Encryption Key ใน Server Environment Variable -
จำกัดการอ่านเฉพาะสมาชิก Party ที่เกี่ยวข้อง - ไม่ส่งผ่าน Public API หรือ URL Query
String - ห้ามบันทึกค่าจริงลง Application Logs - เมื่อต้องปิด Party ให้ลบหรือทำให้
Invite หมดอายุ - ไม่ให้ Client อ่านตาราง Secret โดยตรง

## 7. Role Composition

ค่าเริ่มต้น:

  Role           จำนวน
  ------------ -------
  Duelist            2
  Controller         1
  Initiator          1
  Sentinel           1
  **รวม**        **5**

Leader สามารถปรับจำนวนได้ โดย: - ค่าทุก Role เป็นจำนวนเต็มตั้งแต่ 0 ขึ้นไป -
ผลรวมต้องเท่ากับ 5 - Role ต้องเป็นหนึ่งใน 4 Role ที่ระบบรองรับ - ตรวจสอบบน Server
ก่อนบันทึก - สมาชิกทุกคนเห็นค่าล่าสุด

ตัวอย่างที่ถูกต้อง: `2-1-1-1`, `1-2-1-1`, `1-1-2-1`, `0-2-2-1`

Role Composition เป็นความต้องการของ Party สำหรับ Matching ในอนาคต ไม่ใช่การ
Assign Role ให้สมาชิกใน Phase 2 และไม่เปลี่ยน Role Preferences ส่วนตัวของสมาชิก

## 8. Realtime

ใช้ Supabase Realtime สำหรับแจ้งการเปลี่ยนแปลง: - สมาชิกเข้า/ออก - Leader
เปลี่ยน - Party Status เปลี่ยน - Role Composition เปลี่ยน - Invite Information
ถูกเพิ่มหรือแก้ไข (ส่งเฉพาะ Event ที่ไม่เปิดเผย Secret)

ข้อกำหนด: - ต้อง Login ก่อน Subscribe - จำกัด Channel ตาม Party Membership -
ใช้ RLS/Authorization - เมื่อ Realtime หลุด ต้อง Refresh หรือ Reconnect ได้ -
การทำ Business Logic ต้องผ่าน Server/Database ไม่ใช่พึ่ง Realtime

## 9. Database Design

### 9.1 `parties`

  Column             Type แนะนำ      รายละเอียด
  ------------------ --------------- -------------------------------
  `id`               `uuid`          Primary Key
  `web_party_code`   `text`          Web Code, Unique
  `leader_id`        `uuid`          ผู้ใช้ที่เป็น Leader
  `status`           `text`/ENUM     OPEN, FULL, CLOSED, CANCELLED
  `max_members`      `smallint`      ค่าเริ่มต้น 5
  `created_at`       `timestamptz`   เวลาสร้าง
  `updated_at`       `timestamptz`   เวลาแก้ไข
  `closed_at`        `timestamptz`   เวลาปิด

### 9.2 `party_members`

  Column                Type แนะนำ      รายละเอียด
  --------------------- --------------- ----------------------
  `id`                  `uuid`          Primary Key
  `party_id`            `uuid`          FK ไป `parties.id`
  `user_id`             `uuid`          FK ไป `users.id`
  `joined_at`           `timestamptz`   เวลาเข้าร่วม
  `left_at`             `timestamptz`   เวลาออก
  `membership_status`   `text`          ACTIVE, LEFT, KICKED

ต้องมี Constraint/Index ที่บังคับว่า: - ผู้ใช้มี Active Membership
ได้เพียงหนึ่งรายการทั่วระบบ - ผู้ใช้ซ้ำใน Party เดียวกันไม่ได้ - ค้นหา Active
Membership ด้วย `user_id` ได้รวดเร็ว

### 9.3 `party_role_requirements`

  Column             Type แนะนำ      รายละเอียด
  ------------------ --------------- ------------------
  `id`               `uuid`          Primary Key
  `party_id`         `uuid`          FK
  `role_id`          `uuid`          FK ไป `roles.id`
  `required_count`   `smallint`      จำนวนที่ต้องการ
  `updated_at`       `timestamptz`   เวลาแก้ไข

กำหนด Unique `(party_id, role_id)`, `required_count >= 0` และผลรวมของ
Role Requirement ต้องเท่ากับ 5

### 9.4 `party_invite_secrets`

  Column              Type แนะนำ      รายละเอียด
  ------------------- --------------- --------------
  `id`                `uuid`          Primary Key
  `party_id`          `uuid`          FK
  `created_by`        `uuid`          Leader ผู้บันทึก
  `encrypted_value`   `text`          Ciphertext
  `expires_at`        `timestamptz`   เวลาหมดอายุ
  `created_at`        `timestamptz`   เวลาสร้าง
  `updated_at`        `timestamptz`   เวลาแก้ไข

### 9.5 `party_activity_logs`

  Column             Type แนะนำ      รายละเอียด
  ------------------ --------------- ----------------------
  `id`               `uuid`          Primary Key
  `party_id`         `uuid`          FK
  `actor_user_id`    `uuid`          ผู้ดำเนินการ
  `action`           `text`          ประเภทเหตุการณ์
  `target_user_id`   `uuid`          ผู้ได้รับผล (ถ้ามี)
  `metadata`         `jsonb`         รายละเอียดที่ไม่ใช่ความลับ
  `created_at`       `timestamptz`   เวลาเกิดเหตุการณ์

ตัวอย่าง Action: `PARTY_CREATED`, `MEMBER_JOINED`, `MEMBER_LEFT`,
`MEMBER_KICKED`, `LEADER_TRANSFERRED`, `ROLE_REQUIREMENTS_UPDATED`,
`INVITE_UPDATED`, `PARTY_CLOSED`

ห้ามบันทึก Riot Invite Code/Link จริงลงใน `metadata`

## 10. Transaction และ Race Condition

การ Join Party ต้องทำอย่าง Atomic: 1. ตรวจสอบ Party Status 2. ตรวจสอบ
Active Membership ของผู้ใช้ 3. ตรวจสอบจำนวนสมาชิก 4. เพิ่ม Membership 5. อัปเดต
Party Status หากครบ 5 คน 6. บันทึก Activity Log 7. Commit

การ Leave/Kick ต้องจัดการ Membership, Leader Transfer, Party Status และ
Invite Secret ให้สอดคล้องกันใน Transaction เดียวหรือ Database Function
ที่เหมาะสม

การ Update Role Composition ต้องตรวจสอบสิทธิ์ Leader และผลรวมเท่ากับ 5
ก่อนบันทึกค่าทั้งหมด

ห้ามพึ่งพาการตรวจสอบจาก Frontend เพียงอย่างเดียว

## 11. API / Server Actions

ตัวอย่าง Endpoint (ปรับได้ตามการเลือกใช้ Route Handlers หรือ Server Actions):

  Method   Endpoint                              หน้าที่
  -------- ------------------------------------- -------------------------
  POST     `/api/parties`                        สร้าง Party
  GET      `/api/parties/me`                     ดู Party ปัจจุบัน
  GET      `/api/parties/[code]`                 ดู Party
  POST     `/api/parties/join`                   Join ด้วย Web Party Code
  POST     `/api/parties/[id]/leave`             Leave
  POST     `/api/parties/[id]/kick`              Kick Member
  POST     `/api/parties/[id]/transfer-leader`   Transfer Leader
  PATCH    `/api/parties/[id]`                   แก้รายละเอียด
  PUT      `/api/parties/[id]/roles`             แก้ Role Composition
  PUT      `/api/parties/[id]/invite`            เพิ่ม/แก้ Invite
  DELETE   `/api/parties/[id]/invite`            ลบ Invite
  POST     `/api/parties/[id]/close`             ปิด Party

ทุก Endpoint ต้องตรวจสอบ Authentication, Permission, Validate ด้วย Zod,
ป้องกันการเปิดเผย Secret และบันทึก Activity Log ในการกระทำสำคัญ

## 12. UI / Pages

### Party Center

-   ปุ่ม Create Party
-   ช่องกรอก Web Party Code
-   ปุ่ม Join Party
-   แสดง Party ปัจจุบันของผู้ใช้

### Create Party

-   แสดง Role Composition ค่าเริ่มต้น 2-1-1-1
-   ปุ่ม Create
-   อธิบายว่า Web Party Code ใช้บนเว็บไซต์เท่านั้น

### Party Room

-   Web Party Code และ Copy
-   รายชื่อสมาชิกสูงสุด 5 คน
-   ป้าย Leader
-   Riot ID เมื่อเชื่อมบัญชีแล้ว
-   Role Preferences ของสมาชิก
-   Role Composition
-   Party Status
-   Leave Party
-   Leader Controls
-   Riot Party Code/Invite Link และปุ่ม Copy เมื่อมีข้อมูล

### Leader Controls

-   Edit Role Composition
-   Add/Edit/Delete Riot Invite
-   Kick Member
-   Transfer Leader
-   Close Party

ทุกหน้าต้องรองรับ Desktop, Tablet และ Mobile พร้อม Loading, Empty, Error และ
Success States

## 13. Security Requirements

1.  เปิด RLS สำหรับตารางที่เข้าถึงผ่าน Supabase API
2.  Non-member อ่านข้อมูลภายใน Party ไม่ได้
3.  เฉพาะ Leader แก้ Role Composition และ Invite ได้
4.  เฉพาะ Leader Kick, Transfer Leader และ Close Party ได้
5.  ผู้ใช้แก้ Membership ของผู้อื่นไม่ได้
6.  ตรวจสอบสิทธิ์บน Server ทุกครั้ง
7.  Invite Secret ต้องไม่ถูกเปิดเผยผ่าน Public API
8.  ไม่บันทึก Secret ลง Logs
9.  Rate Limit การลอง Web Party Code
10. Web Party Code ต้องสุ่มเพียงพอและไม่เรียงลำดับ
11. Encryption Key อยู่ใน Server Environment เท่านั้น
12. ทดสอบ RLS ด้วยหลายบัญชี

แนวคิด RLS: - Member อ่าน Party ที่ตนเป็นสมาชิกได้ - Leader แก้ไขเฉพาะข้อมูลที่
Leader มีสิทธิ์ - Non-member อ่านข้อมูลภายในไม่ได้ - Invite Secret ควรอ่านผ่าน
Server ที่ตรวจ Membership แล้ว แทนการเปิดตารางให้ Client อ่านโดยตรง

## 14. Error Handling

  กรณี                     ผลลัพธ์
  ----------------------- --------------------------------
  Code ไม่ถูกต้อง            ไม่พบ Party จากรหัสนี้
  Party เต็ม               Party นี้มีสมาชิกครบแล้ว
  Party ปิด                Party นี้ไม่เปิดรับสมาชิกแล้ว
  ผู้ใช้อยู่ Party อื่น          กรุณาออกจาก Party ปัจจุบันก่อน
  ไม่มีสิทธิ์                  คุณไม่มีสิทธิ์ดำเนินการนี้
  ไม่ใช่ Leader             เฉพาะหัวหน้า Party เท่านั้น
  Role รวมไม่เท่ากับ 5       จำนวน Role รวมกันต้องเท่ากับ 5
  Invite Format ไม่ถูกต้อง   กรุณาตรวจสอบ Code หรือ Link
  Realtime หลุด            กำลังเชื่อมต่อใหม่ หรือ Refresh ข้อมูล

## 15. Implementation Tasks

### Task 1 --- Database

-   [ ] สร้าง `parties`
-   [ ] สร้าง `party_members`
-   [ ] สร้าง `party_role_requirements`
-   [ ] สร้าง `party_invite_secrets`
-   [ ] สร้าง `party_activity_logs`
-   [ ] สร้าง Foreign Keys, Constraints และ Indexes
-   [ ] สร้าง Migration

### Task 2 --- Party Core

-   [ ] Create Party
-   [ ] สร้าง Web Party Code แบบสุ่มและไม่ซ้ำ
-   [ ] ดู Party ปัจจุบัน
-   [ ] Join Party
-   [ ] Leave Party
-   [ ] ป้องกัน Active Party ซ้ำ
-   [ ] ป้องกันสมาชิกเกิน 5 คน

### Task 3 --- Member Management

-   [ ] แสดงสมาชิกและ Leader
-   [ ] Kick Member
-   [ ] Transfer Leader
-   [ ] Auto Transfer เมื่อ Leader ออก
-   [ ] ปิด Party เมื่อไม่มีสมาชิก
-   [ ] บันทึก Activity Log

### Task 4 --- Role Composition

-   [ ] ค่าเริ่มต้น 2-1-1-1
-   [ ] UI ปรับจำนวน Role
-   [ ] ตรวจผลรวมเท่ากับ 5
-   [ ] จำกัดการแก้ไขเฉพาะ Leader
-   [ ] แสดงค่าใหม่แก่สมาชิก

### Task 5 --- Riot Invite Information

-   [ ] UI กรอก Code/Link
-   [ ] Validate รูปแบบ
-   [ ] เข้ารหัสก่อนจัดเก็บ
-   [ ] จำกัดการอ่านเฉพาะสมาชิก
-   [ ] ปุ่ม Copy
-   [ ] แก้ไขและลบได้
-   [ ] ลบ/หมดอายุเมื่อ Party ปิด
-   [ ] ตรวจสอบไม่ให้ Secret รั่วใน Logs หรือ Client

### Task 6 --- Realtime

-   [ ] ตั้งค่า Supabase Realtime
-   [ ] อัปเดตเมื่อสมาชิกเข้า/ออก
-   [ ] อัปเดตเมื่อ Leader เปลี่ยน
-   [ ] อัปเดต Party Status
-   [ ] อัปเดต Role Composition
-   [ ] จัดการ Reconnect และ Refresh

### Task 7 --- UI/UX

-   [ ] Party Center
-   [ ] Create Party
-   [ ] Join Party
-   [ ] Party Room
-   [ ] Leader Controls
-   [ ] Loading / Empty / Error / Success
-   [ ] Responsive Desktop และ Mobile

## 16. Acceptance Criteria

Phase 2 ผ่านเมื่อ: - \[ \] สร้าง Party ได้ - \[ \] สร้าง Web Party Code
ที่ไม่ซ้ำได้ - \[ \] Join ด้วย Web Party Code ได้ - \[ \] Party มีสมาชิกสูงสุด 5
คน - \[ \] ผู้ใช้มี Active Party ได้เพียงหนึ่ง Party - \[ \] ดูสมาชิกและ Leader
ได้ - \[ \] Member ออกจาก Party ได้ - \[ \] Leader Kick Member ได้ - \[ \]
Leader Transfer ได้ - \[ \] Leader ออกแล้วระบบจัดการ Leader ใหม่ได้ - \[ \]
Party ปิดเมื่อไม่มีสมาชิก - \[ \] Party Status ถูกต้องตามจำนวนสมาชิก - \[ \]
Leader ตั้ง Role Composition ได้ โดยผลรวมต้องเป็น 5 - \[ \] Leader
กรอก/แก้ไข/ลบ Riot Invite ได้ - \[ \] สมาชิกที่ได้รับอนุญาต Copy Invite ได้ - \[
\] Non-member อ่าน Invite ไม่ได้ - \[ \] Realtime อัปเดตข้อมูลได้ - \[ \] Join
Party ป้องกัน Race Condition - \[ \] RLS และ Server Authorization
ผ่านการทดสอบ - \[ \] Secret ไม่รั่วไป Client หรือ Logs

## 17. Test Scenarios

1.  User A สร้าง Party และเป็น Leader
2.  User B Join ด้วย Web Party Code สำเร็จ
3.  User B สร้าง Party ใหม่ขณะอยู่ใน Party ไม่ได้
4.  ผู้เล่นคนที่ 6 Join Party ที่เต็มแล้วไม่ได้
5.  ผู้เล่นสองคน Join พร้อมกันเมื่อเหลือ 1 ที่ ต้องสำเร็จเพียงคนเดียว
6.  Member แก้ Role Composition ไม่ได้
7.  Member แก้ Riot Invite ไม่ได้
8.  Non-member อ่าน Riot Invite ไม่ได้
9.  Leader Kick Member ได้
10. Leader Transfer ตำแหน่งได้
11. Leader ออกแล้วโอนตำแหน่งให้สมาชิกที่อยู่นานที่สุด
12. สมาชิกคนสุดท้ายออกแล้ว Party ปิด
13. Role Composition รวม 4 หรือ 6 ถูกปฏิเสธ
14. Realtime หลุดและกลับมาแล้วข้อมูลตรงกับ Database
15. Party ปิดแล้ว Invite Information ใช้งานผ่านเว็บไซต์ไม่ได้

## 18. Deliverables

1.  SQL Migrations สำหรับ Party Management
2.  RLS Policies และ Server-side Authorization
3.  Party Create / Join / Leave
4.  Party Member Management
5.  Leader Management
6.  Role Composition Settings
7.  Riot Invite Information Handling
8.  Party Realtime Updates
9.  Party Center และ Party Room UI
10. Test Cases และผลการทดสอบ
11. README สำหรับติดตั้งและใช้งาน

## 19. Handoff ไป Phase 3

Phase 3 จะใช้ Party เป็นหน่วยสำหรับ Matching Queue โดยต้องอ่านข้อมูล: - Party ID
และ Leader ID - Active Member IDs - จำนวนสมาชิก - Rank Snapshot
ของสมาชิก - Skill Score (ถ้ามี) - Role Preferences - Party Role
Composition - Party Status - เวลาที่ Party พร้อมเข้าคิว

Phase 2 ไม่สร้าง Matching Queue หรือจับคู่ Party เอง แต่ต้องเตรียมโครงสร้างให้
Phase 3 นำ Party ไปเข้าคิวได้โดยไม่ต้องรื้อโครงสร้างหลัก

## 20. Roadmap

  -----------------------------------------------------------------------
  Phase                               รายละเอียด
  ----------------------------------- -----------------------------------
  Phase 1                             Project Setup, Supabase Database,
                                      Authentication, Player Profile

  **Phase 2**                         **Party Management, Members, Role
                                      Composition, Riot Invite
                                      Information**

  Phase 3                             Matching Queue และ Matching
                                      Algorithm

  Phase 4                             Role Matching, Rank/Skill Matching
                                      และ Competitive Compatibility
                                      Checker

  Phase 5                             Realtime Matching, Match Found
                                      และการแชร์ข้อมูลทีม
  -----------------------------------------------------------------------

### หลักการพัฒนา

-   ต้องผ่าน Phase 1 ก่อน
-   ทุก Database Change ต้องทำผ่าน Migration
-   ตรวจ Business Rules บน Server/Database
-   ทดสอบสิทธิ์และ RLS ด้วยหลายบัญชี
-   ป้องกัน Riot Invite Information เหมือนข้อมูลลับ
-   ผ่าน Acceptance Criteria ก่อนเริ่ม Phase 3
