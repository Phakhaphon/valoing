# VALORANT Team Finder — Phase 4
## Smart Matching: Rank, Skill, Role & Competitive Compatibility

เอกสารนี้กำหนดขอบเขตและแนวทางพัฒนา Phase 4 สำหรับ VALORANT Team Finder โดยต่อยอดจาก Phase 1 (Player Profile), Phase 2 (Party Management) และ Phase 3 (Matching Queue & Team Assembly)

> **เป้าหมาย Phase 4:** พัฒนาจาก Basic Matching ให้เป็น Smart Matching ที่เลือกผู้เล่นและประกอบทีมโดยพิจารณา Rank, RR, Skill, Role และเวลารอคิว พร้อมตรวจสอบความเข้ากันได้สำหรับการเล่น Competitive แยกจากคะแนน Matching

---

# 1. เป้าหมายและขอบเขต

## 1.1 เป้าหมายหลัก

ระบบต้องสามารถ:

1. ประเมินความใกล้เคียงด้าน Rank ของผู้เล่น
2. ประเมินความใกล้เคียงด้านฝีมือด้วย Skill Score ภายในแพลตฟอร์ม
3. จัดองค์ประกอบ Role ให้ใกล้เคียงความต้องการของทีม
4. ผ่อนปรนเงื่อนไข Role และ Skill อย่างเป็นขั้นตอนเมื่อรอนาน
5. ตรวจสอบว่าองค์ประกอบทีมสามารถเข้า Competitive ตามกฎที่กำหนดไว้ได้หรือไม่
6. เลือกทีมที่มีคุณภาพโดยไม่ทำให้ผู้เล่นบางกลุ่มต้องรอนานเกินไป
7. แสดงเหตุผลโดยสรุปว่าระบบเลือกทีมนี้จากเงื่อนไขใด

## 1.2 In Scope

- Rank Compatibility
- RR-aware Rank Evaluation
- Skill Score
- Player Skill Statistics
- Main Role / Secondary Role
- Role Composition Matching
- Dynamic Role Relaxation
- Queue Wait Time Policy
- Competitive Compatibility Checker
- Matching Score
- Matching Explainability
- Matching Configuration
- Snapshot ข้อมูลที่ใช้ตอน Match
- Unit / Integration / Simulation Tests

## 1.3 Out of Scope

- การรับประกันผลแพ้ชนะ
- การทำนาย MMR จริงของ Riot
- การแก้ไขหรือควบคุม Matchmaking ภายในเกม VALORANT
- การสร้าง Riot Party Code หรือ Invite Link อัตโนมัติ หากไม่มี API ที่ได้รับอนุญาตรองรับ
- การเปลี่ยน Rank หรือ RR ของผู้เล่น
- การรับประกันว่า Riot จะอนุญาตให้ทีมที่ระบบสร้างเข้า Competitive ได้ หากข้อมูลกฎหรือ Rank ไม่ครบถ้วน

---

# 2. หลักการออกแบบ Smart Matching

ต้องแยกการทำงานออกเป็น 2 ระบบที่ไม่ควรรวมเป็นคะแนนเดียวกัน

## 2.1 Matching Score

ใช้ประเมินคุณภาพและความเหมาะสมของผู้เล่นเมื่อรวมทีม เช่น:

- Rank Similarity
- Skill Similarity
- Role Fit

คะแนนนี้ใช้จัดอันดับ Candidate Teams เท่านั้น ไม่ใช่ข้อยืนยันว่าทีมเข้า Competitive ได้

## 2.2 Competitive Compatibility Checker

ใช้ตรวจเงื่อนไขการเข้า Competitive ตามกฎ Riot ที่ระบบบันทึกไว้ เช่น:

- Rank ของสมาชิกแต่ละคน
- ข้อจำกัดการเล่นร่วมกันตาม Rank
- ข้อยกเว้นหรือเงื่อนไขเฉพาะของระบบ Party
- กฎที่มีผลตามช่วงเวลาและภูมิภาค หากเกี่ยวข้อง

ผลลัพธ์ต้องเป็นสถานะที่ชัดเจน:

| Status | ความหมาย |
|---|---|
| `COMPATIBLE` | ข้อมูลครบและผ่านกฎที่ตั้งค่าไว้ |
| `INCOMPATIBLE` | พบเงื่อนไขที่ไม่ผ่าน |
| `UNKNOWN` | ข้อมูลไม่ครบหรือกฎที่ต้องใช้ยังไม่พร้อม |
| `NEEDS_REVIEW` | ต้องให้ผู้ใช้ตรวจสอบข้อมูลเพิ่มเติม |

**ห้ามใช้ Matching Score เพื่อแทน Competitive Compatibility** และห้ามแสดงสถานะ Compatible หากระบบยังไม่มีข้อมูลเพียงพอที่จะตรวจสอบ

## 2.3 หลักการสำคัญ

- ห้ามเรียก Skill Score ว่า Riot MMR
- Rank และ RR ต้องมีแหล่งที่มาและเวลาที่อัปเดต
- ข้อมูลที่ไม่ทราบต้องไม่ถูกตีความว่าเป็นค่าปกติ
- Role เป็น Preference ไม่ใช่ข้อจำกัดตายตัวตลอดเวลา
- ห้ามแยกสมาชิก Party เดิม
- ห้ามสร้าง Match เกิน 5 คน
- Competitive Compatibility เป็น Hard Constraint เมื่อผู้ใช้เลือกโหมดที่ต้องการทีมซึ่งเข้า Competitive ได้
- การผ่อนปรนต้องไม่ทำให้กฎ Competitive ของ Riot ถูกละเมิด

---

# 3. Data Inputs

ระบบจะใช้ข้อมูลจาก Phase 1–3 และข้อมูลเพิ่มเติมที่ต้องจัดเก็บ

## 3.1 Rank Data

ข้อมูลต่อผู้เล่น:

| Field | รายละเอียด |
|---|---|
| current_rank | Rank ปัจจุบัน |
| current_rr | RR ปัจจุบัน หากมี |
| rank_tier | ค่าตัวเลขสำหรับจัดลำดับ Rank |
| rank_source | แหล่งที่มาของข้อมูล |
| verified_at | เวลาที่ตรวจสอบหรือยืนยัน |
| snapshot_at | เวลาที่บันทึก Snapshot |
| verification_status | สถานะการยืนยัน |

ตัวอย่าง Rank Tier ต้องกำหนดเป็น Mapping กลางในระบบ ห้ามใช้การเรียงชื่อ Rank แบบ String เพื่อคำนวณ

กรณีไม่มี Public API ที่ได้รับอนุญาตให้ดึง Rank/RR:
- ให้ผู้ใช้กรอก Rank และ RR ด้วยตนเอง
- บันทึกว่าเป็น `SELF_REPORTED`
- ให้ผู้ใช้ยืนยันหรืออัปเดตเมื่อ Rank เปลี่ยน
- อาจใช้หลักฐานหรือการตรวจสอบเพิ่มเติมในอนาคต
- ห้ามแสดงข้อมูลที่ผู้ใช้กรอกเองว่าเป็นข้อมูลที่ Riot Verified

## 3.2 Skill Statistics

ข้อมูลที่นำมาประกอบการประเมิน:

- Kills
- Deaths
- Assists
- K/D
- KAD
- Win Rate
- Headshot Percentage
- ACS
- จำนวน Competitive Matches ที่ใช้คำนวณ
- ช่วงเวลาของข้อมูล
- แหล่งที่มาของข้อมูล

ควรใช้ค่าเฉลี่ยแบบมีจำนวนแมตช์รองรับ ไม่ควรใช้ค่าเฉลี่ยจากแมตช์จำนวนน้อยเป็นตัวแทนฝีมือระยะยาว

## 3.3 Agent / Map / Role Preferences

ข้อมูลที่ควรจัดเก็บ:

- Main Role
- Secondary Roles
- Main Agents
- Preferred Agents
- Preferred Maps (ถ้ามีข้อมูล)
- จำนวนเกมที่เล่นแต่ละ Role
- จำนวนเกมที่เล่นแต่ละ Agent

ข้อมูล Preference ใช้เพิ่มคุณภาพการจัดทีม ไม่ควรทำให้ผู้เล่นถูกตัดออกจาก Queue อย่างถาวร

## 3.4 Data Freshness

กำหนดอายุข้อมูลแต่ละประเภทแยกกัน เช่น:

| Data | Freshness Policy |
|---|---|
| Rank / RR | ตั้งค่าอายุข้อมูลได้ |
| Match Statistics | ใช้ Snapshot ตามช่วงเวลาที่กำหนด |
| Role Preferences | ใช้ค่าล่าสุดจาก Profile |
| Agent Preferences | ใช้ค่าล่าสุดจาก Profile |

เมื่อข้อมูลเก่าเกิน Policy:
- ลด Confidence
- ขอให้ผู้ใช้อัปเดต
- หรือจัดสถานะเป็น `UNKNOWN` สำหรับการตรวจสอบที่ต้องใช้ข้อมูลปัจจุบัน

อย่ากำหนดอายุข้อมูลแบบตายตัวในโค้ด ให้ปรับได้จาก System Configuration

---

# 4. Skill Score Design

## 4.1 วัตถุประสงค์

Skill Score คือคะแนนประเมินฝีมือภายใน VALORANT Team Finder เพื่อใช้เปรียบเทียบผู้เล่นในระบบเท่านั้น ไม่ใช่ Riot MMR และไม่สามารถใช้แทนค่า Hidden MMR ของเกมได้

## 4.2 แนวทาง Feature

เริ่มต้นจาก Feature ที่ผู้ใช้ระบุ:

- K/D
- KAD
- Win Rate
- Headshot %
- ACS
- Match Count
- Rank Tier

ไม่ควรนำตัวเลขดิบทุกตัวมาบวกกัน เพราะแต่ละ Metric มี Scale ต่างกัน

## 4.3 Normalization

ก่อนคำนวณต้องแปลง Metric ให้อยู่ใน Scale ที่เปรียบเทียบกันได้ เช่น 0–100

แนวทางที่แนะนำ:
- กำหนดช่วงอ้างอิงจากข้อมูลจริงของระบบ
- ใช้ Percentile หรือ Robust Scaling เพื่อลดผลกระทบจาก Outlier
- จำกัดค่าที่สูงหรือต่ำผิดปกติ
- กำหนด Minimum Match Count
- หากข้อมูลไม่ครบ ให้คำนวณ Confidence แยกจาก Score

ไม่ควรกำหนดค่า Min/Max จากการคาดเดาโดยไม่มีข้อมูลจริง

## 4.4 ตัวอย่าง Weight เริ่มต้น

น้ำหนักต่อไปนี้เป็นเพียง Configuration เริ่มต้นสำหรับทดสอบ ไม่ใช่ค่าที่พิสูจน์แล้วว่าดีที่สุด:

| Metric | Weight |
|---|---:|
| ACS | 30% |
| KAD | 20% |
| Win Rate | 20% |
| Headshot % | 10% |
| K/D | 10% |
| Rank Signal | 10% |
| **Total** | **100%** |

ข้อควรระวัง:
- K/D และ KAD มีความสัมพันธ์กัน อาจทำให้ให้น้ำหนักกับข้อมูลการฆ่ามากเกินไป
- Win Rate ได้รับผลจากคุณภาพทีมและจำนวนแมตช์
- Headshot % ไม่ได้สะท้อนฝีมือทั้งหมด
- ACS แตกต่างกันได้ตาม Role และ Agent
- Rank Signal อาจซ้ำซ้อนกับ Rank Compatibility จึงต้องทดสอบว่าควรอยู่ใน Skill Score หรือแยกออก

แนะนำให้เก็บ Weight ไว้ใน `matching_configurations` และสามารถปรับได้โดยไม่ต้องแก้โค้ด

## 4.5 Confidence Score

แยกความมั่นใจของข้อมูลออกจาก Skill Score

ตัวอย่างปัจจัย:
- จำนวน Match ที่ใช้คำนวณ
- ความใหม่ของข้อมูล
- แหล่งที่มาของข้อมูล
- จำนวน Metric ที่มีข้อมูลครบ

ตัวอย่างผลลัพธ์:

```json
{
  "skillScore": 72.5,
  "confidence": 0.84,
  "sampleMatches": 48,
  "dataSource": "USER_PROVIDED"
}
```

ตัวเลขนี้เป็นตัวอย่างโครงสร้าง ไม่ใช่ผลการคำนวณจากผู้เล่นจริง

---

# 5. Rank Compatibility

## 5.1 วัตถุประสงค์

ประเมินความใกล้เคียงของ Rank ภายในทีม โดยพิจารณา Rank Tier และ RR เมื่อมีข้อมูล

## 5.2 Rank Distance

กำหนด Rank เป็นลำดับตัวเลขกลาง เช่น `rank_tier` แล้วคำนวณความต่างระหว่างผู้เล่น

ตัวอย่าง:

```text
rankDistance(A, B) = abs(A.rankTier - B.rankTier)
```

สำหรับทีม 5 คน สามารถคำนวณ:
- Average Pairwise Rank Distance
- Maximum Pairwise Rank Distance
- Rank Tier Range

ไม่ควรใช้เพียงค่าเฉลี่ย Rank เพราะอาจซ่อนผู้เล่นที่มี Rank แตกต่างจากสมาชิกคนอื่นมาก

## 5.3 RR

RR ใช้เป็นข้อมูลเสริมภายใน Tier เดียวกันหรือใช้แสดงความใกล้เคียงเพิ่มเติมตาม Policy

ข้อควรระวัง:
- RR ไม่ได้มีความหมายเหมือนกันทุก Rank Tier
- อย่านำ RR ของคนละ Tier มาเทียบเป็นคะแนนตรง ๆ โดยไม่กำหนด Model
- หากไม่มี RR ให้คำนวณ Rank Compatibility จาก Tier เท่าที่มี และลด Confidence

## 5.4 Rank Compatibility Score

แนวทางการคำนวณ:

1. คำนวณ Pairwise Rank Distance ระหว่างสมาชิกทุกคู่
2. คำนวณ Average Distance
3. คำนวณ Maximum Distance
4. แปลงผลเป็น Score ตาม Threshold ที่กำหนดใน Configuration
5. เก็บค่าที่ใช้คำนวณลง Match Snapshot

ตัวอย่างสูตรเชิงแนวคิด:

```text
rankScore =
    100 - normalizedAverageRankDistance
```

ต้องกำหนด Normalization และ Threshold จากการทดสอบจริง ไม่ควร Hardcode ค่าโดยไม่มีข้อมูลสนับสนุน

---

# 6. Role Matching

## 6.1 Default Role Composition

ค่าเริ่มต้นของทีม 5 คน:

| Role | จำนวน |
|---|---:|
| Duelist | 2 |
| Controller | 1 |
| Initiator | 1 |
| Sentinel | 1 |
| **Total** | **5** |

ผู้ใช้สามารถปรับจำนวน Role ที่ต้องการได้ แต่ผลรวมต้องเท่ากับ 5

## 6.2 Player Role Preference

ผู้เล่นแต่ละคนควรมี:
- Main Role
- Secondary Role อย่างน้อย 0–หลายรายการ
- Role Priority
- Role Experience หรือจำนวนเกมที่เล่น Role นั้น

ไม่ควรใช้ Main Role อย่างเดียว เพราะผู้เล่นอาจเล่นได้หลาย Role

## 6.3 Role Assignment

ระบบต้องหาวิธี Assign ผู้เล่น 5 คนลงใน Role Slots ตาม Composition ที่กำหนด

ตัวอย่าง:
- ผู้เล่น A: Duelist / Initiator
- ผู้เล่น B: Duelist
- ผู้เล่น C: Controller / Sentinel
- ผู้เล่น D: Initiator
- ผู้เล่น E: Sentinel / Controller

ระบบต้องประเมิน Assignment ที่ทำให้ผู้เล่นได้เล่น Role ที่ต้องการมากที่สุด โดยไม่กำหนดว่าผู้เล่นคนหนึ่งต้องอยู่ Role เดียวตลอดไป

## 6.4 Role Fit Score

แนวทางคะแนน:
- Main Role ตรงกับ Slot: คะแนนสูงสุด
- Secondary Role ตรงกับ Slot: คะแนนรองลงมา
- ไม่มี Preference ตรง: คะแนนต่ำหรือเป็น Neutral ตาม Policy
- ไม่สามารถ Assign Role ได้: ไม่ผ่าน Role Composition ใน Strict Stage แต่สามารถผ่อนปรนใน Stage ที่อนุญาต

ควรใช้ Optimization หรือการลอง Assignment ที่เป็นไปได้สำหรับสมาชิก 5 คน เนื่องจากจำนวนผู้เล่นมีเพียง 5 คน จึงสามารถประเมินการจับคู่ Role Slots ได้โดยไม่ต้องใช้ระบบซับซ้อนมาก

---

# 7. Dynamic Role Relaxation

## 7.1 เป้าหมาย

หากผู้เล่นรอนาน ระบบควรค่อย ๆ ผ่อนปรน Role Preference เพื่อเพิ่มโอกาสในการจับคู่ โดยไม่เปลี่ยนกฎ Competitive Compatibility

## 7.2 ตัวอย่าง Relaxation Stages

ตารางนี้เป็นค่าเริ่มต้นสำหรับทดสอบ สามารถปรับได้จาก Configuration:

| เวลารอ | Stage | เงื่อนไข Role |
|---|---|---|
| 0–30 วินาที | `STRICT` | พยายามให้ตรง Main Role และ Composition |
| 30–60 วินาที | `FLEXIBLE` | ยอมรับ Secondary Role |
| 60–90 วินาที | `EXPANDED` | ยอมรับ Role ที่ผู้เล่นระบุว่าสามารถเล่นได้ |
| 90–120 วินาที | `ROLE_RELAXED` | ลดความสำคัญของ Role Fit |
| 120 วินาทีขึ้นไป | `OPEN` | ไม่ใช้ Role เป็น Hard Constraint |

**สำคัญ:** การผ่อนปรน Role ไม่ได้หมายความว่าระบบต้องละทิ้ง Role Score ทั้งหมด อาจยังใช้เป็น Soft Preference เพื่อจัดอันดับทีมได้

## 7.3 Relaxation Policy

- เวลารอต้องนับจาก `queue.created_at`
- ทุก Queue Unit ในทีมอาจมีเวลารอไม่เท่ากัน
- ให้ใช้นโยบายที่เป็นธรรม เช่น ประเมินจากเวลารอของ Queue Unit ที่รอนานที่สุดหรือใช้ค่าเฉลี่ยตาม Policy
- บันทึก Stage ที่ใช้ตอน Match
- ห้ามเปลี่ยน Preference ของผู้เล่นใน Profile โดยอัตโนมัติ
- ห้ามผ่อนปรน Competitive Compatibility
- ห้ามผ่อนปรนจำนวนสมาชิกให้เกินหรือน้อยกว่า 5 คน

---

# 8. Matching Score

## 8.1 คะแนนรวม

ตัวอย่าง Weight เริ่มต้น:

| Component | Weight |
|---|---:|
| Rank Compatibility | 40% |
| Skill Similarity | 35% |
| Role Fit | 25% |
| **Total** | **100%** |

เป็นค่าเริ่มต้นเพื่อทดสอบเท่านั้น ควรปรับจากผล Simulation และ Feedback ไม่ใช่ถือเป็นค่าที่เหมาะสมที่สุดโดยอัตโนมัติ

## 8.2 สูตรแนวคิด

```text
matchingScore =
    (rankScore * rankWeight) +
    (skillScore * skillWeight) +
    (roleScore * roleWeight)
```

โดย Weight รวมกันต้องเท่ากับ 1.0

หากข้อมูลบางส่วนไม่มี:
- ห้ามแทนค่าที่หายไปด้วย 0 โดยอัตโนมัติ
- Normalize Weight ใหม่เฉพาะ Component ที่มีข้อมูล
- เก็บ `score_confidence` และ `missing_components`
- หากข้อมูลที่จำเป็นต่อ Hard Constraint ขาดหาย ให้ใช้ Compatibility Status เป็น `UNKNOWN`

## 8.3 Skill Similarity

อย่าใช้ Skill Score เฉลี่ยของทีมอย่างเดียว เพราะอาจได้ทีมที่มีผู้เล่นเก่งมากหนึ่งคนและผู้เล่นอ่อนมากหลายคน

ควรพิจารณา:
- ค่าเฉลี่ย Skill Score
- Standard Deviation หรือการกระจายคะแนน
- Maximum Difference
- ความสมดุลระหว่างผู้เล่น

ตัวอย่างแนวคิด:

```text
skillSimilarity =
    100 - normalizedSkillSpread
```

การ Normalize ต้องกำหนดจากการกระจายของข้อมูลจริง

## 8.4 Candidate Team Ranking

เมื่อมีหลาย Combination ที่ผ่าน Hard Constraints:
1. คำนวณ Competitive Compatibility
2. ตัด Combination ที่ `INCOMPATIBLE`
3. จัดสถานะ `UNKNOWN` ตาม Queue Policy และโหมดที่ผู้ใช้เลือก
4. คำนวณ Matching Score
5. ใช้ Queue Wait Time เป็น Tie-breaker หรือ Fairness Factor
6. เลือก Combination ที่เหมาะสมที่สุด
7. สร้าง Match ด้วย Transaction ตาม Phase 3

หากผู้ใช้เลือกโหมดที่ต้องการเข้า Competitive ได้แน่นอน ระบบต้องไม่ Match ทีมที่เป็น `UNKNOWN` หรือ `INCOMPATIBLE`

---

# 9. Competitive Compatibility Checker

## 9.1 วัตถุประสงค์

ตรวจสอบกฎการเข้า Competitive โดยแยกจาก Matching Score

ระบบต้องใช้ Rule Set ที่อ้างอิงข้อมูลกฎ Riot ที่เป็นปัจจุบันและได้รับการตรวจสอบแล้ว ห้ามเขียนกฎ Rank แบบคาดเดาลงใน Matching Algorithm

## 9.2 Rule Configuration

สร้างตารางเก็บ Rule Set:

| Field | Description |
|---|---|
| id | UUID |
| rule_version | Version ของกฎ |
| region | ภูมิภาค หากกฎแตกต่างกัน |
| effective_from | วันที่เริ่มใช้ |
| effective_until | วันที่สิ้นสุด |
| rules_json | รายละเอียดกฎ |
| source_url | แหล่งอ้างอิง |
| verified_at | วันที่ตรวจสอบ |
| is_active | สถานะใช้งาน |

Rule Set ต้อง:
- มี Version
- ระบุช่วงเวลาที่มีผล
- มีแหล่งอ้างอิง
- ผ่านการตรวจสอบก่อนเปิดใช้
- สามารถ Rollback ไป Version ก่อนหน้าได้

## 9.3 Input

- Rank ของสมาชิกทั้ง 5 คน
- Region / Queue Context หากเกี่ยวข้อง
- Party Composition
- Rule Version ที่ Active
- เวลาที่ตรวจสอบ

## 9.4 Output

```json
{
  "status": "COMPATIBLE",
  "ruleVersion": "configured-rule-version",
  "checkedAt": "2026-12-06T00:00:00Z",
  "reasons": [],
  "missingData": []
}
```

ตัวอย่างกรณีไม่ผ่าน:

```json
{
  "status": "INCOMPATIBLE",
  "ruleVersion": "configured-rule-version",
  "reasons": [
    {
      "code": "RANK_RESTRICTION",
      "message": "Team composition does not satisfy the active Competitive rules."
    }
  ],
  "missingData": []
}
```

ตัวอย่างกรณีข้อมูลไม่ครบ:

```json
{
  "status": "UNKNOWN",
  "reasons": [],
  "missingData": ["rank_snapshot"]
}
```

ตัวอย่างเป็นโครงสร้าง Response ไม่ใช่การระบุว่ากฎ Rank ใดใช้ได้จริงในปัจจุบัน

## 9.5 UX

- `COMPATIBLE`: แสดงว่าผ่านการตรวจสอบตาม Rule Version ที่ระบบใช้อยู่
- `INCOMPATIBLE`: แสดงเหตุผลที่อ่านเข้าใจได้ และไม่ให้ Match ในโหมด Competitive-safe
- `UNKNOWN`: แจ้งให้ผู้ใช้ยืนยันหรืออัปเดตข้อมูล
- `NEEDS_REVIEW`: แจ้งว่าต้องตรวจสอบเพิ่มเติม

อย่าแสดงคำว่า “เข้า Competitive ได้แน่นอน” หากระบบไม่สามารถยืนยันข้อมูลที่จำเป็นได้ครบ

---

# 10. Matching Pipeline

ลำดับการทำงานที่แนะนำ:

```text
Queue Units
    |
    v
Load Player & Party Snapshots
    |
    v
Validate Queue Integrity
    |
    v
Build Candidate Combinations (Exactly 5)
    |
    v
Competitive Compatibility Checker
    |
    v
Rank Compatibility
    |
    v
Skill Similarity
    |
    v
Role Assignment & Role Relaxation
    |
    v
Calculate Matching Score
    |
    v
Apply Queue Fairness / Tie-breaker
    |
    v
Select Best Candidate Team
    |
    v
Atomic Match Creation (Phase 3)
    |
    v
Realtime MATCH_FOUND
```

ข้อกำหนด:
- Party Queue Unit ต้องถูกเลือกทั้งกลุ่ม
- Combination ต้องมีสมาชิก 5 คนพอดี
- ห้ามสมาชิกซ้ำ
- Hard Constraint ต้องผ่านก่อนคำนวณ Ranking
- Role Relaxation มีผลเฉพาะ Role Preference
- Match Creation ต้องใช้ Transaction และ Lock ตาม Phase 3

---

# 11. Database Schema — Supabase PostgreSQL

Schema นี้เป็นส่วนเพิ่มเติมจาก Phase 1–3 ควรตรวจชื่อ Table และ Foreign Key จริงก่อนสร้าง Migration

## 11.1 `player_skill_snapshots`

| Column | Type | Description |
|---|---|---|
| id | UUID | PK |
| user_id | UUID | FK User |
| kills_avg | NUMERIC | ค่าเฉลี่ย Kills |
| deaths_avg | NUMERIC | ค่าเฉลี่ย Deaths |
| assists_avg | NUMERIC | ค่าเฉลี่ย Assists |
| kd_ratio | NUMERIC | K/D |
| kad_ratio | NUMERIC | KAD |
| win_rate | NUMERIC | Win Rate |
| headshot_rate | NUMERIC | Headshot % |
| acs | NUMERIC | Average Combat Score |
| match_count | INTEGER | จำนวน Match ที่ใช้คำนวณ |
| period_start | TIMESTAMPTZ | ช่วงข้อมูลเริ่มต้น |
| period_end | TIMESTAMPTZ | ช่วงข้อมูลสิ้นสุด |
| data_source | TEXT | แหล่งข้อมูล |
| verified_at | TIMESTAMPTZ | เวลาตรวจสอบ |
| created_at | TIMESTAMPTZ | เวลาสร้าง |

ต้องกำหนด Check Constraints ให้ Metric ไม่ติดลบ และกำหนดหน่วยของ Rate ให้ชัดเจน เช่น 0–1 หรือ 0–100 โดยใช้รูปแบบเดียวกันทั้งระบบ

## 11.2 `player_skill_scores`

| Column | Type | Description |
|---|---|---|
| id | UUID | PK |
| user_id | UUID | FK User |
| skill_score | NUMERIC | คะแนนภายในระบบ |
| confidence_score | NUMERIC | ความมั่นใจ 0–1 |
| scoring_version | TEXT | Version ของสูตร |
| source_snapshot_id | UUID | FK Skill Snapshot |
| calculated_at | TIMESTAMPTZ | เวลาคำนวณ |

เก็บประวัติ Score เป็น Snapshot เพื่อให้ย้อนตรวจได้ว่า Match ใช้คะแนน Version ใด

## 11.3 `matching_configurations`

| Column | Type | Description |
|---|---|---|
| id | UUID | PK |
| config_key | TEXT | Unique |
| version | INTEGER | Version |
| config_json | JSONB | Weight, Threshold, Relaxation |
| is_active | BOOLEAN | ใช้งานหรือไม่ |
| created_by | UUID | ผู้สร้าง |
| created_at | TIMESTAMPTZ | เวลาสร้าง |

ตัวอย่าง Config:

```json
{
  "weights": {
    "rank": 0.40,
    "skill": 0.35,
    "role": 0.25
  },
  "roleRelaxation": [
    {"afterSeconds": 0, "stage": "STRICT"},
    {"afterSeconds": 30, "stage": "FLEXIBLE"},
    {"afterSeconds": 60, "stage": "EXPANDED"},
    {"afterSeconds": 90, "stage": "ROLE_RELAXED"},
    {"afterSeconds": 120, "stage": "OPEN"}
  ],
  "requireCompetitiveCompatibility": true
}
```

## 11.4 `competitive_rule_sets`

| Column | Type | Description |
|---|---|---|
| id | UUID | PK |
| rule_version | TEXT | Version |
| region | TEXT | Region / Context |
| rules_json | JSONB | กฎที่ผ่านการตรวจสอบ |
| source_url | TEXT | แหล่งอ้างอิง |
| verified_at | TIMESTAMPTZ | เวลาตรวจสอบ |
| effective_from | TIMESTAMPTZ | เริ่มมีผล |
| effective_until | TIMESTAMPTZ | สิ้นสุด |
| is_active | BOOLEAN | สถานะ |

## 11.5 `match_quality_snapshots`

เก็บข้อมูลที่ใช้ตัดสินใจใน Match แต่ละรายการ:

| Column | Type | Description |
|---|---|---|
| id | UUID | PK |
| match_id | UUID | FK Match |
| matching_config_id | UUID | Config Version |
| competitive_rule_set_id | UUID | Rule Version |
| rank_score | NUMERIC | Rank Compatibility |
| skill_score | NUMERIC | Skill Similarity |
| role_score | NUMERIC | Role Fit |
| total_score | NUMERIC | Matching Score |
| score_confidence | NUMERIC | Confidence |
| role_relaxation_stage | TEXT | Stage ที่ใช้ |
| compatibility_status | TEXT | Checker Result |
| explanation_json | JSONB | เหตุผลที่เลือก |
| input_snapshot_json | JSONB | Snapshot ที่จำเป็น |
| created_at | TIMESTAMPTZ | เวลาสร้าง |

ควรจำกัดข้อมูลใน Snapshot ให้เก็บเฉพาะข้อมูลที่จำเป็นต่อการตรวจสอบการตัดสินใจ หลีกเลี่ยงการเก็บข้อมูลส่วนตัวเกินความจำเป็น

## 11.6 Indexes

พิจารณาสร้าง Index สำหรับ:
- `player_skill_snapshots(user_id, created_at DESC)`
- `player_skill_scores(user_id, calculated_at DESC)`
- `matching_queue(status, created_at)`
- `matching_configurations(config_key, is_active)`
- `competitive_rule_sets(is_active, effective_from)`
- `match_quality_snapshots(match_id)`

การสร้าง Index จริงต้องตรวจ Query Plan และรูปแบบการ Query ของระบบ

---

# 12. API Design

ทุก Endpoint ต้องตรวจ Authentication และ Authorization ฝั่ง Server

## 12.1 Player Skill

- `GET /api/profile/skill`
  - ดึง Skill Score และ Confidence
- `GET /api/profile/skill/history`
  - ดูประวัติ Skill Score
- `POST /api/profile/skill/recalculate`
  - คำนวณใหม่ โดยจำกัดสิทธิ์และ Rate Limit

## 12.2 Matching Configuration

- `GET /api/matching/config`
  - ดึง Config ที่เปิดใช้งาน เฉพาะข้อมูลที่อนุญาตให้ Client เห็น
- `GET /api/matching/compatibility`
  - ตรวจ Compatibility ของ Party/Team ก่อนเข้าคิว หากมีข้อมูลครบ
- `GET /api/matching/preview`
  - แสดงภาพรวม Preference และข้อมูลที่ต้องแก้ไขก่อนเข้าคิว

การแก้ไข Configuration ต้องเป็น Admin-only และต้องสร้าง Version ใหม่ ไม่แก้ทับ Version ที่ Match เก่าใช้อยู่

## 12.3 Matching Worker

Worker ควรเรียก Service ภายใน ไม่เปิด Endpoint สาธารณะที่อนุญาตให้ Client สั่งสร้าง Match โดยตรง

งานของ Worker:
- Load Candidate Queue Units
- Build Candidate Teams
- Run Compatibility Checker
- Calculate Scores
- Apply Relaxation
- Select Candidate
- Call Atomic Match Creation จาก Phase 3

---

# 13. Fairness และ Queue Management

การเลือกทีมที่มี Score สูงสุดอย่างเดียวอาจทำให้ผู้เล่นบางคนรอนานเกินไป

จึงควรมี Fairness Policy:

- ให้ความสำคัญกับ Queue ที่รอนาน
- จำกัดไม่ให้ Queue เดิมถูกข้ามซ้ำโดยไม่มีเหตุผล
- ใช้เวลารอเป็น Tie-breaker
- ไม่ให้ Party ขนาดใหญ่ได้เปรียบหรือเสียเปรียบโดยไม่มี Policy ชัดเจน
- เก็บเหตุผลที่ Candidate Combination ถูกปฏิเสธ
- Monitor Average Queue Time และ Maximum Queue Time

ตัวอย่าง Fairness Strategy:
1. กรอง Candidate ที่ผ่าน Hard Constraints
2. คำนวณ Matching Score
3. หาก Score ใกล้กันในช่วง Tolerance ที่ตั้งค่าไว้ ให้เลือกทีมที่มี Queue Wait Time สูงกว่า
4. บันทึกผลการเลือกและ Candidate ที่ถูกข้าม

ค่า Tolerance ต้องมาจาก Configuration และผล Simulation

---

# 14. Explainability — อธิบายเหตุผลการ Match

หลังจับคู่สำเร็จควรเก็บและแสดงเหตุผลแบบสรุป เช่น:

```json
{
  "summary": "The team was selected based on compatible ranks, balanced skill scores, and flexible role coverage.",
  "components": {
    "rank": {
      "score": 86,
      "label": "Good rank similarity"
    },
    "skill": {
      "score": 79,
      "label": "Balanced estimated skill"
    },
    "role": {
      "score": 90,
      "label": "Role composition covered"
    }
  },
  "roleRelaxationStage": "FLEXIBLE",
  "competitiveCompatibility": "COMPATIBLE"
}
```

ข้อกำหนด:
- แสดงเฉพาะข้อมูลที่ผู้เล่นมีสิทธิ์เห็น
- ไม่เปิดเผยข้อมูลส่วนตัวหรือ Metric ละเอียดของสมาชิกคนอื่นโดยไม่จำเป็น
- อธิบายว่า Skill Score เป็นค่าประเมินภายในระบบ
- ไม่สื่อว่าคะแนนนี้คือ Riot MMR
- แสดง Stage ที่ผ่อนปรน Role เพื่อให้ผู้ใช้เข้าใจผลการ Match

---

# 15. Admin Dashboard / Monitoring

ควรมีหน้าสำหรับผู้ดูแลระบบเพื่อตรวจสอบ:

- จำนวน Queue Units ที่ Waiting
- จำนวนผู้เล่นที่รอ
- Average / P50 / P95 Queue Time
- จำนวน Match ที่สร้างสำเร็จ
- จำนวน Candidate ที่ถูกปฏิเสธตามเหตุผล
- สัดส่วน Compatibility: Compatible / Incompatible / Unknown
- การกระจาย Matching Score
- การกระจาย Role Relaxation Stage
- Worker Error และ Retry
- ข้อมูล Rank/Skill ที่เก่าเกิน Policy

ห้ามแสดง Invite Secret ใน Dashboard หรือ Logs

---

# 16. Testing Strategy

## 16.1 Unit Tests

- Rank Tier Mapping
- Rank Distance
- RR Evaluation
- Metric Normalization
- Skill Score
- Confidence Score
- Skill Similarity
- Role Assignment
- Role Fit Score
- Role Relaxation Stage
- Competitive Rule Evaluation
- Matching Score Weight Normalization

## 16.2 Integration Tests

- Solo + Solo + Party รวมครบ 5
- Party 2 + Party 3
- Party 4 + Solo 1
- Candidate ที่ Rank ไม่ผ่าน Rule Set
- Candidate ที่ Rank ไม่ครบ
- Skill Snapshot หมดอายุ
- Role Preference ไม่ครบ
- Role Relaxation เปลี่ยนตามเวลารอ
- Configuration Version เปลี่ยนระหว่าง Queue
- Worker หลายตัวทำงานพร้อมกัน
- Match Snapshot บันทึก Config และ Rule Version ถูกต้อง

## 16.3 Simulation Tests

ก่อนเปิดใช้จริง ให้สร้าง Dataset จำลองเพื่อทดสอบ:
- ผู้เล่น Rank กระจายหลายระดับ
- Skill Score สูง/ต่ำและมี Outlier
- ผู้เล่นที่มี Main Role ซ้ำกันจำนวนมาก
- Party ขนาด 2–5
- Queue ที่มีเวลารอแตกต่างกัน
- ข้อมูล Rank/Skill ไม่ครบ
- ช่วงเวลาที่มีผู้เล่นเข้าคิวน้อยและมาก

Metric ที่ควรวัด:
- Average Queue Time
- P50 / P95 Queue Time
- Match Success Rate
- Average Rank Distance
- Skill Spread
- Role Fit
- Compatibility Failure Rate
- Percentage of Matches at each Relaxation Stage

อย่าปรับ Weight จากตัวอย่างไม่กี่ทีม ให้ใช้ข้อมูล Simulation และ Feedback ที่เพียงพอ

---

# 17. Acceptance Criteria

Phase 4 ถือว่าผ่านเมื่อ:

- [ ] ระบบคำนวณ Rank Compatibility ได้
- [ ] ระบบรองรับ Rank Snapshot และ RR เมื่อมีข้อมูล
- [ ] ระบบแยกข้อมูล Verified และ Self-reported
- [ ] ระบบคำนวณ Skill Score ภายในแพลตฟอร์มได้
- [ ] ระบบมี Confidence Score และรองรับข้อมูลไม่ครบ
- [ ] ระบบคำนวณ Skill Similarity ของ Candidate Team ได้
- [ ] ระบบ Assign ผู้เล่นลง Role Composition ได้
- [ ] ผู้ใช้กำหนด Role Composition รวม 5 ได้
- [ ] ระบบรองรับ Main Role และ Secondary Role
- [ ] ระบบ Dynamic Role Relaxation ทำงานตามเวลารอ
- [ ] Role Relaxation ไม่ทำให้ Competitive Rules ถูกละเมิด
- [ ] Competitive Compatibility Checker แยกจาก Matching Score
- [ ] Rule Set มี Version, Source และวันที่มีผล
- [ ] สถานะ UNKNOWN ไม่ถูกตีความว่า COMPATIBLE
- [ ] ระบบเลือก Candidate Team ด้วย Matching Score
- [ ] ระบบมี Fairness Policy สำหรับ Queue ที่รอนาน
- [ ] Match เก็บ Snapshot ของ Config และข้อมูลที่ใช้ตัดสินใจ
- [ ] ระบบอธิบายเหตุผลการ Match ได้
- [ ] Unit, Integration และ Simulation Tests ผ่าน
- [ ] ไม่มีการแสดง Skill Score ว่าเป็น Riot MMR

---

# 18. Implementation Plan

## Step 1 — Data Audit

- ตรวจข้อมูล Rank / RR จาก Phase 1
- ตรวจ Role Preferences
- ตรวจ Player Statistics
- ตรวจ Party Role Composition
- ระบุข้อมูลที่ไม่มีแหล่ง API รองรับ
- กำหนด Data Freshness Policy

## Step 2 — Skill Scoring

- ออกแบบ Metric Normalization
- สร้าง Skill Snapshot
- สร้าง Skill Score Version
- คำนวณ Confidence
- เขียน Unit Tests
- ทดลองกับ Dataset จำลอง

## Step 3 — Rank Compatibility

- สร้าง Rank Tier Mapping
- สร้าง Rank Distance
- รองรับ RR
- สร้าง Competitive Rule Set
- เขียน Compatibility Checker
- ทดสอบสถานะ Compatible / Incompatible / Unknown

## Step 4 — Role Matching

- สร้าง Role Assignment Algorithm
- รองรับ Main / Secondary Role
- คำนวณ Role Fit
- ทำ Dynamic Role Relaxation
- ทดสอบกรณี Role ซ้ำและข้อมูลไม่ครบ

## Step 5 — Matching Engine Integration

- เชื่อม Rank / Skill / Role Scoring กับ Worker จาก Phase 3
- กรอง Hard Constraints ก่อน
- จัดอันดับ Candidate Teams
- ใช้ Fairness Policy
- บันทึก Match Quality Snapshot
- คง Atomic Match Creation ตาม Phase 3

## Step 6 — UI / Admin / Monitoring

- หน้าแสดง Matching Preferences
- หน้าแสดงข้อมูลที่ต้องอัปเดต
- แสดง Compatibility Result
- แสดง Match Explanation
- Admin Configuration
- Monitoring Dashboard

## Step 7 — Simulation & Release

- ทดสอบ Load
- ทดสอบ Concurrent Workers
- จำลอง Queue หลายรูปแบบ
- ปรับ Weight และ Threshold
- เปิดใช้แบบจำกัดกลุ่ม
- Monitor ผลก่อนเปิดใช้ทั้งหมด

---

# 19. Handoff ไป Phase 5

หลัง Phase 4 เสร็จ สามารถพัฒนาระบบต่อยอดได้ เช่น:

- Match Feedback / Player Rating
- Match History และสถิติการจับคู่
- Report / Block Player
- ระบบลดการจับคู่กับผู้เล่นที่ถูก Block
- Queue Penalty สำหรับ Abuse หรือการยกเลิกซ้ำ หากมี Policy ที่เป็นธรรม
- Match Quality Analytics
- การปรับ Weight จากข้อมูลจริงอย่างมีการควบคุม
- ระบบแจ้งเตือนและสรุปผลหลัง Match

การปรับ Algorithm อัตโนมัติจากข้อมูลจริงต้องมีการตรวจสอบ Bias, Privacy และผลกระทบต่อ Queue Fairness ก่อนใช้งาน

---

# 20. ข้อสรุปการออกแบบ

Phase 4 เปลี่ยนระบบจากการรวมผู้เล่นให้ครบ 5 คน เป็นการเลือกทีมที่มีความเหมาะสมมากขึ้น โดยมีหลักการสำคัญ:

1. **Rank Compatibility:** ประเมินความใกล้เคียงของ Rank โดยใช้ข้อมูลที่มีแหล่งที่มาชัดเจน
2. **Skill Similarity:** ใช้ Skill Score ภายในแพลตฟอร์ม ไม่เรียกว่า Riot MMR
3. **Role Flexibility:** จัด Role ตาม Composition และค่อย ๆ ผ่อนปรนเมื่อรอนาน
4. **Competitive Safety:** ตรวจสอบกฎ Competitive แยกจาก Matching Score และไม่เดากฎที่ยังไม่ได้ยืนยัน
5. **Fairness:** พิจารณาเวลารอเพื่อไม่ให้ผู้เล่นบางกลุ่มถูกข้ามซ้ำ
6. **Traceability:** เก็บ Config Version, Rule Version และ Snapshot เพื่อย้อนตรวจการตัดสินใจได้

เมื่อ Phase 4 ผ่าน Acceptance Criteria ระบบจะมี Smart Matching ที่สามารถประเมิน Rank, Skill และ Role ได้ พร้อมมี Competitive Compatibility Checker และข้อมูลสำหรับพัฒนา Analytics ใน Phase ถัดไป
