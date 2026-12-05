// จัดการกล่องยืนยันออกจากระบบและคำขอลบบัญชีจำลองแยกจากการบันทึก Settings
(function () {
  const store = window.UniGoProfileStore;
  const logoutDialog = document.querySelector('#logout-dialog');
  const deleteDialog = document.querySelector('#delete-dialog');
  const deleteForm = document.querySelector('#delete-account-form');
  const reasonInputs = [...document.querySelectorAll('input[name="delete-reason"]')];
  const otherReasonInput = document.querySelector('#delete-reason-other');
  const otherReasonWrap = document.querySelector('#delete-other-reason-wrap');
  const otherReasonDetail = document.querySelector('#delete-other-reason-detail');
  const deleteConsent = document.querySelector('#delete-consent');
  let logoutOpener = null;
  let deleteOpener = null;

  // แปลง ISO timestamp เป็นวันที่อ่านง่ายตามเขตเวลา Asia/Bangkok
  function formatBangkokDate(value) {
    return new Intl.DateTimeFormat('th-TH', {
      timeZone: 'Asia/Bangkok', dateStyle: 'long', timeStyle: 'short',
    }).format(new Date(value));
  }

  // ล้างเหตุผลและข้อความ error ของกล่องลบบัญชีโดยไม่แตะ draft Settings
  function resetDeleteDialog() {
    deleteForm.reset();
    otherReasonWrap.hidden = true;
    otherReasonDetail.removeAttribute('aria-invalid');
    const reasonError = document.querySelector('#delete-reasons-error');
    reasonError.textContent = '';
    reasonError.hidden = true;
    const consentError = document.querySelector('#delete-consent-error');
    consentError.textContent = '';
    consentError.hidden = true;
    deleteConsent.removeAttribute('aria-invalid');
    reasonInputs.forEach((input) => input.removeAttribute('aria-invalid'));
    document.querySelector('#delete-form-status').textContent = '';
  }

  // เปิดคำยืนยันออกจากระบบและแจ้งเรื่อง draft ที่ยังไม่บันทึก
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

  // ทิ้ง draft แบบชัดเจนก่อนกลับหน้า Login โดยไม่ล้างข้อมูลพอร์ตหรือ demo อื่น
  function handleLogoutConfirm() {
    closeLogoutDialog();
    window.UniGoProfileSettings.discardAndClose();
    window.location.assign('index.html');
  }

  // เปิดกล่องขอลบบัญชีและจำปุ่มต้นทางสำหรับคืนโฟกัส
  function openDeleteDialog(event) {
    deleteOpener = event.currentTarget;
    resetDeleteDialog();
    deleteDialog.showModal();
    reasonInputs[0].focus();
  }

  // คืนโฟกัสไปยังปุ่มขอลบบัญชีหลังปิดกล่องยืนยัน
  function handleDeleteDialogClose() {
    if (deleteOpener && document.contains(deleteOpener)) deleteOpener.focus();
    deleteOpener = null;
    resetDeleteDialog();
  }

  // อัปเดตช่องเหตุผลอื่น ๆ ตาม checkbox
  function handleOtherReasonChange() {
    otherReasonWrap.hidden = !otherReasonInput.checked;
    if (!otherReasonInput.checked) otherReasonDetail.value = '';
  }

  // ตรวจเหตุผลและ checkbox รับทราบก่อนบันทึกคำขอจำลอง
  function validateDeleteRequest() {
    const selected = reasonInputs.filter((input) => input.checked);
    const reasonError = document.querySelector('#delete-reasons-error');
    const consentError = document.querySelector('#delete-consent-error');
    const missingReason = selected.length === 0;
    const missingConsent = !deleteConsent.checked;
    reasonError.textContent = missingReason ? 'กรุณาเลือกเหตุผลอย่างน้อยหนึ่งข้อ' : '';
    reasonError.hidden = !missingReason;
    reasonInputs.forEach((input) => {
      if (missingReason) input.setAttribute('aria-invalid', 'true');
      else input.removeAttribute('aria-invalid');
    });
    consentError.textContent = missingConsent ? 'กรุณายืนยันว่ารับทราบกำหนดเวลา 30 วัน' : '';
    consentError.hidden = !missingConsent;
    if (missingConsent) deleteConsent.setAttribute('aria-invalid', 'true');
    else deleteConsent.removeAttribute('aria-invalid');
    return { selected, missingReason, missingConsent };
  }

  // บันทึกวันเวลาคำขอลบ 30 วันใน account demo โดยไม่ลบข้อมูลอื่น
  function handleDeleteSubmit(event) {
    event.preventDefault();
    const validation = validateDeleteRequest();
    if (validation.missingReason) { reasonInputs[0].focus(); return; }
    if (validation.missingConsent) { deleteConsent.focus(); return; }
    const requestedAt = new Date();
    const scheduledDeletionAt = new Date(requestedAt.getTime() + 30 * 24 * 60 * 60 * 1000);
    const next = store.getState();
    next.accountDeletionRequest = {
      requestedAt: requestedAt.toISOString(),
      scheduledDeletionAt: scheduledDeletionAt.toISOString(),
      reasons: validation.selected.map((input) => input.value),
      otherReason: otherReasonInput.checked ? otherReasonDetail.value.trim() : '',
    };
    try {
      store.saveState(next);
      deleteDialog.close();
      window.UniGoProfileSettings.discardAndClose();
      window.alert(`บันทึกคำขอลบบัญชีจำลองแล้ว · ไม่มีการลบบัญชีจริง\nวันที่กำหนดตาม Asia/Bangkok: ${formatBangkokDate(scheduledDeletionAt)}`);
      window.location.assign('index.html');
    } catch {
      document.querySelector('#delete-form-status').textContent = 'บันทึกคำขอไม่สำเร็จ ข้อมูลร่าง Settings ยังไม่ถูกเปลี่ยน';
    }
  }

  // Escape ปิดเฉพาะกล่องยืนยันบนสุดและเก็บ draft Settings ไว้
  function handleDeleteCancel(event) {
    event.preventDefault();
    deleteDialog.close();
  }

  document.querySelector('#cancel-logout').addEventListener('click', handleLogoutCancel);
  document.querySelector('#confirm-logout').addEventListener('click', handleLogoutConfirm);
  logoutDialog.addEventListener('cancel', handleLogoutCancel);
  logoutDialog.addEventListener('close', () => {
    if (logoutOpener && document.contains(logoutOpener)) logoutOpener.focus();
    logoutOpener = null;
  });
  document.querySelector('#open-delete-dialog').addEventListener('click', openDeleteDialog);
  document.querySelector('#cancel-delete').addEventListener('click', () => deleteDialog.close());
  document.querySelector('#confirm-delete').addEventListener('click', (event) => {
    if (!deleteForm.checkValidity()) event.preventDefault();
  });
  deleteForm.addEventListener('submit', handleDeleteSubmit);
  deleteDialog.addEventListener('cancel', handleDeleteCancel);
  deleteDialog.addEventListener('close', handleDeleteDialogClose);
  otherReasonInput.addEventListener('change', handleOtherReasonChange);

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
