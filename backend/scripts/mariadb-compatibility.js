// สารบัญฟังก์ชันในไฟล์นี้
// สถานะ ตัวกรอง และข้อมูลประกอบ
//   parseMariaDbVersion, classifyMariaDbVersion
// ตรวจข้อมูลและสิทธิ์
//   isMariaDbVersion, assertMariaDbVersion

// เตรียมและตรวจฐานข้อมูลสำหรับ mariadb-compatibility
'use strict';

const RUNTIME_VERIFIED_VERSION = '10.11.16';

// แยกเลขเวอร์ชัน MariaDB จากข้อความที่เซิร์ฟเวอร์ส่งมา
function parseMariaDbVersion(value) {
  // ค่าที่รับมา: value = ค่าที่ต้องการตรวจหรือใช้งาน

    // เรียก String() โดยส่ง value || '' แล้วเก็บผลไว้ใน text
    const text = String(value || '');
    // ถ้า /mariadb/i.test(text) เป็นค่าว่างหรือ false ให้ส่ง null กลับไปทันที
    if (!/mariadb/i.test(text)) return null;
    // เรียก text.match() โดยส่ง /^(\d+)\.(\d+)\.(\d+)/ แล้วเก็บผลไว้ใน match
    const match = text.match(/^(\d+)\.(\d+)\.(\d+)/);
    // ถ้า match เป็นค่าว่างหรือ false ให้ส่ง null กลับไปทันที
    if (!match) return null;
    // ส่ง ออบเจ็กต์ที่รวม major, minor, patch, version กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return { major: Number(match[1]), minor: Number(match[2]), patch: Number(match[3]), version: `${match[1]}.${match[2]}.${match[3]}` };
}

// ตรวจว่าข้อมูลเวอร์ชันเป็น MariaDB หรือไม่
function isMariaDbVersion(value) {
  // ค่าที่รับมา: value = ค่าที่ต้องการตรวจหรือใช้งาน

    // This means the server identifies as MariaDB. Actual DDL support is
    // determined by running the checked migration and verifying capabilities.
    // ส่ง เรียก Boolean() โดยส่ง parseMariaDbVersion(value) กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return Boolean(parseMariaDbVersion(value));
}

// จัดกลุ่มเวอร์ชันตามความสามารถที่รองรับ
function classifyMariaDbVersion(value) {
  // ค่าที่รับมา: value = ค่าที่ต้องการตรวจหรือใช้งาน

    // เรียก parseMariaDbVersion() เพื่อแยกเลขเวอร์ชัน MariaDB จากข้อความที่เซิร์ฟเวอร์ส่งมา แล้วเก็บผลไว้ใน parsed
    const parsed = parseMariaDbVersion(value);
    // ถ้า parsed เป็นค่าว่างหรือ false ให้ส่ง { status: 'UNSUPPORTED', version: null } กลับไปทันที
    if (!parsed) return { status: 'UNSUPPORTED', version: null };
    // ส่ง ออบเจ็กต์ที่รวม status, version กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return {
        status: parsed.version === RUNTIME_VERIFIED_VERSION ? 'RUNTIME_VERIFIED' : 'MARIADB_UNVERIFIED',
        version: parsed.version
    };
}

// ตรวจเวอร์ชันฐานข้อมูลก่อนทำงานที่มีข้อกำหนดเฉพาะ
function assertMariaDbVersion(value, operation = 'Migration') {
  // ค่าที่รับมา: value = ค่าที่ต้องการตรวจหรือใช้งาน / operation = ชื่อขั้นตอนที่กำลังทำ

    // เรียก classifyMariaDbVersion() เพื่อจัดกลุ่มเวอร์ชันตามความสามารถที่รองรับ แล้วเก็บผลไว้ใน classification
    const classification = classifyMariaDbVersion(value);
    // ถ้า classification.status เท่ากับ “UNSUPPORTED” ให้ทำคำสั่งในเงื่อนไขนี้
    if (classification.status === 'UNSUPPORTED') {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw new Error(`${operation} requires a MariaDB server; detected ${classification.version || 'unknown database server'}.`);
    }
    // ส่งค่าใน classification กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return classification;
}

module.exports = Object.freeze({
    RUNTIME_VERIFIED_VERSION,
    parseMariaDbVersion,
    isMariaDbVersion,
    classifyMariaDbVersion,
    assertMariaDbVersion
});
