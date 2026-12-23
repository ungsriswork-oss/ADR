# Yommarat ADR Tools

เครื่องมือช่วยประเมินอาการไม่พึงประสงค์จากยา งานพัฒนาระบบยา โรงพยาบาลเจ้าพระยายมราช
(React + Vite, ข้อมูลผู้ป่วยเก็บใน localStorage ของ browser ที่ใช้เท่านั้น)

## คำสั่ง

| คำสั่ง | ใช้ทำอะไร |
| --- | --- |
| `npm install` | ติดตั้ง (ต้องรันใหม่หลังอัปเดตนี้ เพราะ dependencies เปลี่ยน) |
| `npm run dev` | เปิดเครื่องพัฒนา |
| `npm test` | ทดสอบสูตรคะแนน |
| `npm run build` | สร้างไฟล์ขึ้นเว็บ |

## โครงสร้าง

- `src/lib/scoring.js` สูตรคะแนนทั้งหมด ยกเว้นการรวมคะแนน AGEP และ Drug fever ที่อยู่ในหน้าของตัวเอง
- `src/lib/scoring.test.js` test ของสูตร เพิ่มทุกครั้งที่แก้เกณฑ์
- `src/components/` ตารางคะแนน Naranjo / Weissman ที่ใช้ร่วมกัน
- `src/pages/` หน้าของแต่ละเครื่องมือ
- ถ้าแก้เกณฑ์จนคะแนนเปลี่ยน ให้เพิ่ม `SCORING_VERSION` เพื่อให้เคสเก่าขึ้นแถบเตือนให้คำนวณใหม่

## แหล่งอ้างอิงของเกณฑ์

- RUCAM: Danan & Teschke, Int J Mol Sci 2016;17(1):14. doi:10.3390/ijms17010014
- ALDEN: Sassolas et al., Clin Pharmacol Ther 2010. doi:10.1038/clpt.2009.252
- RegiSCAR: Kardaun et al., Br J Dermatol 2007. doi:10.1111/j.1365-2133.2006.07704.x
- AGEP: Optimized criteria, J Am Acad Dermatol. doi:10.1016/j.jaad.2025.12.036
- Pancreatitis: Weissman et al., World J Gastroenterol 2020;26(22):2902
- SAMS-CI: Rosenson et al., Cardiovasc Drugs Ther 2017;31:179-186. doi:10.1007/s10557-017-6723-4
- Drug fever: นิยามจาก Someko et al., Ann Clin Epidemiol 2023;5(4):95-106 น้ำหนักคะแนนและจุดตัดเป็นเกณฑ์ภายใน ยังไม่ผ่านการ validate
