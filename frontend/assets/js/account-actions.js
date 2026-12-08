// สารบัญฟังก์ชันในไฟล์นี้
// เหตุการณ์และการเปิดปิดหน้าต่าง
//   openLogoutDialog, closeLogoutDialog, handleLogoutCancel, handleLogoutConfirm

var uiText = window.UniGoPreferences?.t || (text => text);
// จัดการกล่องยืนยันออกจากระบบและคำขอลบบัญชีจำลองแยกจากการบันทึก Settings
(function () {
  // หาส่วนของหน้าเว็บที่ตรงกับ “#logout-dialog” จาก document แล้วเก็บไว้ใน logoutDialog
  const logoutDialog = document.querySelector('#logout-dialog');
  // เก็บ null ไว้ใน logoutOpener
  let logoutOpener = null;
  // เปิดคำยืนยันออกจากระบบและแจ้งหากมีข้อมูลร่างค้างอยู่
  function openLogoutDialog(opener = null) {
    // ค่าที่รับมา: opener = ปุ่มหรือรูปที่กดเปิดหน้าต่าง

    // เก็บ ค่าที่เลือกตามเงื่อนไข opener เป็นจริงหรือมีค่า และ opener.currentTarget เป็นจริงหรือมีค่า ไว้ใน logoutOpener
    logoutOpener = opener && opener.currentTarget ? opener.currentTarget : opener || document.querySelector('#menu-toggle');
    // เรียก window.UniGoProfileSettings.hasUnsavedChanges() แล้วเก็บผลไว้ใน hasDraft
    const hasDraft = window.UniGoProfileSettings.hasUnsavedChanges();
    // ถ้า hasDraft มีค่าให้แสดง document.querySelector('#logout-draft-note') ถ้าค่าว่างหรือ false ให้ซ่อน
    document.querySelector('#logout-draft-note').hidden = !hasDraft;
    // เปิด logoutDialog เป็นหน้าต่างที่อยู่เหนือหน้าปัจจุบัน
    logoutDialog.showModal();
    // ย้ายจุดกรอกหรือจุดกดไปที่ document.querySelector('#cancel-logout') เพื่อให้ใช้งานต่อได้ทันที
    document.querySelector('#cancel-logout').focus();
  }

  // ปิดคำยืนยันและคืนโฟกัสไปยังปุ่มใน Settings
  function closeLogoutDialog() {
    // ถ้า logoutDialog.open เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (logoutDialog.open) logoutDialog.close();
    // ถ้า logoutOpener เป็นจริงหรือมีค่า และ document.contains(logoutOpener) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (logoutOpener && document.contains(logoutOpener)) logoutOpener.focus();
    // เก็บ null ไว้ใน logoutOpener
    logoutOpener = null;
  }

  // ยกเลิกการออกจากระบบโดยคง draft Settings ไว้ครบ
  function handleLogoutCancel(event) {
    // ค่าที่รับมา: event = ข้อมูลเหตุการณ์ที่ผู้ใช้ทำ

    // ถ้า event เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (event) event.preventDefault();
    // เรียก closeLogoutDialog() เพื่อปิดคำยืนยันและคืนโฟกัสไปยังปุ่มใน Settings
    closeLogoutDialog();
  }

  // ออกจากระบบและทิ้งข้อมูลร่าง โดยเก็บผลงานที่สร้างไว้
  async function handleLogoutConfirm() {
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
      // เรียก window.UniGoAccount.logout() และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
      await window.UniGoAccount.logout();
      // เรียก closeLogoutDialog() เพื่อปิดคำยืนยันและคืนโฟกัสไปยังปุ่มใน Settings
      closeLogoutDialog();
      // เรียก window.UniGoProfileSettings.discardAndClose()
      window.UniGoProfileSettings.discardAndClose();
      // พาผู้ใช้ไปยังหน้าที่ระบุใน “index.html”
      window.location.assign('index.html');
    } catch {
      // เรียก window.UniGoProfile.showStatus() โดยส่ง uiText('ออกจากระบบไม่สำเร็จ กรุณาลองอีกครั้ง')
      window.UniGoProfile.showStatus(uiText('ออกจากระบบไม่สำเร็จ กรุณาลองอีกครั้ง'));
    }
  }

  // เมื่อกดที่ document.querySelector('#cancel-logout') ให้เรียก handleLogoutCancel() ต่อ
  document.querySelector('#cancel-logout').addEventListener('click', handleLogoutCancel);
  // เมื่อกดที่ document.querySelector('#confirm-logout') ให้เรียก handleLogoutConfirm() ต่อ
  document.querySelector('#confirm-logout').addEventListener('click', handleLogoutConfirm);
  // เมื่อขอยกเลิกหน้าต่างที่ logoutDialog ให้เรียก handleLogoutCancel() ต่อ
  logoutDialog.addEventListener('cancel', handleLogoutCancel);
  // เมื่อปิดหน้าต่างที่ logoutDialog ให้ทำคำสั่งในฟังก์ชันด้านใน
  logoutDialog.addEventListener('close', () => {
    // ถ้า logoutOpener เป็นจริงหรือมีค่า และ document.contains(logoutOpener) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (logoutOpener && document.contains(logoutOpener)) logoutOpener.focus();
    // เก็บ null ไว้ใน logoutOpener
    logoutOpener = null;
  });
  // เปิด Logout จากเมนูร่วมและรองรับการส่งมาจาก Sidebar หน้าอื่น
  const initialAction = new URL(window.location.href).searchParams.get('action');
  // ถ้า initialAction เท่ากับ “logout” ให้ทำคำสั่งในเงื่อนไขนี้
  if (initialAction === 'logout') {
    // แยกที่อยู่เว็บออกเป็นส่วนต่าง ๆ เช่น พาธและคำค้น แล้วเก็บไว้ใน url
    const url = new URL(window.location.href);
    // เรียก url.searchParams.delete() โดยส่ง “action”
    url.searchParams.delete('action');
    // เรียก window.history.replaceState() โดยส่ง null, “”, `${url.pathname}${url.search}${url.hash}`
    window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
    // เรียก openLogoutDialog() เพื่อเปิดคำยืนยันออกจากระบบและแจ้งหากมีข้อมูลร่างค้างอยู่
    openLogoutDialog(document.querySelector('#menu-toggle'));
  }
  // เก็บ ออบเจ็กต์ที่รวม openLogout ไว้ใน window.UniGoAccountActions
  window.UniGoAccountActions = { openLogout: openLogoutDialog };
}());
