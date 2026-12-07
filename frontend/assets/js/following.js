// Follow state is loaded from the API and kept in memory for this page only.
(function () {
  'use strict';
  var uiText = window.UniGoPreferences?.t || (text => text);
  const states = new Map();
  const pending = new Map();
  const ownId = () => window.UniGoProfileStore.getVerifiedCurrentUserId?.() || '';
  let accountGeneration = 0;

  function has(id) { return states.get(String(id)) === true; }
  function state(id) { return states.has(String(id)) ? states.get(String(id)) : null; }

  async function loadState(id) {
    const userId = String(id || '');
    if (!/^\d+$/.test(userId)) return null;
    if (states.has(userId)) return states.get(userId);
    if (!pending.has(userId)) {
      const generation = accountGeneration;
      const request = window.UniGoSocialApi.getFollowSummary(userId)
        .then((summary) => {
          if (typeof summary.isFollowing !== 'boolean' && summary.isFollowing !== null) throw new Error(uiText('รูปแบบสถานะติดตามไม่ถูกต้อง'));
          if (generation === accountGeneration) {
            states.set(userId, summary.isFollowing === true);
            document.dispatchEvent(new Event('following:changed'));
          }
          return summary.isFollowing === true;
        })
        .finally(() => { if (pending.get(userId) === request) pending.delete(userId); });
      pending.set(userId, request);
    }
    return pending.get(userId);
  }

  async function set(id, followed) {
    const userId = String(id || '');
    const accountId = String(ownId());
    const generation = accountGeneration;
    if (!accountId) throw new Error(uiText('กรุณาเข้าสู่ระบบก่อนติดตามสมาชิก'));
    if (!/^\d+$/.test(userId) || userId === accountId) throw new Error(uiText('ไม่สามารถติดตามบัญชีนี้ได้'));
    const result = await window.UniGoSocialApi.setFollow(userId, Boolean(followed));
    if (result.userId !== userId || typeof result.isFollowing !== 'boolean') throw new Error(uiText('ยืนยันสถานะติดตามจากเซิร์ฟเวอร์ไม่ได้'));
    if (generation === accountGeneration && String(ownId()) === accountId) {
      states.set(userId, result.isFollowing);
      document.dispatchEvent(new Event('following:changed'));
    }
    return result;
  }

  function createButton(person) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'follow-button';
    button.dataset.followUser = String(person.userId || person.id || '');
    button.textContent = uiText('กำลังตรวจสอบ…');
    button.disabled = true;
    button.setAttribute('aria-pressed', 'false');
    button.addEventListener('click', async () => {
      if (button.disabled) return;
      const next = !has(button.dataset.followUser);
      button.disabled = true;
      try {
        await set(button.dataset.followUser, next);
        button.textContent = next ? uiText('กำลังติดตาม') : uiText('ติดตาม');
        button.setAttribute('aria-pressed', String(next));
      } catch (error) {
        button.title = error.message || uiText('เปลี่ยนสถานะติดตามไม่ได้');
      } finally { button.disabled = false; }
    });
    loadState(button.dataset.followUser).then((following) => {
      button.disabled = !ownId() || button.dataset.followUser === ownId();
      button.textContent = following ? uiText('กำลังติดตาม') : uiText('ติดตาม');
      button.setAttribute('aria-pressed', String(following));
    }).catch((error) => {
      button.title = error.message || uiText('โหลดสถานะติดตามไม่ได้');
      button.textContent = uiText('ติดตาม');
      button.disabled = true;
    });
    return button;
  }

  function updateButtons() {
    document.querySelectorAll('[data-follow-user]').forEach((button) => {
      const id = String(button.dataset.followUser || '');
      if (!states.has(id)) { loadState(id).catch(() => {}); return; }
      const following = states.get(id);
      button.textContent = following ? uiText('กำลังติดตาม') : uiText('ติดตาม');
      button.setAttribute('aria-pressed', String(following));
    });
  }

  window.UniGoFollowing = Object.freeze({ has, state, loadState, set, createButton, updateButtons });
  document.addEventListener('following:changed', updateButtons);
  window.addEventListener('unigo-account-state-change', () => {
    accountGeneration += 1;
    states.clear();
    pending.clear();
    updateButtons();
  });
}());
