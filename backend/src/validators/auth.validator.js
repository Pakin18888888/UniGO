// สารบัญฟังก์ชันในไฟล์นี้
// ตรวจข้อมูลและสิทธิ์
//   validateRegister, isPlainBody, validateUsernameChange, validatePasswordChange
//   validateSecurityAction


'use strict';

// ตรวจข้อมูลสมัครสมาชิกก่อนสร้างบัญชี
function validateRegister(body) {
  // ค่าที่รับมา: body = ข้อมูลคำขอที่จะบันทึก

    // ถ้า body เป็นค่าว่างหรือ false หรือ typeof body ไม่เท่ากับ “object” หรือ Array.isArray(body) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
        // ส่ง ออบเจ็กต์ที่รวม ok, message กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return { ok: false, message: 'ข้อมูลสมัครสมาชิกไม่ถูกต้อง' };
    }

    // เก็บค่าจาก body ไว้ใน { firstName, lastName, nickname, username, email, password, confirmPassword, acceptTerms }
    const {
        firstName,
        lastName,
        nickname,
        username,
        email,
        password,
        confirmPassword,
        acceptTerms
    } = body;

    // ตรวจว่าข้อความมีชนิดและความยาวที่ถูกต้อง
    const validString = value => typeof value === 'string';

    // ถ้า [firstName, lastName, username, email, password, confirmPassword] .every(validString) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (![firstName, lastName, username, email, password, confirmPassword]
        .every(validString)) {
        // ส่ง ออบเจ็กต์ที่รวม ok, message กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return { ok: false, message: 'กรุณากรอกข้อมูลให้ครบทุกช่อง' };
    }

    // ตัดช่องว่างหน้าและหลังข้อความใน firstName แล้วเก็บไว้ใน cleanFirstName
    const cleanFirstName = firstName.trim();
    // ตัดช่องว่างหน้าและหลังข้อความใน lastName แล้วเก็บไว้ใน cleanLastName
    const cleanLastName = lastName.trim();
    // เก็บ ค่าที่เลือกตามเงื่อนไข nickname เท่ากับ undefined ไว้ใน cleanNickname
    const cleanNickname = nickname === undefined ? cleanFirstName : typeof nickname === 'string' ? nickname.trim() : '';
    // ตัดช่องว่างหน้าและหลังข้อความใน username แล้วเก็บไว้ใน cleanUsername
    const cleanUsername = username.trim();
    // เรียก email.trim().toLowerCase() แล้วเก็บผลไว้ใน cleanEmail
    const cleanEmail = email.trim().toLowerCase();

    // ถ้า !cleanFirstName || !cleanLastName || cleanFirstName.length > 100 หรือ cleanLastName.length > 100 หรือ cleanNickname เป็นค่าว่างหรือ false หรือ cleanNickname.length มากกว่า 100 ให้ทำคำสั่งในเงื่อนไขนี้
    if (
        !cleanFirstName ||
        !cleanLastName ||
        cleanFirstName.length > 100 ||
        cleanLastName.length > 100 || !cleanNickname || cleanNickname.length > 100
    ) {
        // ส่ง ออบเจ็กต์ที่รวม ok, message กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return { ok: false, message: 'ชื่อหรือนามสกุลไม่ถูกต้อง' };
    }

    // ถ้า /^[a-zA-Z0-9_]{3,30}$/.test(cleanUsername) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!/^[a-zA-Z0-9_]{3,30}$/.test(cleanUsername)) {
        // ส่ง ออบเจ็กต์ที่รวม ok, message กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return {
            ok: false,
            message: 'ชื่อผู้ใช้ต้องมี 3–30 ตัว และใช้ภาษาอังกฤษ ตัวเลข หรือ _'
        };
    }

    // ถ้า cleanEmail.length มากกว่า 254 หรือ /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (
        cleanEmail.length > 254 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)
    ) {
        // ส่ง ออบเจ็กต์ที่รวม ok, message กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return { ok: false, message: 'รูปแบบอีเมลไม่ถูกต้อง' };
    }

    // ถ้า password.length น้อยกว่า 8 หรือ Buffer.byteLength(password, 'utf8') มากกว่า 72 ให้ทำคำสั่งในเงื่อนไขนี้
    if (
        password.length < 8 ||
        Buffer.byteLength(password, 'utf8') > 72
    ) {
        // ส่ง ออบเจ็กต์ที่รวม ok, message กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return {
            ok: false,
            message: 'Password ต้องมีอย่างน้อย 8 ตัวอักษร และไม่เกิน 72 ไบต์'
        };
    }

    // ถ้า password ไม่เท่ากับ confirmPassword ให้ทำคำสั่งในเงื่อนไขนี้
    if (password !== confirmPassword) {
        // ส่ง ออบเจ็กต์ที่รวม ok, message กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return { ok: false, message: 'ยืนยันรหัสผ่านไม่ตรงกัน' };
    }

    // ถ้า acceptTerms ไม่เท่ากับ true ให้ทำคำสั่งในเงื่อนไขนี้
    if (acceptTerms !== true) {
        // ส่ง ออบเจ็กต์ที่รวม ok, message กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return { ok: false, message: 'กรุณายอมรับข้อกำหนดการใช้งาน' };
    }

    // ส่ง ออบเจ็กต์ที่รวม ok, data กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return {
        ok: true,
        data: {
            firstName: cleanFirstName,
            lastName: cleanLastName,
            nickname: cleanNickname,
            username: cleanUsername,
            email: cleanEmail,
            password
        }
    };
}

const USERNAME_PATTERN = /^[a-zA-Z0-9_]{3,30}$/;

// ตรวจว่าข้อมูลคำขอเป็นออบเจ็กต์ที่ใช้รับฟอร์มได้
function isPlainBody(body) {
  // ค่าที่รับมา: body = ข้อมูลคำขอที่จะบันทึก

    // ส่ง เรียก Boolean() โดยส่ง body && typeof body === 'object' && !Array.isArray(body) กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return Boolean(body && typeof body === 'object' && !Array.isArray(body));
}

// ตรวจชื่อผู้ใช้ใหม่และข้อมูลยืนยันรหัสผ่าน
function validateUsernameChange(body) {
  // ค่าที่รับมา: body = ข้อมูลคำขอที่จะบันทึก

    // ถ้า isPlainBody(body) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!isPlainBody(body)) {
        // ส่ง ออบเจ็กต์ที่รวม ok, status, message กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return { ok: false, status: 400, message: 'ข้อมูลคำขอไม่ถูกต้อง' };
    }
    // สร้าง Set สำหรับเก็บค่าโดยไม่ซ้ำ แล้วเก็บไว้ใน allowed
    const allowed = new Set(['currentPassword', 'newUsername']);
    // ถ้า Object.keys(body).some(key => !allowed.has(key)) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (Object.keys(body).some(key => !allowed.has(key))) {
        // ส่ง ออบเจ็กต์ที่รวม ok, status, message กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return { ok: false, status: 400, message: 'มีฟิลด์ที่ไม่อนุญาตในคำขอ' };
    }
    // ถ้า typeof body.currentPassword ไม่เท่ากับ “string” หรือ body.currentPassword เป็นค่าว่างหรือ false หรือ Buffer.byteLength(body.currentPassword, 'utf8') มากกว่า 72 ให้ทำคำสั่งในเงื่อนไขนี้
    if (typeof body.currentPassword !== 'string' || !body.currentPassword ||
        Buffer.byteLength(body.currentPassword, 'utf8') > 72) {
        // ส่ง ออบเจ็กต์ที่รวม ok, status, message กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return { ok: false, status: 422, message: 'กรุณากรอกรหัสผ่านปัจจุบันให้ถูกต้อง' };
    }
    // ถ้า typeof body.newUsername ไม่เท่ากับ “string” ให้ทำคำสั่งในเงื่อนไขนี้
    if (typeof body.newUsername !== 'string') {
        // ส่ง ออบเจ็กต์ที่รวม ok, status, message กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return { ok: false, status: 422, message: 'Username ไม่ถูกต้อง' };
    }
    // ตัดช่องว่างหน้าและหลังข้อความใน body.newUsername แล้วเก็บไว้ใน newUsername
    const newUsername = body.newUsername.trim();
    // ถ้า USERNAME_PATTERN.test(newUsername) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!USERNAME_PATTERN.test(newUsername)) {
        // ส่ง ออบเจ็กต์ที่รวม ok, status, message กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return {
            ok: false,
            status: 422,
            message: 'Username ต้องมี 3–30 ตัว และใช้ภาษาอังกฤษ ตัวเลข หรือ _'
        };
    }
    // ส่ง ออบเจ็กต์ที่รวม ok, data กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return { ok: true, data: { currentPassword: body.currentPassword, newUsername } };
}

// ตรวจรหัสผ่านปัจจุบัน รหัสผ่านใหม่ และช่องยืนยัน
function validatePasswordChange(body) {
  // ค่าที่รับมา: body = ข้อมูลคำขอที่จะบันทึก

    // ถ้า isPlainBody(body) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!isPlainBody(body)) {
        // ส่ง ออบเจ็กต์ที่รวม ok, status, message กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return { ok: false, status: 400, message: 'ข้อมูลคำขอไม่ถูกต้อง' };
    }
    // สร้าง Set สำหรับเก็บค่าโดยไม่ซ้ำ แล้วเก็บไว้ใน allowed
    const allowed = new Set(['currentPassword', 'newPassword', 'confirmPassword']);
    // ถ้า Object.keys(body).some(key => !allowed.has(key)) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (Object.keys(body).some(key => !allowed.has(key))) {
        // ส่ง ออบเจ็กต์ที่รวม ok, status, message กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return { ok: false, status: 400, message: 'มีฟิลด์ที่ไม่อนุญาตในคำขอ' };
    }
    // เก็บค่าจาก body ไว้ใน { currentPassword, newPassword, confirmPassword }
    const { currentPassword, newPassword, confirmPassword } = body;
    // ถ้า typeof currentPassword ไม่เท่ากับ “string” หรือ currentPassword เป็นค่าว่างหรือ false หรือ Buffer.byteLength(currentPassword, 'utf8') มากกว่า 72 ให้ทำคำสั่งในเงื่อนไขนี้
    if (typeof currentPassword !== 'string' || !currentPassword ||
        Buffer.byteLength(currentPassword, 'utf8') > 72) {
        // ส่ง ออบเจ็กต์ที่รวม ok, status, message กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return { ok: false, status: 422, message: 'กรุณากรอกรหัสผ่านปัจจุบันให้ถูกต้อง' };
    }
    // ถ้า typeof newPassword ไม่เท่ากับ “string” หรือ newPassword.length น้อยกว่า 8 หรือ Buffer.byteLength(newPassword, 'utf8') มากกว่า 72 ให้ทำคำสั่งในเงื่อนไขนี้
    if (typeof newPassword !== 'string' || newPassword.length < 8 ||
        Buffer.byteLength(newPassword, 'utf8') > 72) {
        // ส่ง ออบเจ็กต์ที่รวม ok, status, message กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return {
            ok: false,
            status: 422,
            message: 'รหัสผ่านใหม่ต้องมีอย่างน้อย 8 ตัวอักษร และไม่เกิน 72 ไบต์'
        };
    }
    // ถ้า typeof confirmPassword ไม่เท่ากับ “string” หรือ newPassword ไม่เท่ากับ confirmPassword ให้ทำคำสั่งในเงื่อนไขนี้
    if (typeof confirmPassword !== 'string' || newPassword !== confirmPassword) {
        // ส่ง ออบเจ็กต์ที่รวม ok, status, message กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return { ok: false, status: 422, message: 'ยืนยันรหัสผ่านใหม่ไม่ตรงกัน' };
    }
    // ส่ง ออบเจ็กต์ที่รวม ok, data กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return { ok: true, data: { currentPassword, newPassword } };
}

// ตรวจข้อมูลสำหรับเปลี่ยนอีเมลหรือจัดการความปลอดภัยบัญชี
function validateSecurityAction(action, body) {
  // ค่าที่รับมา: action / body = ข้อมูลคำขอที่จะบันทึก

    // เก็บ ค่า { requestEmail: ['currentPassword', 'newEmail'], confirmEmail: ['token'], deactivate: ['current[action] ไว้ใน fields
    const fields = { requestEmail: ['currentPassword', 'newEmail'], confirmEmail: ['token'], deactivate: ['currentPassword', 'confirm'] }[action];
    // สร้างผลตรวจสอบที่ไม่ผ่านพร้อมรายละเอียด
    const invalid = (code, status = 422) => ({ ok: false, code, status });
    // ถ้า fields เป็นค่าว่างหรือ false หรือ isPlainBody(body) เป็นค่าว่างหรือ false หรือ Object.keys(body).some(key => !fields.includes(key)) เป็นจริงหรือมีค่า ให้ส่ง invalid('INVALID_FIELDS', 400) กลับไปทันที
    if (!fields || !isPlainBody(body) || Object.keys(body).some(key => !fields.includes(key))) return invalid('INVALID_FIELDS', 400);
    // ถ้า action เท่ากับ “confirmEmail” ให้จบฟังก์ชันตรงนี้
    if (action === 'confirmEmail') return typeof body.token === 'string' && /^[a-f0-9]{64}$/.test(body.token)
        ? { ok: true, token: body.token } : invalid('INVALID_VERIFICATION', 400);
    // เก็บ ค่า body.currentPassword ไว้ใน password
    const password = body.currentPassword;
    // ถ้า typeof password ไม่เท่ากับ “string” หรือ password เป็นค่าว่างหรือ false หรือ Buffer.byteLength(password) มากกว่า 72 ให้ส่ง invalid('PASSWORD_REQUIRED') กลับไปทันที
    if (typeof password !== 'string' || !password || Buffer.byteLength(password) > 72) return invalid('PASSWORD_REQUIRED');
    // ถ้า action เท่ากับ “deactivate” ให้ส่ง body.confirm === true ? { ok: true, password } : invalid('CONFIRM_REQUIRED') กลับไปทันที
    if (action === 'deactivate') return body.confirm === true ? { ok: true, password } : invalid('CONFIRM_REQUIRED');
    // เก็บ ผลตรวจเงื่อนไข typeof body.newEmail เท่ากับ “string” และ body.newEmail.trim().toLowerCase() เป็นจริงหรือมีค่า ไว้ใน email
    const email = typeof body.newEmail === 'string' && body.newEmail.trim().toLowerCase();
    // A single mailbox, never an SMTP recipient list or formatted address.
    // ถ้า email เป็นค่าว่างหรือ false หรือ email.length มากกว่า 254 หรือ /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(email) เป็นค่าว่างหรือ false ให้ส่ง invalid('INVALID_EMAIL') กลับไปทันที
    if (!email || email.length > 254 || !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(email)) return invalid('INVALID_EMAIL');
    // ส่ง ออบเจ็กต์ที่รวม ok, password, email กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return { ok: true, password, email };
}

module.exports = { validateSecurityAction, validateRegister, validateUsernameChange, validatePasswordChange };
