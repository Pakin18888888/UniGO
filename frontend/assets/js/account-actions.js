var uiText = window.UniGoPreferences?.t || (text => text);
// จัดการกล่องยืนยันออกจากระบบและคำขอลบบัญชีจำลองแยกจากการบันทึก Settings
(function () {
  const logoutDialog = document.querySelector('#logout-dialog');
  let logoutOpener = null;
  function openLogoutDialog(opener = null) {
    logoutOpener = opener && opener.currentTarget ? opener.currentTarget : opener || document.querySelector('#menu-toggle');
    const hasDraft = window.UniGoProfileSettings.hasUnsavedChanges();
    document.querySelector('#logout-draft-note').hidden = !hasDraft;
    logoutDialog.showModal();
    document.querySelector('#cancel-logout').focus();
  }

  // ปิดคำยืนยันและคืนโฟกัสไปยังปุ่มใน Settings
  function closeLogoutDialog() {
    if (logoutDialog.open) logoutDialog.close();
    if (logoutOpener && document.contains(logoutOpener)) logoutOpener.focus();
    logoutOpener = null;
  }

  // ยกเลิกการออกจากระบบโดยคง draft Settings ไว้ครบ
  function handleLogoutCancel(event) {
    if (event) event.preventDefault();
    closeLogoutDialog();
  }

  // ออกจากระบบและทิ้งข้อมูลร่าง โดยเก็บผลงานที่สร้างไว้
  async function handleLogoutConfirm() {
    try {
      await window.UniGoAccount.logout();
      closeLogoutDialog();
      window.UniGoProfileSettings.discardAndClose();
      window.location.assign('index.html');
    } catch {
      window.UniGoProfile.showStatus(uiText('ออกจากระบบไม่สำเร็จ กรุณาลองอีกครั้ง'));
    }
  }

  document.querySelector('#cancel-logout').addEventListener('click', handleLogoutCancel);
  document.querySelector('#confirm-logout').addEventListener('click', handleLogoutConfirm);
  logoutDialog.addEventListener('cancel', handleLogoutCancel);
  logoutDialog.addEventListener('close', () => {
    if (logoutOpener && document.contains(logoutOpener)) logoutOpener.focus();
    logoutOpener = null;
  });
  // เปิด Logout จากเมนูร่วมและรองรับการส่งมาจาก Sidebar หน้าอื่น
  const initialAction = new URL(window.location.href).searchParams.get('action');
  if (initialAction === 'logout') {
    const url = new URL(window.location.href);
    url.searchParams.delete('action');
    window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
    openLogoutDialog(document.querySelector('#menu-toggle'));
  }
  window.UniGoAccountActions = { openLogout: openLogoutDialog };
}());
