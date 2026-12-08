// สารบัญฟังก์ชันในไฟล์นี้
// ตรวจข้อมูลและสิทธิ์
//   hasProfileCoverColumn
// อ่านข้อมูลและเรียก API
//   getMyProfile, getPublicProfile
// บันทึกและเปลี่ยนข้อมูล
//   updateMyProfile, completeOnboarding

// ทำงานและตรวจเงื่อนไขของโปรไฟล์
'use strict';

const { pool } = require('../config/database');

// ตรวจว่าโครงสร้างโปรไฟล์รองรับรูปปกหรือไม่
async function hasProfileCoverColumn() {
    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
    // CRUD: อ่านคอลัมน์ present จากตาราง information_schema.COLUMNS; เงื่อนไข TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'p...
    const [rows] = await pool.execute(
        `SELECT 1 AS present FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'profiles' AND COLUMN_NAME = 'cover_url' LIMIT 1`
    );
    // ส่ง rows.length > 0 กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return rows.length > 0;
}

// โหลดโปรไฟล์ของบัญชีปัจจุบันจากระบบ
async function getMyProfile(userId) {
  // ค่าที่รับมา: userId = รหัสผู้ใช้

    // รอเรียก hasProfileCoverColumn() เพื่อตรวจว่าโครงสร้างโปรไฟล์รองรับรูปปกหรือไม่ แล้วเก็บผลไว้ใน coverSupported
    const coverSupported = await hasProfileCoverColumn();
    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
    // CRUD: อ่านคอลัมน์ userId, username, firstName, lastName, displayName, ava... จากตาราง users, profiles; เงื่อนไข u.id = ? AND u.is_active = 1; ค่า String(userId)
    const [rows] = await pool.execute(
        `SELECT
        CAST(u.id AS CHAR) AS userId,
        u.username,
        p.first_name AS firstName,
        p.last_name AS lastName,
        p.display_name AS displayName,
        p.avatar_url AS avatarUrl,
        ${coverSupported ? 'p.cover_url' : 'NULL'} AS coverUrl,
        ${coverSupported ? '1' : '0'} AS coverSupported,
        p.bio,
        p.status_text AS statusText,
        p.education_type AS educationType,
        p.age,
        p.school_name AS schoolName,
        p.grade_level AS gradeLevel,
        p.university_name AS universityName,
        p.university_year AS universityYear,
        p.contact_visibility AS contactVisibility,
        DATE_FORMAT(
            p.onboarding_completed_at,
            '%Y-%m-%dT%H:%i:%sZ'
        ) AS onboardingCompletedAt
    FROM users AS u
    INNER JOIN profiles AS p
        ON p.user_id = u.id
    WHERE u.id = ?
        AND u.is_active = 1
    LIMIT 1`,
        [String(userId)]
    );

    // ส่ง ค่า rows[0] ถ้าเป็นค่าว่างหรือ false จึงใช้ null กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return rows[0] || null;
}

const PROFILE_COLUMNS = {
    firstName: 'first_name',
    lastName: 'last_name',
    displayName: 'display_name',
    bio: 'bio',
    statusText: 'status_text',
    contactVisibility: 'contact_visibility'
};

// บันทึกข้อมูลโปรไฟล์ของบัญชีปัจจุบัน
async function updateMyProfile(userId, data) {
  // ค่าที่รับมา: userId = รหัสผู้ใช้ / data = ข้อมูลที่จะนำไปใช้

    // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน assignments
    const assignments = [];
    // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน values
    const values = [];

    // อ่าน Object.entries(data) ทีละรายการแล้วทำคำสั่งในลูป
    for (const [key, value] of Object.entries(data)) {
        // ถ้า Object.prototype.hasOwnProperty.call( PROFILE_COLUMNS, key ) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (
            !Object.prototype.hasOwnProperty.call(
                PROFILE_COLUMNS,
                key
            )
        ) {
            // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
            throw new Error('Invalid profile field.');
        }

        // เพิ่ม `${PROFILE_COLUMNS[key]} = ?` ต่อท้ายรายการ assignments
        assignments.push(`${PROFILE_COLUMNS[key]} = ?`);
        // เพิ่ม value ต่อท้ายรายการ values
        values.push(value);
    }

    // ถ้า assignments.length เท่ากับ 0 ให้ทำคำสั่งในเงื่อนไขนี้
    if (assignments.length === 0) {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw new Error('No fields to update.');
    }

    // เพิ่ม String(userId) ต่อท้ายรายการ values
    values.push(String(userId));

    // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
    // CRUD: แก้ไขคอลัมน์โปรไฟล์ตาม assignments โดยกรองด้วย user_id และใช้ค่า values
    await pool.execute(
        `UPDATE profiles
        SET ${assignments.join(', ')}
        WHERE user_id = ?`,
        values
    );

    // ส่ง เรียก getMyProfile() เพื่อโหลดโปรไฟล์ของบัญชีปัจจุบันจากระบบ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return getMyProfile(userId);
}

// โหลดข้อมูลโปรไฟล์ที่เปิดเผยต่อผู้ใช้อื่น
async function getPublicProfile(userId) {
  // ค่าที่รับมา: userId = รหัสผู้ใช้

    // รอเรียก hasProfileCoverColumn() เพื่อตรวจว่าโครงสร้างโปรไฟล์รองรับรูปปกหรือไม่ แล้วเก็บผลไว้ใน coverSupported
    const coverSupported = await hasProfileCoverColumn();
    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
    // CRUD: อ่านคอลัมน์ userId, username, displayName, avatarUrl, coverUrl, bio... จากตาราง users, profiles; เงื่อนไข u.id = ? AND u.is_active = 1; ค่า String(userId)
    const [rows] = await pool.execute(
        `SELECT
        CAST(u.id AS CHAR) AS userId,
        u.username,
        p.display_name AS displayName,
        p.avatar_url AS avatarUrl,
        ${coverSupported ? 'p.cover_url' : 'NULL'} AS coverUrl,
        p.bio,
        p.status_text AS statusText,
        p.education_type AS educationType
    FROM users AS u
    INNER JOIN profiles AS p
        ON p.user_id = u.id
    WHERE u.id = ?
        AND u.is_active = 1
    LIMIT 1`,
        [String(userId)]
    );

    // ส่ง ค่า rows[0] ถ้าเป็นค่าว่างหรือ false จึงใช้ null กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return rows[0] || null;
}

// ส่งข้อมูลเพื่อจบขั้นตอนตั้งค่าบัญชี
async function completeOnboarding(userId, data) {
  // ค่าที่รับมา: userId = รหัสผู้ใช้ / data = ข้อมูลที่จะนำไปใช้

    // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
    // CRUD: แก้ไขตาราง profiles; กำหนด education_type = ?, age = ?, school_name = ?, grade_lev...; กรอง user_id = ?; ค่า data.educationType, data.age, data.schoolName, data.gra...
    await pool.execute(
        `UPDATE profiles
    SET
        education_type = ?,
        age = ?,
        school_name = ?,
        grade_level = ?,
        university_name = ?,
        university_year = ?,
        onboarding_completed_at = COALESCE(
            onboarding_completed_at,
            UTC_TIMESTAMP()
        )
    WHERE user_id = ?`,
        [
            data.educationType,
            data.age,
            data.schoolName,
            data.gradeLevel,
            data.universityName,
            data.universityYear,
            String(userId)
        ]
    );

    // ส่ง เรียก getMyProfile() เพื่อโหลดโปรไฟล์ของบัญชีปัจจุบันจากระบบ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return getMyProfile(userId);
}

module.exports = {
    getMyProfile,
    updateMyProfile,
    getPublicProfile,
    completeOnboarding
};
