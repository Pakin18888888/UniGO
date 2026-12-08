// สารบัญฟังก์ชันในไฟล์นี้
// สถานะ ตัวกรอง และข้อมูลประกอบ
//   auth
// บันทึกและเปลี่ยนข้อมูล
//   register, login, saveProfile, changeUsername
//   changePassword, logout
// อ่านข้อมูลและเรียก API
//   request

// รวมงานบัญชีที่หน้าเว็บเรียกใช้งาน
// Shared account facade. Authentication is always verified by the server.
(function () {
  'use strict';
  // ใช้ตัวช่วยแปลข้อความของเว็บ ถ้ายังไม่มีให้แสดงข้อความเดิม
  var uiText = window.UniGoPreferences?.t || (text => text);

  // เก็บ ค่า window.UniGoProfileStore ไว้ใน store
  const store = window.UniGoProfileStore;

  // เรียกบริการบัญชีที่เตรียมไว้บนหน้า
  function auth() {
    // ถ้า window.UniGoAuth เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (!window.UniGoAuth) throw new Error(uiText('ระบบบัญชียังเชื่อมต่อไม่พร้อม'));
    // ส่ง ค่า window.UniGoAuth กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return window.UniGoAuth;
  }

  // ส่งข้อมูลเพื่อสมัครบัญชีใหม่
  async function register(fields) {
    // ค่าที่รับมา: fields = ข้อมูลช่องกรอกที่จะส่ง

    // ส่ง เรียก auth().register() เพื่อส่งข้อมูลเพื่อสมัครบัญชีใหม่ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return auth().register(fields);
  }

  // ตรวจข้อมูลเข้าสู่ระบบและเปิด session ของบัญชี
  async function login(identifier, password) {
    // ค่าที่รับมา: identifier = ชื่อผู้ใช้หรืออีเมลสำหรับเข้าสู่ระบบ / password = รหัสผ่านที่กรอก

    // ส่ง เรียก auth().login() เพื่อตรวจข้อมูลเข้าสู่ระบบและเปิด session ของบัญชี กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return auth().login({ identifier, password });
  }

  // ส่งข้อมูลโปรไฟล์ที่แก้ไขไปบันทึก
  async function saveProfile(fields) {
    // ค่าที่รับมา: fields = ข้อมูลช่องกรอกที่จะส่ง

    // ส่ง เรียก auth().updateMyProfile() โดยส่ง fields กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return auth().updateMyProfile(fields);
  }

  // ขอเปลี่ยนชื่อผู้ใช้หลังยืนยันรหัสผ่านปัจจุบัน
  async function changeUsername(fields) {
    // ค่าที่รับมา: fields = ข้อมูลช่องกรอกที่จะส่ง

    // ส่ง เรียก auth().changeUsername() เพื่อขอเปลี่ยนชื่อผู้ใช้หลังยืนยันรหัสผ่านปัจจุบัน กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return auth().changeUsername(fields);
  }

  // ขอเปลี่ยนรหัสผ่านและยกเลิก session เดิมตามกติกาของระบบ
  async function changePassword(fields) {
    // ค่าที่รับมา: fields = ข้อมูลช่องกรอกที่จะส่ง

    // ส่ง เรียก auth().changePassword() เพื่อขอเปลี่ยนรหัสผ่านและยกเลิก session เดิมตามกติกาของระบบ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return auth().changePassword(fields);
  }

  // ออกจากระบบและล้างข้อมูลบัญชีที่หน้าเว็บจำไว้
  async function logout() {
    // เรียก auth().logout() เพื่อออกจากระบบและล้างข้อมูลบัญชีที่หน้าเว็บจำไว้ ก่อนทำคำสั่งถัดไป
    await auth().logout();
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try { sessionStorage.removeItem('unigo-preview-session'); } catch { /* storage may be unavailable */ }
  }

  // เรียกบริการบัญชีตามวิธีและข้อมูลที่ส่งมา
  async function request(method, data) {
    // ค่าที่รับมา: method = วิธีส่งคำขอ / data = ข้อมูลที่จะนำไปใช้

    // เรียก auth() เพื่อบริการบัญชีที่เตรียมไว้บนหน้า แล้วเก็บผลไว้ใน adapter
    const adapter = auth();
    // ถ้า typeof adapter[method] ไม่เท่ากับ “function” ให้ทำคำสั่งในเงื่อนไขนี้
    if (typeof adapter[method] !== 'function') {
      // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
      throw new Error(uiText('ฟีเจอร์นี้ยังไม่รองรับโดย Backend'));
    }
    // ส่ง เรียก adapter[method]() โดยส่ง data กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return adapter[method](data);
  }

  // เรียก Object.freeze() โดยส่ง { register, login, saveProfile, changeUsername, changePassword, logout, request, // ล้างข้อมูลบ แล้วเก็บผลไว้ใน window.UniGoAccount
  window.UniGoAccount = Object.freeze({
    register,
    login,
    saveProfile,
    changeUsername,
    changePassword,
    logout,
    request,
    // ล้างข้อมูลบัญชีที่เคยจำไว้
    clearIdentityCache: () => auth().clearIdentityCache(),
    // ตรวจว่าเป็นการใช้งานในเครื่อง
    isLocal: () => false,
    // อ่านตัวจัดเก็บข้อมูลโปรไฟล์ที่หน้าเว็บใช้อยู่
    get profileStore() { return store; },
  });
}());
