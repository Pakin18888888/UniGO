// สารบัญฟังก์ชันในไฟล์นี้
// ตรวจข้อมูลและสิทธิ์
//   validateProfileUpdate, validateUserId, validateOnboarding, validText

// ตรวจข้อมูลคำขอของโปรไฟล์
'use strict';

const EDITABLE_FIELDS = {
    firstName: { max: 100, required: true },
    lastName: { max: 100, required: true },
    displayName: { max: 100, nullable: true },
    bio: { max: 500, nullable: true },
    statusText: { max: 100, nullable: true },
    contactVisibility: {
        values: ['private', 'followers', 'public']
    }
};

// ตรวจข้อมูลโปรไฟล์ที่อนุญาตให้แก้ไข
function validateProfileUpdate(body) {
  // ค่าที่รับมา: body = ข้อมูลคำขอที่จะบันทึก

    // ถ้า body เป็นค่าว่างหรือ false หรือ typeof body ไม่เท่ากับ “object” หรือ Array.isArray(body) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (
        !body ||
        typeof body !== 'object' ||
        Array.isArray(body)
    ) {
        // ส่ง ออบเจ็กต์ที่รวม valid, status, message กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return {
            valid: false,
            status: 400,
            message: 'Invalid request body.'
        };
    }

    // เรียก Object.keys() โดยส่ง body แล้วเก็บผลไว้ใน keys
    const keys = Object.keys(body);

    // ถ้า keys.length เท่ากับ 0 ให้ทำคำสั่งในเงื่อนไขนี้
    if (keys.length === 0) {
        // ส่ง ออบเจ็กต์ที่รวม valid, status, message กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return {
            valid: false,
            status: 400,
            message: 'No fields to update.'
        };
    }

    // เก็บ ออบเจ็กต์ที่รวม ไว้ใน data
    const data = {};

    // อ่าน keys ทีละรายการแล้วทำคำสั่งในลูป
    for (const key of keys) {
        // ถ้า Object.prototype.hasOwnProperty.call( EDITABLE_FIELDS, key ) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (
            !Object.prototype.hasOwnProperty.call(
                EDITABLE_FIELDS,
                key
            )
        ) {
            // ส่ง ออบเจ็กต์ที่รวม valid, status, message กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return {
                valid: false,
                status: 400,
                message: `Field '${key}' is not editable.`
            };
        }

        // เก็บ ค่า EDITABLE_FIELDS[key] ไว้ใน rule
        const rule = EDITABLE_FIELDS[key];
        // เก็บ ค่า body[key] ไว้ใน value
        const value = body[key];

        // ถ้า value เท่ากับ null และ rule.nullable เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (value === null && rule.nullable) {
            // เก็บ null ไว้ใน data[key]
            data[key] = null;
            // ข้ามรายการนี้ แล้วไปทำรายการถัดไปในลูป
            continue;
        }

        // ถ้า typeof value ไม่เท่ากับ “string” ให้ทำคำสั่งในเงื่อนไขนี้
        if (typeof value !== 'string') {
            // ส่ง ออบเจ็กต์ที่รวม valid, status, message กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return {
                valid: false,
                status: 422,
                message: `${key} must be a string.`
            };
        }

        // ตัดช่องว่างหน้าและหลังข้อความใน value แล้วเก็บไว้ใน text
        const text = value.trim();

        // ถ้า rule.required เป็นจริงหรือมีค่า และ text เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (rule.required && !text) {
            // ส่ง ออบเจ็กต์ที่รวม valid, status, message กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return {
                valid: false,
                status: 422,
                message: `${key} cannot be empty.`
            };
        }

        // ถ้า rule.max เป็นจริงหรือมีค่า และ [...text].length มากกว่า rule.max ให้ทำคำสั่งในเงื่อนไขนี้
        if (rule.max && [...text].length > rule.max) {
            // ส่ง ออบเจ็กต์ที่รวม valid, status, message กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return {
                valid: false,
                status: 422,
                message: `${key} exceeds ${rule.max} characters.`
            };
        }

        // ถ้า rule.values เป็นจริงหรือมีค่า และ rule.values.includes(text) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (rule.values && !rule.values.includes(text)) {
            // ส่ง ออบเจ็กต์ที่รวม valid, status, message กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return {
                valid: false,
                status: 422,
                message: `Invalid ${key}.`
            };
        }

        // เก็บค่าจาก text ไว้ใน data[key]
        data[key] = text;
    }

    // ส่ง ออบเจ็กต์ที่รวม valid, data กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return {
        valid: true,
        data
    };
}

// ตรวจรหัสผู้ใช้ให้อยู่ในขอบเขตที่ฐานข้อมูลรองรับ
function validateUserId(userId) {
  // ค่าที่รับมา: userId = รหัสผู้ใช้

    // ถ้า typeof userId ไม่เท่ากับ “string” หรือ /^[1-9][0-9]{0,19}$/.test(userId) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (
        typeof userId !== 'string' ||
        !/^[1-9][0-9]{0,19}$/.test(userId)
    ) {
        // ส่ง false กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return false;
    }

    // ส่ง BigInt(userId) <= 18446744073709551615n กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return BigInt(userId) <= 18446744073709551615n;
}

// Proposed development limits
const MIN_AGE = 7;
const MAX_AGE = 120;
const MAX_UNIVERSITY_YEAR = 10;

// ตรวจข้อมูลการศึกษาและแนะนำตัวก่อนจบการตั้งค่าบัญชี
function validateOnboarding(body) {
  // ค่าที่รับมา: body = ข้อมูลคำขอที่จะบันทึก

    // สร้างผลตรวจสอบที่ไม่ผ่านพร้อมข้อความอธิบาย
    const fail = (status, message) => ({
        valid: false,
        status,
        message
    });

    // ถ้า body เป็นค่าว่างหรือ false หรือ typeof body ไม่เท่ากับ “object” หรือ Array.isArray(body) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (
        !body ||
        typeof body !== 'object' ||
        Array.isArray(body)
    ) {
        // ส่ง เรียก fail() โดยส่ง 400, “Invalid request body.” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return fail(400, 'Invalid request body.');
    }

    // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน allowedFields
    const allowedFields = [
        'educationType',
        'age',
        'schoolName',
        'gradeLevel',
        'universityName',
        'universityYear'
    ];

    // อ่าน Object.keys(body) ทีละรายการแล้วทำคำสั่งในลูป
    for (const key of Object.keys(body)) {
        // ถ้า allowedFields.includes(key) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (!allowedFields.includes(key)) {
            // ส่ง เรียก fail() โดยส่ง 400, `Field '${key}' is not allowed.` กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return fail(400, `Field '${key}' is not allowed.`);
        }
    }

    // เก็บค่าจาก body ไว้ใน { educationType, age }
    const { educationType, age } = body;

    // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน allowedTypes
    const allowedTypes = ['school', 'university', 'general'];

    // ถ้า allowedTypes.includes(educationType) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!allowedTypes.includes(educationType)) {
        // ส่ง เรียก fail() โดยส่ง 422, “Invalid educationType.” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return fail(422, 'Invalid educationType.');
    }

    // ถ้า age ไม่เท่ากับ undefined และ age ไม่เท่ากับ null และ !Number.isInteger(age) หรือ age < MIN_AGE หรือ age มากกว่า MAX_AGE ให้ทำคำสั่งในเงื่อนไขนี้
    if (
        age !== undefined && age !== null &&
        (!Number.isInteger(age) || age < MIN_AGE || age > MAX_AGE)
    ) {
        // ส่ง เรียก fail() โดยส่ง 422, “กรุณากรอกอายุระหว่าง 7 ถึง 120 ปี” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return fail(422, 'กรุณากรอกอายุระหว่าง 7 ถึง 120 ปี');
    }

    // เก็บ ออบเจ็กต์ที่รวม educationType, age, schoolName, gradeLevel, universityName, universityYear ไว้ใน data
    const data = {
        educationType,
        age: age ?? null,
        schoolName: null,
        gradeLevel: null,
        universityName: null,
        universityYear: null
    };

    // ตรวจว่ามีรายการตามรหัสที่ส่งมาหรือไม่
    const has = key =>
        Object.prototype.hasOwnProperty.call(body, key);

    // ตรวจข้อความให้อยู่ในความยาวที่กำหนด
    function validText(value, max) {
      // ค่าที่รับมา: value = ค่าที่ต้องการตรวจหรือใช้งาน / max

        // ส่ง ผลตรวจเงื่อนไข typeof value เท่ากับ “string” และ value.trim().length มากกว่า 0 และ [...value.trim()].length ไม่เกิน max กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return (
            typeof value === 'string' &&
            value.trim().length > 0 &&
            [...value.trim()].length <= max
        );
    }

    // ถ้า educationType เท่ากับ “school” ให้ทำคำสั่งในเงื่อนไขนี้
    if (educationType === 'school') {
        // ถ้า has('universityName') เป็นจริงหรือมีค่า หรือ has('universityYear') เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (has('universityName') || has('universityYear')) {
            // ส่ง เรียก fail() โดยส่ง 422, “University fields are not allowed for school students.” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return fail(
                422,
                'University fields are not allowed for school students.'
            );
        }

        // ถ้า validText(body.schoolName, 200) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (!validText(body.schoolName, 200)) {
            // ส่ง เรียก fail() โดยส่ง 422, “Invalid schoolName.” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return fail(422, 'Invalid schoolName.');
        }

        // ถ้า validText(body.gradeLevel, 30) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (!validText(body.gradeLevel, 30)) {
            // ส่ง เรียก fail() โดยส่ง 422, “Invalid gradeLevel.” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return fail(422, 'Invalid gradeLevel.');
        }

        // ตัดช่องว่างหน้าและหลังข้อความใน body.schoolName แล้วเก็บไว้ใน data.schoolName
        data.schoolName = body.schoolName.trim();
        // ตัดช่องว่างหน้าและหลังข้อความใน body.gradeLevel แล้วเก็บไว้ใน data.gradeLevel
        data.gradeLevel = body.gradeLevel.trim();
    }

    // ถ้า educationType เท่ากับ “university” ให้ทำคำสั่งในเงื่อนไขนี้
    if (educationType === 'university') {
        // ถ้า has('schoolName') เป็นจริงหรือมีค่า หรือ has('gradeLevel') เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (has('schoolName') || has('gradeLevel')) {
            // ส่ง เรียก fail() โดยส่ง 422, “School fields are not allowed for university students.” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return fail(
                422,
                'School fields are not allowed for university students.'
            );
        }

        // ถ้า validText(body.universityName, 200) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (!validText(body.universityName, 200)) {
            // ส่ง เรียก fail() โดยส่ง 422, “Invalid universityName.” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return fail(422, 'Invalid universityName.');
        }

        // ถ้า Number.isInteger(body.universityYear) เป็นค่าว่างหรือ false หรือ body.universityYear น้อยกว่า 1 หรือ body.universityYear มากกว่า MAX_UNIVERSITY_YEAR ให้ทำคำสั่งในเงื่อนไขนี้
        if (
            !Number.isInteger(body.universityYear) ||
            body.universityYear < 1 ||
            body.universityYear > MAX_UNIVERSITY_YEAR
        ) {
            // ส่ง เรียก fail() โดยส่ง 422, “Invalid universityYear.” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return fail(422, 'Invalid universityYear.');
        }

        // ตัดช่องว่างหน้าและหลังข้อความใน body.universityName แล้วเก็บไว้ใน data.universityName
        data.universityName = body.universityName.trim();
        // เก็บ ค่า body.universityYear ไว้ใน data.universityYear
        data.universityYear = body.universityYear;
    }

    // ถ้า educationType เท่ากับ “general” ให้ทำคำสั่งในเงื่อนไขนี้
    if (educationType === 'general') {
        // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน educationFields
        const educationFields = [
            'gradeLevel',
            'universityName',
            'universityYear'
        ];

        // ถ้า educationFields.some(has) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (educationFields.some(has)) {
            // ส่ง เรียก fail() โดยส่ง 422, “Education fields are not allowed for general users.” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return fail(
                422,
                'Education fields are not allowed for general users.'
            );
        }

        // ถ้า has('schoolName') เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (has('schoolName')) {
            // ถ้า body.schoolName ไม่เท่ากับ null และ validText(body.schoolName, 200) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
            if (body.schoolName !== null && !validText(body.schoolName, 200)) {
                // ส่ง เรียก fail() โดยส่ง 422, “Invalid schoolName.” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
                return fail(422, 'Invalid schoolName.');
            }
            // เก็บ ค่าที่เลือกตามเงื่อนไข typeof body.schoolName เท่ากับ “string” ไว้ใน data.schoolName
            data.schoolName = typeof body.schoolName === 'string'
                ? body.schoolName.trim()
                : null;
        }
    }

    // ส่ง ออบเจ็กต์ที่รวม valid, data กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return {
        valid: true,
        data
    };
}

module.exports = {
    validateProfileUpdate,
    validateUserId,
    validateOnboarding
};
