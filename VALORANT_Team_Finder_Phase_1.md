# VALORANT Team Finder --- Phase 1

## Project Setup, Database, Authentication และ Player Profile

-   **เอกสาร:** Phase 1 Specification & Implementation Plan
-   **เวอร์ชัน:** 1.0
-   **วันที่:** 5 ธันวาคม 2026
-   **สถานะ:** Draft สำหรับใช้เป็นขอบเขตการพัฒนา

------------------------------------------------------------------------

## 1. วัตถุประสงค์ของ Phase 1

Phase 1 เป็นการวางรากฐานของระบบ VALORANT Team Finder
โดยมุ่งเน้นการสร้างโปรเจกต์ การเชื่อมต่อฐานข้อมูล PostgreSQL บน Supabase
ระบบบัญชีผู้ใช้ และหน้าโปรไฟล์ผู้เล่น

เมื่อจบ Phase 1 ระบบควรสามารถ:

1.  เปิดใช้งานเว็บแอป Next.js ได้
2.  เชื่อมต่อ Supabase PostgreSQL ได้อย่างปลอดภัย
3.  สร้างบัญชีผู้ใช้สำหรับ Development ได้
4.  เข้าสู่ระบบและออกจากระบบได้
5.  รองรับโครงสร้างสำหรับเชื่อม Riot Account ผ่าน Riot Sign On (RSO) ในอนาคต
6.  สร้างและแก้ไข Player Profile ได้
7.  บันทึก Rank, RR และสถิติผู้เล่นได้
8.  กำหนด Main Role และ Secondary Role ได้
9.  แสดงข้อมูลผู้เล่นบนหน้า Dashboard/Profile
10. มีโครงสร้างฐานข้อมูลที่ต่อยอดไปยัง Party และ Matching ใน Phase ถัดไปได้

> ขอบเขตสำคัญ: Phase 1 ยังไม่พัฒนาระบบจับคู่ผู้เล่นจริง ไม่สร้าง Party และไม่สร้าง
> Matching Queue

------------------------------------------------------------------------

## 2. Technology Stack

  -------------------------------------------------------------------------
  ส่วน                     เทคโนโลยี                  หน้าที่
  ----------------------- ------------------------- -----------------------
  Frontend                Next.js 16                สร้างหน้าเว็บ

  Language                TypeScript                พัฒนาระบบแบบมี Type
                                                    Safety

  UI                      Tailwind CSS              จัดการรูปแบบหน้าจอ

  Backend                 Next.js Route Handlers /  ประมวลผลฝั่ง Server
                          Server Actions            

  Database                Supabase PostgreSQL       จัดเก็บข้อมูลระบบ

  Database SDK            `@supabase/supabase-js`   ติดต่อ Supabase

  SSR/Auth helpers        `@supabase/ssr`           จัดการ Session บน
                                                    Next.js

  Validation              Zod                       ตรวจสอบข้อมูล

  Authentication (อนาคต)  Riot Sign On (RSO)        ยืนยันตัวตนผ่าน Riot

  Realtime (Phase ถัดไป)   Supabase Realtime         อัปเดตสถานะ Party/Queue
  -------------------------------------------------------------------------

### แนวทางการเชื่อมต่อฐานข้อมูล

-   ใช้ Supabase Cloud เป็น PostgreSQL หลัก
-   ใช้ Supabase JS และ Supabase SSR ตามรูปแบบ Next.js App Router
-   การอ่าน/เขียนข้อมูลที่ต้องใช้สิทธิ์พิเศษให้ทำผ่าน Server เท่านั้น
-   เปิดใช้ Row Level Security (RLS) กับตารางที่เปิดให้เข้าถึงผ่าน Supabase API
-   ห้ามนำ `service_role` key ไปไว้ใน Client หรือ Environment Variable
    ที่ขึ้นต้นด้วย `NEXT_PUBLIC_`

------------------------------------------------------------------------

## 3. ขอบเขตงาน (Scope)

### 3.1 Project Setup

-   สร้าง Next.js project ด้วย TypeScript และ App Router
-   ติดตั้ง Supabase SDK และ Zod
-   ตั้งค่า Environment Variables
-   จัดโครงสร้างโฟลเดอร์สำหรับแยก UI, utilities, database และ API
-   สร้างหน้าเริ่มต้นและหน้า Dashboard เบื้องต้น

### 3.2 Database Setup

สร้าง Supabase Project และเตรียม PostgreSQL schema สำหรับข้อมูลหลักของระบบ

### 3.3 Authentication

ในระหว่างพัฒนาให้ใช้ Development Authentication เพื่อทดสอบ Flow ได้ก่อน
โดยต้องแยกจากระบบ Production อย่างชัดเจน

ข้อกำหนด: - ห้ามเก็บรหัสผ่าน Riot - ห้ามจำลองหรือแอบอ้างว่า Development Login คือ
Riot Login - การเชื่อม Riot Account จริงต้องใช้ Riot Sign On
และได้รับสิทธิ์/การอนุมัติที่จำเป็นจาก Riot - เมื่อพัฒนา RSO จริง ให้ตรวจสอบ callback,
state, token และข้อมูลผู้ใช้บน Server

### 3.4 Player Profile

ผู้ใช้สามารถ: - ดูข้อมูลโปรไฟล์ของตนเอง - กำหนดชื่อที่ใช้แสดงผล - เลือก Region - เลือก
Main Role - เลือก Secondary Role - ระบุ Rank และ RR ในช่วง MVP
หากยังไม่มีแหล่งข้อมูลที่ได้รับอนุญาตให้ดึงข้อมูลอัตโนมัติ - ดูสถิติพื้นฐานของตนเอง

### 3.5 Player Statistics

รองรับข้อมูล: - Matches Played - Kills - Deaths - Assists - K/D Ratio - Win
Rate - Headshot % - Average ACS

ข้อมูลสถิติอาจมาจากแหล่งข้อมูลที่ได้รับอนุญาต หรือการกรอก/นำเข้าข้อมูลใน MVP
ทั้งนี้ต้องระบุแหล่งที่มาและเวลาที่อัปเดต

------------------------------------------------------------------------

## 4. สิ่งที่ยังไม่อยู่ใน Phase 1

รายการต่อไปนี้จะพัฒนาใน Phase ถัดไป:

-   Create Party / Join Party
-   Party Code ภายในเว็บไซต์
-   การจัดการสมาชิก Party
-   การกรอกและแชร์ Riot Party Invite Code/Link
-   Matching Queue
-   Matching Algorithm
-   การจัดทีม 5 คน
-   Role Matching และการผ่อนปรน Role ตามเวลารอ
-   Rank/Skill Matching Score
-   Competitive Compatibility Checker
-   Match Found และ Realtime Queue
-   Match History และระบบ Report

------------------------------------------------------------------------

## 5. Database Design

### 5.1 ตารางหลัก

  Table                       หน้าที่
  --------------------------- ------------------------------
  `users`                     ข้อมูลบัญชีผู้ใช้ของแพลตฟอร์ม
  `riot_accounts`             ข้อมูล Riot Account ที่เชื่อมกับผู้ใช้
  `player_profiles`           ข้อมูลโปรไฟล์เกมของผู้เล่น
  `roles`                     รายการ Role มาตรฐาน
  `player_role_preferences`   Role ที่ผู้เล่นเลือกและลำดับความชอบ
  `player_rank_snapshots`     ประวัติ Rank และ RR ตามช่วงเวลา
  `player_statistics`         สถิติการเล่นล่าสุด/สรุปของผู้เล่น

### 5.2 ความสัมพันธ์โดยสรุป

-   `users` หนึ่งรายการมี `player_profiles` ได้หนึ่งรายการ
-   `users` หนึ่งรายการอาจเชื่อม Riot Account ได้ตามนโยบายที่กำหนด
-   `users` หนึ่งรายการมี Role Preferences ได้หลายรายการ
-   `roles` หนึ่งรายการถูกอ้างอิงโดยผู้เล่นหลายคน
-   `users` หนึ่งรายการมี Rank Snapshots ได้หลายรายการ
-   `users` หนึ่งรายการมี Statistics record ได้หนึ่งรายการในรูปแบบสรุปล่าสุด

### 5.3 แนวทางออกแบบข้อมูล

-   ใช้ UUID เป็น Primary Key สำหรับตารางหลัก
-   ใช้ `timestamptz` สำหรับวันเวลา และจัดเก็บเป็น UTC
-   ใช้ Foreign Key เพื่อรักษาความสัมพันธ์ของข้อมูล
-   กำหนด Unique Constraint ให้ข้อมูลที่ไม่ควรซ้ำ เช่น Riot PUUID
-   ใช้ `created_at` และ `updated_at` ในตารางที่ต้องติดตามการเปลี่ยนแปลง
-   เก็บ Rank Snapshot แทนการเขียนทับค่าเดิม เพื่อให้ตรวจสอบประวัติได้
-   แยกข้อมูลโปรไฟล์ออกจากข้อมูลสถิติ เพื่อรองรับการอัปเดตคนละรอบเวลา

### 5.4 Rank และ Skill Score

-   Rank และ RR ที่ผู้ใช้กรอกเองต้องระบุ Source ว่าเป็นข้อมูลที่ผู้ใช้ยืนยัน
-   เก็บเวลาที่บันทึก Rank ทุกครั้ง
-   Skill Score เป็นคะแนนภายในแพลตฟอร์ม ไม่ใช่ Riot MMR
-   ห้ามแสดงหรือสื่อสารว่า Skill Score เป็นคะแนน MMR อย่างเป็นทางการของ Riot
-   การคำนวณ Skill Score จะกำหนดใน Phase Matching หลังจากมีข้อมูลเพียงพอ

------------------------------------------------------------------------

## 6. Role Configuration

ระบบรองรับ 4 Role:

  Role           ค่าเริ่มต้น
  ------------ ---------
  Duelist              2
  Controller           1
  Initiator            1
  Sentinel             1
  **รวม**          **5**

ค่าเริ่มต้นนี้เป็น Role Composition สำหรับทีม 5 คน
ไม่ใช่ข้อบังคับว่าผู้เล่นแต่ละคนต้องเล่นได้เพียง Role เดียว

ใน Player Profile ผู้เล่นสามารถกำหนด: - Main Role - Secondary Role - Role
ที่ยินดีเล่นเพิ่มเติม (ถ้ามี)

การตั้งค่า Role Composition ของ Party จะพัฒนาใน Phase 2 และ Matching
Algorithm จะนำไปใช้ใน Phase 3--4

------------------------------------------------------------------------

## 7. Authentication และ Riot Account

### 7.1 Development Authentication

ใช้สำหรับทดสอบการทำงานของหน้าเว็บและ Player Profile ระหว่างพัฒนาเท่านั้น

ข้อกำหนด: - ต้องเปิดใช้งานเฉพาะ Environment ที่เป็น Development -
ต้องปิดหรือไม่อนุญาตใน Production - ห้ามใช้บัญชีทดสอบเป็นวิธีเข้าสู่ระบบ Production -
ต้องไม่สร้างข้อมูล Riot Account ปลอมโดยแสดงว่าเชื่อมต่อ Riot สำเร็จแล้ว

### 7.2 Riot Sign On (RSO)

เมื่อได้รับสิทธิ์จาก Riot แล้วจึงพัฒนาการเชื่อมต่อจริง

Flow ที่คาดหวัง:

1.  ผู้ใช้เลือก Connect Riot Account
2.  ระบบ Redirect ไปยัง Riot Authorization
3.  ผู้ใช้ยืนยันการอนุญาต
4.  Riot ส่งผู้ใช้กลับมายัง Callback URL
5.  Server ตรวจสอบ OAuth response และ state
6.  Server รับข้อมูลตัวตนที่ได้รับอนุญาต เช่น PUUID
7.  ระบบเชื่อม Riot Account เข้ากับบัญชีแพลตฟอร์ม
8.  แสดงสถานะ Connected

ข้อควรระวัง: - RSO ไม่ได้หมายความว่าจะเข้าถึงข้อมูลเกมทุกประเภทได้โดยอัตโนมัติ -
ต้องตรวจสอบสิทธิ์ API และนโยบาย Riot ก่อนใช้ข้อมูล Rank, RR หรือ Match History -
ไม่ควรสมมติว่ามี Public API ที่ดึง Current Rank และ RR ของผู้เล่นทุกคนได้ - เก็บ
OAuth token เฉพาะเมื่อจำเป็น และต้องป้องกันด้วยการจัดเก็บฝั่ง Server อย่างปลอดภัย

------------------------------------------------------------------------

## 8. Environment Variables

สร้างไฟล์ `.env.local` สำหรับค่าที่ใช้ในเครื่องพัฒนา และห้าม Commit ไฟล์นี้ขึ้น Git

ตัวอย่างตัวแปร:

``` env
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=

# ใช้เฉพาะฝั่ง Server เมื่อจำเป็นต้องใช้สิทธิ์ระดับสูง
SUPABASE_SECRET_KEY=

# Development mode
APP_ENV=development
```

หมายเหตุ: - ชื่อ Key อาจแตกต่างตามรูปแบบ Key ที่ Supabase Project แสดง -
Publishable Key ใช้ใน Client ได้เมื่อมี RLS และ Policy ที่ถูกต้อง - Secret Key
ใช้เฉพาะ Server เท่านั้น และไม่ควรใช้แทนระบบสิทธิ์ของผู้ใช้ทั่วไป - ห้ามใส่ค่า Secret
จริงลงในเอกสารหรือ Repository

------------------------------------------------------------------------

## 9. Security Requirements

1.  เปิด RLS สำหรับตารางที่เข้าถึงผ่าน Supabase Data API
2.  ผู้ใช้ทั่วไปอ่าน/แก้ไขได้เฉพาะข้อมูลที่ตนมีสิทธิ์
3.  ห้ามเปิด Policy แบบอนุญาตทุกคนอ่านและเขียนข้อมูลโดยไม่จำเป็น
4.  ห้ามส่ง Secret Key หรือ OAuth Token ไปยัง Browser
5.  ตรวจสอบข้อมูลทุกครั้งบน Server ด้วย Zod หรือ validation ที่เหมาะสม
6.  ตรวจสอบสิทธิ์ก่อนแก้ไข Profile หรือข้อมูลสถิติ
7.  ไม่เก็บ Riot Password
8.  ไม่เชื่อถือ Rank/Statistics ที่ Client ส่งมาโดยไม่ตรวจสอบ
9.  ใช้ Environment Variables แยก Development และ Production
10. ทบทวน RLS Policies ก่อนเปิดใช้งานจริง

------------------------------------------------------------------------

## 10. Suggested Project Structure

``` text
valorant-team-finder/
├── public/
├── src/
│   ├── app/
│   │   ├── (auth)/
│   │   │   └── login/
│   │   ├── dashboard/
│   │   ├── profile/
│   │   ├── api/
│   │   ├── layout.tsx
│   │   └── page.tsx
│   ├── components/
│   │   ├── ui/
│   │   ├── profile/
│   │   └── dashboard/
│   ├── lib/
│   │   ├── supabase/
│   │   │   ├── client.ts
│   │   │   ├── server.ts
│   │   │   └── middleware.ts
│   │   ├── validations/
│   │   └── utils/
│   ├── services/
│   │   ├── profile.service.ts
│   │   └── statistics.service.ts
│   ├── types/
│   └── middleware.ts
├── supabase/
│   └── migrations/
├── .env.example
├── .env.local
├── .gitignore
├── package.json
└── README.md
```

โครงสร้างนี้เป็นแนวทางเริ่มต้น สามารถปรับได้ตามรูปแบบ Supabase SSR และ Next.js
เวอร์ชันที่ติดตั้งจริง

------------------------------------------------------------------------

## 11. Implementation Tasks

### Task 1 --- Project Initialization

-   [ ] สร้าง Next.js project
-   [ ] ตั้งค่า TypeScript
-   [ ] ตั้งค่า Tailwind CSS
-   [ ] ติดตั้ง `@supabase/supabase-js`
-   [ ] ติดตั้ง `@supabase/ssr`
-   [ ] ติดตั้ง `zod`
-   [ ] ตรวจสอบว่า `npm run dev` ทำงานได้

### Task 2 --- Supabase Setup

-   [ ] สร้าง Supabase Project
-   [ ] เลือก Region ที่เหมาะสม
-   [ ] เก็บ Project URL
-   [ ] เก็บ Publishable Key
-   [ ] ตั้งค่า Environment Variables
-   [ ] ทดสอบเชื่อมต่อจาก Server
-   [ ] ตรวจสอบการเชื่อมต่อ PostgreSQL

### Task 3 --- Database Schema

-   [ ] สร้าง Migration สำหรับตารางหลัก
-   [ ] สร้าง Primary Key และ Foreign Key
-   [ ] สร้าง Unique Constraints และ Indexes ที่จำเป็น
-   [ ] เพิ่มข้อมูล Role เริ่มต้น
-   [ ] เปิด RLS
-   [ ] สร้าง RLS Policies
-   [ ] ทดสอบการอ่าน/เขียนข้อมูลตามสิทธิ์

### Task 4 --- Authentication

-   [ ] สร้างหน้า Login สำหรับ Development
-   [ ] สร้าง Development User Flow
-   [ ] แยก Development Auth ออกจาก Production
-   [ ] เตรียมโครงสร้างสำหรับ Riot Account
-   [ ] ตรวจสอบว่า Production ไม่สามารถใช้ Development Login ได้

### Task 5 --- Player Profile

-   [ ] สร้างหน้า Profile
-   [ ] แสดง Riot ID เมื่อมีการเชื่อมบัญชีแล้ว
-   [ ] แก้ไข Display Name
-   [ ] เลือก Region
-   [ ] เลือก Main Role
-   [ ] เลือก Secondary Role
-   [ ] แสดง Rank และ RR
-   [ ] บันทึก Rank Snapshot

### Task 6 --- Player Statistics

-   [ ] สร้างส่วนแสดง K/D/A
-   [ ] แสดง K/D Ratio
-   [ ] แสดง Win Rate
-   [ ] แสดง Headshot %
-   [ ] แสดง Average ACS
-   [ ] แสดงจำนวน Matches Played
-   [ ] แสดงแหล่งที่มาของข้อมูลและเวลาอัปเดต

### Task 7 --- Dashboard

-   [ ] สร้างหน้า Dashboard
-   [ ] แสดงข้อมูลผู้เล่น
-   [ ] แสดง Rank และ Role
-   [ ] แสดงสถิติพื้นฐาน
-   [ ] แสดงสถานะ Riot Account
-   [ ] รองรับหน้าจอ Desktop และ Mobile

------------------------------------------------------------------------

## 12. Acceptance Criteria --- เงื่อนไขการจบ Phase 1

ถือว่า Phase 1 ผ่านเมื่อ:

-   [ ] โปรเจกต์รันในเครื่องได้โดยไม่มี Error สำคัญ
-   [ ] เชื่อมต่อ Supabase Project ได้
-   [ ] Database Schema ถูกสร้างครบตามขอบเขต
-   [ ] RLS เปิดใช้งานและผ่านการทดสอบ
-   [ ] Development User สามารถเข้าสู่ระบบเพื่อทดสอบได้
-   [ ] ผู้ใช้สามารถดูและแก้ไข Player Profile ของตนเองได้
-   [ ] ผู้ใช้สามารถเลือก Main Role และ Secondary Role ได้
-   [ ] ระบบบันทึก Rank Snapshot ได้
-   [ ] Dashboard แสดงข้อมูลโปรไฟล์และสถิติได้
-   [ ] ไม่มี Secret Key อยู่ใน Client Bundle หรือ Git Repository
-   [ ] Development Authentication ไม่สามารถใช้งานใน Production

------------------------------------------------------------------------

## 13. ความเสี่ยงและข้อจำกัด

  ----------------------------------------------------------------------------------
  ประเด็น                  ความเสี่ยง                           แนวทางจัดการ
  ----------------------- ---------------------------------- -----------------------
  Riot API Access         อาจไม่มีสิทธิ์เข้าถึงข้อมูลที่ต้องการ          เริ่มจากข้อมูลที่ผู้ใช้ยืนยัน
                                                             และตรวจสอบสิทธิ์ API

  Current Rank / RR       อาจไม่มี Endpoint                    เก็บ Rank Snapshot พร้อม
                          สาธารณะที่รองรับตามต้องการ             Source

  Riot Sign On            ต้องผ่านขั้นตอนและเงื่อนไขของ Riot       เตรียมโครงสร้างไว้ก่อน
                                                             แล้วเชื่อมจริงเมื่อได้รับอนุมัติ

  RLS                     Policy ผิดอาจทำให้ข้อมูลรั่วหรือใช้งานไม่ได้ ทดสอบด้วยผู้ใช้หลายบัญชี

  Realtime                การออกแบบ Subscription             ใช้เฉพาะส่วนที่จำเป็นใน
                          ไม่เหมาะสมอาจเพิ่มภาระระบบ            Phase Matching

  ข้อมูลสถิติ                 แหล่งข้อมูลอาจไม่ครบหรืออัปเดตไม่พร้อมกัน   ระบุ Source และ Updated
                                                             At ทุกครั้ง
  ----------------------------------------------------------------------------------

------------------------------------------------------------------------

## 14. Deliverables

เมื่อจบ Phase 1 ควรมีผลงานดังนี้:

1.  Next.js Project ที่พร้อมพัฒนาต่อ
2.  Supabase Project ที่เชื่อมต่อสำเร็จ
3.  SQL Migration สำหรับ Database Schema
4.  RLS Policies ที่ผ่านการทดสอบ
5.  Development Authentication สำหรับทดสอบ
6.  Player Profile UI และ API/Server Actions
7.  Player Statistics UI และโครงสร้างข้อมูล
8.  Dashboard เบื้องต้น
9.  `.env.example` ที่ไม่มี Secret จริง
10. README สำหรับติดตั้งและรันโปรเจกต์

------------------------------------------------------------------------

## 15. Phase Roadmap

  -----------------------------------------------------------------------
  Phase                               รายละเอียด
  ----------------------------------- -----------------------------------
  **Phase 1**                         Project Setup, Supabase Database,
                                      Authentication, Player Profile

  Phase 2                             Party Management และ Party Code

  Phase 3                             Matching Queue และ Matching
                                      Algorithm

  Phase 4                             Role Matching, Rank/Skill Matching
                                      และ Compatibility Checker

  Phase 5                             Realtime, Match Found
                                      และการแชร์ข้อมูลทีม
  -----------------------------------------------------------------------

### หลักการพัฒนา

-   พัฒนาและทดสอบทีละ Phase
-   ไม่ข้ามไปทำ Matching ก่อนที่ข้อมูล Profile และ Database จะพร้อม
-   ไม่ผูกระบบกับ Riot API ที่ยังไม่ได้รับอนุญาต
-   ทุกการเปลี่ยนแปลง Database ควรจัดเก็บเป็น Migration
-   ก่อนเริ่ม Phase ถัดไปต้องตรวจสอบ Acceptance Criteria ของ Phase ปัจจุบันให้ครบ
