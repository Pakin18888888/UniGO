var uiFormat = window.UniGoPreferences?.format || ((parts, ...values) => parts.reduce((out, part, i) => out + (i ? values[i-1] : '') + part, ''));
var uiText = window.UniGoPreferences?.t || (text => text);
const onboardingState = {
  step: 1,
  role: "student",
  education: {
    student: { level: "", grade: "", gradeOther: "", school: "" },
    university: { level: "", year: "", school: "" },
    general: { education: "", status: "", school: "" },
  },
  intro: { bio: "", interests: [], photoUrl: "", photoFile: null, photoRemoved: false },
};

const rolePanels = {
  student: document.querySelector("#student-fields"),
  university: document.querySelector("#university-fields"),
  general: document.querySelector("#general-fields"),
};
const roleQuestion = document.querySelector("#onboarding-question");
const progressBars = [...document.querySelectorAll(".onboarding-progress")];
const progressCopies = [...document.querySelectorAll(".onboarding-progress-copy")];
const stepSections = [1, 2, 3].map((step) => document.querySelector(`#onboarding-step-${step}`));
const educationForm = document.querySelector("#education-form");
const introForm = document.querySelector("#intro-form");
const confirmForm = document.querySelector("#confirm-form");
const studentLevel = document.querySelector("#student-level");
const ageInput = document.querySelector("#onboarding-age");
const studentLevelTrigger = document.querySelector("#student-level-trigger");
const studentLevelValue = document.querySelector("#student-level-value");
const studentLevelOptions = document.querySelector("#student-level-options");
const additionalPickers = new Map();
const studentGrade = document.querySelector("#student-grade");
const studentGradeOther = document.querySelector("#student-grade-other");
const studentGradeSelectWrap = document.querySelector("#student-grade-select-wrap");
const studentGradeOtherWrap = document.querySelector("#student-grade-other-wrap");
const profileInput = document.querySelector("#profile-photo");
const profileImage = document.querySelector("#profile-preview");
const profileAvatar = document.querySelector("#profile-avatar");
const profileChooseButton = document.querySelector("#profile-choose");
const profileRemoveButton = document.querySelector("#profile-remove");
const bioInput = document.querySelector("#profile-bio");
const interestInputs = [...document.querySelectorAll('input[name="interest"]')];
const interestsError = document.querySelector("#interests-error");
const objectUrls = new Set();
let photoRequestNumber = 0;
let currentAccount = null;

const stepNames = { 1: uiText("ข้อมูลการศึกษา"), 2: uiText("แนะนำตัวและความสนใจ"), 3: uiText("ตรวจสอบและยืนยัน") };
const gradeOptions = {
  ประถมศึกษา: ["ป.1", "ป.2", "ป.3", "ป.4", "ป.5", "ป.6"],
  มัธยมศึกษาตอนต้น: ["ม.1", "ม.2", "ม.3"],
  มัธยมศึกษาตอนปลาย: ["ม.4", "ม.5", "ม.6"],
  "ประกาศนียบัตรวิชาชีพ (ปวช.)": ["ปวช.1", "ปวช.2", "ปวช.3"],
};

// บันทึกค่าจากฟอร์มตามบทบาทที่กำลังเลือก
function saveActiveRoleValues() {
  if (onboardingState.role === "student") {
    onboardingState.education.student = {
      level: studentLevel.value,
      grade: studentGrade.value,
      gradeOther: studentGradeOther.value,
      school: document.querySelector("#student-school").value,
    };
  } else if (onboardingState.role === "university") {
    onboardingState.education.university = {
      level: document.querySelector("#university-level").value,
      year: document.querySelector("#university-year").value,
      school: document.querySelector("#university-school").value,
    };
  } else {
    onboardingState.education.general = {
      education: document.querySelector("#general-education").value,
      status: document.querySelector("#general-status").value,
      school: document.querySelector("#general-school").value,
    };
  }
}

// เติมค่าของบทบาทกลับลงฟอร์มเมื่อสลับบทบาท
function restoreRoleValues(role) {
  const values = onboardingState.education[role];
  if (role === "student") {
    studentLevel.value = values.level;
    syncStudentLevelPicker();
    updateStudentGradeOptions(false);
    studentGrade.value = values.grade;
    additionalPickers.get('student-grade')?.sync();
    studentGradeOther.value = values.gradeOther;
    document.querySelector("#student-school").value = values.school;
  } else if (role === "university") {
    document.querySelector("#university-level").value = values.level;
    document.querySelector("#university-year").value = values.year;
    additionalPickers.get('university-level')?.sync();
    additionalPickers.get('university-year')?.sync();
    document.querySelector("#university-school").value = values.school;
  } else {
    document.querySelector("#general-education").value = values.education;
    document.querySelector("#general-status").value = values.status;
    additionalPickers.get('general-education')?.sync();
    additionalPickers.get('general-status')?.sync();
    document.querySelector("#general-school").value = values.school;
  }
  saveActiveRoleValues();
}

// ปรับตัวเลือกระดับชั้นให้สัมพันธ์กับระดับการศึกษาที่เลือก
function updateStudentGradeOptions(clearSelection = true) {
  const level = studentLevel.value;
  const options = gradeOptions[level] || [];
  const previousGrade = clearSelection ? "" : studentGrade.value;
  studentGrade.replaceChildren(new Option(uiText("เลือกระดับชั้น"), ""));
  options.forEach((grade) => studentGrade.add(new Option(uiText(grade), grade)));
  studentGradeSelectWrap.hidden = level === "อื่น ๆ";
  studentGradeOtherWrap.hidden = level !== "อื่น ๆ";
  studentGrade.required = level !== "อื่น ๆ";
  studentGradeOther.required = level === "อื่น ๆ";
  if (level === "อื่น ๆ") {
    studentGrade.value = "";
  } else {
    studentGrade.value = options.includes(previousGrade) ? previousGrade : "";
    if (previousGrade && !options.includes(previousGrade)) {
      document.querySelector("#student-grade-error").textContent = "";
      document.querySelector("#student-grade-error").hidden = true;
      studentGrade.removeAttribute("aria-invalid");
    }
  }
  additionalPickers.get('student-grade')?.sync();
}

// เปลี่ยนบทบาทพร้อมรักษาค่าที่กรอกไว้แยกตามบทบาท
function handleRoleChange(event) {
  const selectedRole = event.target.value;
  if (!rolePanels[selectedRole]) return;
  saveActiveRoleValues();
  onboardingState.role = selectedRole;
  Object.entries(rolePanels).forEach(([role, panel]) => {
    panel.hidden = role !== selectedRole;
  });
  document.querySelectorAll(".onboarding-role-option").forEach((option) => {
    option.classList.toggle("is-selected", option.querySelector("input").checked);
  });
  roleQuestion.classList.toggle("is-general", selectedRole === "general");
  roleQuestion.textContent = selectedRole === "general"
    ? uiText("บอกเราเกี่ยวกับพื้นฐานและสถานะปัจจุบันของคุณ")
    : selectedRole === "university"
      ? uiText("คุณกำลังศึกษาอยู่ในระดับใด?")
      : uiText("คุณกำลังศึกษาอยู่ในระดับใด?");
  restoreRoleValues(selectedRole);
}

// แสดง error ใกล้ช่องและอัปเดตสถานะสำหรับ screen reader
function setFieldError(input, message, errorId) {
  const error = document.querySelector(`#${errorId}`);
  error.textContent = uiText(message);
  error.hidden = message.length === 0;
  if (message) input.setAttribute("aria-invalid", "true");
  else input.removeAttribute("aria-invalid");
}

function syncStudentLevelPicker() {
  studentLevelValue.textContent = studentLevel.selectedOptions[0]?.textContent || uiText('เลือกระดับการศึกษา');
  studentLevelOptions.querySelectorAll('[role="option"]').forEach((option) => {
    option.setAttribute('aria-selected', String(option.dataset.value === studentLevel.value));
  });
}

function closeStudentLevelPicker() {
  studentLevelOptions.hidden = true;
  studentLevelTrigger.setAttribute('aria-expanded', 'false');
}

function initializeStudentLevelPicker() {
  document.querySelector('#student-level-label').addEventListener('click', event => {
    event.preventDefault();
    studentLevelTrigger.click();
  });
  [...studentLevel.options].forEach((entry, index) => {
    const option = document.createElement('button');
    option.type = 'button';
    option.className = 'onboarding-select-option';
    option.setAttribute('role', 'option');
    option.id = `student-level-option-${index}`;
    option.dataset.value = entry.value;
    option.textContent = entry.textContent;
    option.addEventListener('click', () => {
      studentLevel.value = entry.value;
      studentLevel.dispatchEvent(new Event('change', { bubbles: true }));
      syncStudentLevelPicker();
      closeStudentLevelPicker();
      studentLevelTrigger.focus();
    });
    studentLevelOptions.append(option);
  });
  syncStudentLevelPicker();
  studentLevelTrigger.addEventListener('click', () => {
    const open = studentLevelOptions.hidden;
    studentLevelOptions.hidden = !open;
    studentLevelTrigger.setAttribute('aria-expanded', String(open));
    if (open) studentLevelOptions.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  });
  studentLevelTrigger.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') { closeStudentLevelPicker(); return; }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      studentLevelOptions.hidden = false;
      studentLevelTrigger.setAttribute('aria-expanded', 'true');
      const options = [...studentLevelOptions.querySelectorAll('[role="option"]')];
      const current = options.findIndex(option => option.dataset.value === studentLevel.value);
      options[(current + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length]?.focus();
    }
  });
  studentLevelOptions.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') { closeStudentLevelPicker(); studentLevelTrigger.focus(); }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const options = [...studentLevelOptions.querySelectorAll('[role="option"]')];
      const current = options.indexOf(document.activeElement);
      options[(current + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length]?.focus();
    }
  });
  document.addEventListener('click', (event) => {
    if (!document.querySelector('#student-level-picker').contains(event.target)) closeStudentLevelPicker();
  });
}

function initializeAdditionalPicker(id) {
  const select = document.querySelector(`#${id}`);
  const wrapper = document.createElement('div');
  wrapper.className = 'onboarding-custom-select';
  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'onboarding-select-trigger';
  trigger.id = `${id}-trigger`;
  trigger.setAttribute('role', 'combobox');
  trigger.setAttribute('aria-controls', `${id}-options`);
  trigger.setAttribute('aria-expanded', 'false');
  trigger.setAttribute('aria-haspopup', 'listbox');
  if (select.getAttribute('aria-describedby')) trigger.setAttribute('aria-describedby', select.getAttribute('aria-describedby'));
  const value = document.createElement('span');
  value.id = `${id}-value`;
  const chevron = document.createElement('span');
  chevron.className = 'onboarding-select-chevron';
  chevron.setAttribute('aria-hidden', 'true');
  trigger.append(value, chevron);
  const optionsPanel = document.createElement('div');
  optionsPanel.className = 'onboarding-select-options';
  optionsPanel.id = `${id}-options`;
  optionsPanel.setAttribute('role', 'listbox');
  optionsPanel.hidden = true;
  select.before(wrapper);
  wrapper.append(select, trigger, optionsPanel);
  select.tabIndex = -1;
  const label = select.closest('.onboarding-field').querySelector(`label[for="${id}"]`);
  label.id = `${id}-label`;
  label.addEventListener('click', event => { event.preventDefault(); trigger.click(); });
  trigger.setAttribute('aria-labelledby', `${id}-label ${id}-value`);
  optionsPanel.setAttribute('aria-labelledby', label.id);
  function close() { optionsPanel.hidden = true; trigger.setAttribute('aria-expanded', 'false'); }
  function sync() {
    value.textContent = select.selectedOptions[0]?.textContent || '';
    optionsPanel.replaceChildren();
    [...select.options].forEach((entry, index) => {
      const option = document.createElement('button');
      option.type = 'button';
      option.className = 'onboarding-select-option';
      option.setAttribute('role', 'option');
      option.setAttribute('aria-selected', String(entry.value === select.value));
      option.dataset.value = entry.value;
      option.id = `${id}-option-${index}`;
      option.textContent = entry.textContent;
      option.addEventListener('click', () => {
        select.value = entry.value;
        select.dispatchEvent(new Event('change', { bubbles: true }));
        sync(); close(); trigger.focus();
      });
      optionsPanel.append(option);
    });
  }
  trigger.addEventListener('click', () => {
    const open = optionsPanel.hidden;
    optionsPanel.hidden = !open;
    trigger.setAttribute('aria-expanded', String(open));
    if (open) optionsPanel.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  });
  function handleKeys(event) {
    if (event.key === 'Escape') { close(); trigger.focus(); return; }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      optionsPanel.hidden = false;
      trigger.setAttribute('aria-expanded', 'true');
      const options = [...optionsPanel.querySelectorAll('[role="option"]')];
      const current = options.indexOf(document.activeElement);
      const selected = options.findIndex(option => option.dataset.value === select.value);
      const index = current < 0 ? selected : current;
      options[(index + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length]?.focus();
    }
  }
  trigger.addEventListener('keydown', handleKeys);
  optionsPanel.addEventListener('keydown', handleKeys);
  document.addEventListener('click', event => { if (!wrapper.contains(event.target)) close(); });
  select.addEventListener('change', sync);
  additionalPickers.set(id, { sync, trigger });
  sync();
}

// ตรวจข้อมูลการศึกษาของบทบาทปัจจุบันและคืนช่องผิดช่องแรก
function validateEducationStep() {
  saveActiveRoleValues();
  const values = onboardingState.education[onboardingState.role];
  let fields;
  if (onboardingState.role === "student") {
    const gradeInput = values.level === "อื่น ๆ" ? studentGradeOther : studentGrade;
    fields = [
      [studentLevel, values.level, "กรุณาเลือกระดับการศึกษา", "student-level-error"],
      [gradeInput, values.level === "อื่น ๆ" ? values.gradeOther : values.grade, "กรุณากรอกระดับชั้น", values.level === "อื่น ๆ" ? "student-grade-other-error" : "student-grade-error"],
      [document.querySelector("#student-school"), values.school, "กรุณากรอกโรงเรียนหรือสถานศึกษา", "student-school-error"],
    ];
  } else if (onboardingState.role === "university") {
    fields = [
      [document.querySelector("#university-level"), values.level, "กรุณาเลือกระดับการศึกษา", "university-level-error"],
      [document.querySelector("#university-year"), values.year, "กรุณากรอกระดับชั้นหรือชั้นปี", "university-year-error"],
      [document.querySelector("#university-school"), values.school, "กรุณากรอกโรงเรียนหรือสถานศึกษา", "university-school-error"],
    ];
  } else {
    fields = [[document.querySelector("#general-status"), values.status, "กรุณาเลือกสถานะปัจจุบัน", "general-status-error"]];
  }
  const age = Number(ageInput.value);
  const ageError = !ageInput.value || !Number.isInteger(age) || age < 7 || age > 120
    ? uiText('กรุณากรอกอายุเป็นตัวเลข 7 ถึง 120 ปี') : '';
  setFieldError(ageInput, ageError, 'onboarding-age-error');
  let firstInvalid = ageError ? ageInput : null;
  fields.forEach(([input, value, message, errorId]) => {
    const error = value.trim().length === 0 ? message : "";
    setFieldError(input, error, errorId);
    if (error && !firstInvalid) firstInvalid = input === studentLevel ? studentLevelTrigger : additionalPickers.get(input.id)?.trigger || input;
  });
  if (onboardingState.role === 'university') {
    const year = Number(values.year);
    const yearError = !Number.isInteger(year) || year < 1 || year > 4
      ? uiText('กรุณาเลือกชั้นปี 1 ถึง 4')
      : '';
    setFieldError(document.querySelector('#university-year'), yearError, 'university-year-error');
    if (yearError && !firstInvalid) firstInvalid = additionalPickers.get('university-year')?.trigger;
  }
  return firstInvalid;
}

// อัปเดตตัวนับข้อความแนะนำตัว
function updateBioCounter() {
  document.querySelector("#bio-counter").textContent = `${bioInput.value.length}/200`;
  onboardingState.intro.bio = bioInput.value;
}

// แสดง error ของกลุ่มความสนใจเมื่อยังไม่ได้เลือกหัวข้อ
function validateIntroStep() {
  onboardingState.intro.bio = bioInput.value;
  onboardingState.intro.interests = interestInputs.filter((input) => input.checked).map((input) => input.value);
  interestsError.textContent = "";
  interestsError.hidden = true;
  interestInputs.forEach((input) => input.removeAttribute("aria-invalid"));
  return null;
}

// เปลี่ยนขั้น อัปเดต progress และนำ focus ไปยังหัวข้อใหม่
function goToStep(step, focusTarget = null) {
  onboardingState.step = step;
  stepSections.forEach((section, index) => {
    section.hidden = index + 1 !== step;
  });
  const description = uiFormat`ขั้นตอนที่ ${step} จาก 3 · ${stepNames[step]}`;
  progressBars.forEach((progressBar) => {
    progressBar.setAttribute("aria-valuenow", String(step));
    progressBar.setAttribute("aria-valuetext", description);
    progressBar.querySelector(".onboarding-progress-fill").dataset.step = String(step);
  });
  progressCopies.forEach((copy) => { copy.textContent = description; });
  if (step === 3) updateSummary();
  const heading = stepSections[step - 1].querySelector(".onboarding-heading");
  document.querySelector(".onboarding-card").setAttribute("aria-labelledby", heading.id);
  requestAnimationFrame(() => {
    (focusTarget || heading).focus();
    heading.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  });
}

// เพิ่มแถวสรุปด้วย textContent เพื่อไม่ตีความข้อความที่ผู้ใช้กรอกเป็น HTML
function appendSummaryRows(container, entries) {
  const list = document.createElement("dl");
  list.className = "onboarding-summary-list";
  entries.forEach(([label, value]) => {
    const row = document.createElement("div");
    row.className = "onboarding-summary-row";
    const term = document.createElement("dt");
    term.textContent = uiText(label);
    const detail = document.createElement("dd");
    detail.textContent = value || uiText("ไม่ได้ระบุ");
    row.append(term, detail);
    list.append(row);
  });
  container.append(list);
}

// สร้างสรุปข้อมูลปัจจุบันทั้งหมดก่อนแสดงขั้นยืนยัน
function updateSummary() {
  saveActiveRoleValues();
  onboardingState.intro.bio = bioInput.value;
  onboardingState.intro.interests = interestInputs.filter((input) => input.checked).map((input) => input.value);
  const container = document.querySelector("#onboarding-summary");
  container.replaceChildren();
  // ตัวอย่างการ์ดใช้ชื่อเล่นและชื่อผู้ใช้จากบัญชีที่สมัครจริง
  const verifiedProfile = currentAccount?.profile;
  const account = verifiedProfile && window.UniGoProfileStore.isCurrentAccountVerified(currentAccount.user.id)
    ? verifiedProfile
    : window.UniGoProfileStore.getVerifiedCurrentProfile();
  if (!account) {
    const status = document.createElement('p');
    status.setAttribute('role', 'status');
    status.textContent = uiText('กำลังตรวจสอบบัญชีก่อนแสดงข้อมูล');
    container.append(status);
    return;
  }
  const displayName = window.UniGoProfileStore.getDisplayName(account);
  const roleNames = { student: "นักเรียน", university: "นักศึกษา", general: "บุคคลทั่วไป" };
  const roleName = roleNames[onboardingState.role];
  const profile = document.createElement("article");
  profile.className = "onboarding-summary-profile";
  const cover = document.createElement("div");
  cover.className = "profile-cover";
  cover.setAttribute("aria-hidden", "true");
  if (account.coverUrl) {
    const image = document.createElement("img");
    image.src = account.coverUrl;
    image.alt = "";
    cover.append(image);
  }
  const body = document.createElement("div");
  body.className = "profile-card-content";
  const avatar = document.createElement("span");
  avatar.className = "profile-avatar";
  avatar.textContent = displayName.charAt(0) || "U";
  const avatarUrl = onboardingState.intro.photoUrl || account.avatarUrl;
  if (avatarUrl) {
    const image = document.createElement("img");
    image.className = "user-avatar-image";
    image.src = avatarUrl;
    image.alt = "รูปโปรไฟล์ของ " + displayName;
    avatar.replaceChildren(image);
  }
  const name = document.createElement("h2");
  name.className = "profile-name-line";
  const nickname = document.createElement("span");
  nickname.textContent = displayName;
  const role = document.createElement("span");
  role.className = "profile-role";
  role.dataset.role = roleName;
  role.textContent = uiText(roleName);
  name.append(nickname, " - ", role);
  const username = document.createElement("p");
  username.className = "profile-username";
  username.textContent = "@" + (account.username || "");
  const bio = document.createElement("p");
  bio.className = "profile-bio";
  bio.textContent = onboardingState.intro.bio;
  bio.hidden = !onboardingState.intro.bio;
  body.append(avatar, name, username, bio);
  profile.append(cover, body);
  container.append(profile);

  const education = onboardingState.education[onboardingState.role];
  let educationRows;
  if (onboardingState.role === "student") {
    educationRows = [
      ["บทบาท", roleNames.student],
      ["ระดับการศึกษา", education.level],
      ["ระดับชั้น", education.level === "อื่น ๆ" ? education.gradeOther : education.grade],
      ["โรงเรียนหรือสถานศึกษา", education.school],
    ];
  } else if (onboardingState.role === "university") {
    educationRows = [
      ["บทบาท", roleNames.university],
      ["ระดับการศึกษา", education.level],
      ["ระดับชั้นหรือชั้นปี", education.year],
      ["โรงเรียนหรือสถานศึกษา", education.school],
    ];
  } else {
    educationRows = [
      ["บทบาท", roleNames.general],
      ["ระดับการศึกษาสูงสุด", education.education],
      ["สถานะปัจจุบัน", education.status],
      ["สถานศึกษาล่าสุด", education.school],
    ];
  }
  const educationSection = document.createElement("section");
  educationSection.className = "onboarding-summary-section";
  const educationHeading = document.createElement("h2");
  educationHeading.textContent = uiText("ข้อมูลการศึกษา");
  educationSection.append(educationHeading);
  appendSummaryRows(educationSection, educationRows);
  container.append(educationSection);

  const interestSection = document.createElement("section");
  interestSection.className = "onboarding-summary-section";
  const interestHeading = document.createElement("h2");
  interestHeading.textContent = uiText("ความสนใจ");
  interestSection.append(interestHeading);
  appendSummaryRows(interestSection, [["หัวข้อที่สนใจ", onboardingState.intro.interests.join(", ") || uiText("ยังไม่เลือก (ความสนใจยังไม่บันทึกในระบบ)")]]);
  container.append(interestSection);
}

// แสดงหรือล้างข้อผิดพลาดของไฟล์รูปโปรไฟล์
function setPhotoError(message) {
  const error = document.querySelector("#profile-photo-error");
  error.textContent = uiText(message);
  error.hidden = message.length === 0;
  if (message) profileInput.setAttribute("aria-invalid", "true");
  else profileInput.removeAttribute("aria-invalid");
}

// ลบ URL ของรูปที่ไม่ถูกใช้งานอีกต่อไป
function revokePhotoUrl(url) {
  if (!url || !objectUrls.has(url)) return;
  URL.revokeObjectURL(url);
  objectUrls.delete(url);
}

// ตรวจไฟล์และรอให้รูปใหม่โหลดก่อนสลับ preview แล้วจึงคืน URL เก่า
async function handleProfilePhotoChange() {
  const file = profileInput.files[0];
  if (!file) return;
  const requestNumber = ++photoRequestNumber;
  const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
  if (!allowedTypes.includes(file.type)) {
    setPhotoError(uiText("กรุณาเลือกไฟล์ JPEG, PNG หรือ WebP"));
    profileInput.value = "";
    return;
  }
  if (file.size > 5 * 1024 * 1024) {
    setPhotoError(uiText("รูปโปรไฟล์ต้องมีขนาดไม่เกิน 5 MB"));
    profileInput.value = "";
    return;
  }
  const nextUrl = URL.createObjectURL(file);
  objectUrls.add(nextUrl);
  try {
    const probe = new Image();
    probe.src = nextUrl;
    if (probe.decode) await probe.decode();
    else await new Promise((resolve, reject) => {
      probe.onload = resolve;
      probe.onerror = reject;
    });
    if (requestNumber !== photoRequestNumber) {
      revokePhotoUrl(nextUrl);
      return;
    }
    const previousUrl = onboardingState.intro.photoUrl;
    profileImage.src = nextUrl;
    profileImage.hidden = false;
    profileAvatar.hidden = true;
    profileChooseButton.textContent = uiText("เปลี่ยนรูป");
    profileRemoveButton.hidden = false;
    onboardingState.intro.photoUrl = nextUrl;
    onboardingState.intro.photoFile = file;
    setPhotoError("");
    revokePhotoUrl(previousUrl);
  } catch {
    revokePhotoUrl(nextUrl);
    if (requestNumber === photoRequestNumber) setPhotoError(uiText("ไม่สามารถเปิดรูปนี้ได้ กรุณาเลือกไฟล์รูปภาพอีกครั้ง"));
  } finally {
    profileInput.value = "";
  }
}

// ลบรูปปัจจุบันและคืนหน่วยความจำที่ URL ใช้
function removeProfilePhoto() {
  photoRequestNumber += 1;
  const previousUrl = onboardingState.intro.photoUrl;
  onboardingState.intro.photoUrl = "";
  onboardingState.intro.photoFile = null;
  onboardingState.intro.photoRemoved = true;
  profileImage.removeAttribute("src");
  profileImage.hidden = true;
  profileAvatar.hidden = false;
  profileChooseButton.textContent = uiText("เลือกรูป");
  profileRemoveButton.hidden = true;
  profileInput.value = "";
  setPhotoError("");
  revokePhotoUrl(previousUrl);
}

// ตรวจข้อมูลทุกขั้นก่อนพาไปหน้าชุมชน
async function handleConfirmSubmit(event) {
  event.preventDefault();
  const educationError = validateEducationStep();
  if (educationError) {
    goToStep(1, educationError);
    return;
  }
  const introError = validateIntroStep();
  if (introError) {
    goToStep(2, introError);
    return;
  }
  const button = confirmForm.querySelector('[type="submit"]');
  if (button.disabled) return;
  if (!currentAccount) {
    const next = `${window.location.pathname}${window.location.search}`;
    window.location.assign(`/frontend/index.html?next=${encodeURIComponent(next)}`);
    return;
  }
  button.disabled = true;
  let status = document.querySelector('#confirm-save-status');
  if (!status) {
    status = document.createElement('p');
    status.id = 'confirm-save-status';
    status.setAttribute('role', 'status');
    confirmForm.append(status);
  }
  status.textContent = uiText('กำลังบันทึกโปรไฟล์…');
  try {
    saveActiveRoleValues();
    const education = onboardingState.education[onboardingState.role];
    const profileFields = { bio: bioInput.value.trim() || null };
    if (onboardingState.role === 'general') profileFields.statusText = education.status.trim() || null;
    await window.UniGoAuth.updateMyProfile(profileFields);
    if (onboardingState.intro.photoFile) await window.UniGoAuth.uploadAvatar(onboardingState.intro.photoFile);
    else if (onboardingState.intro.photoRemoved) await window.UniGoAuth.deleteAvatar();

    const onboarding = {
      educationType: { student: 'school', university: 'university', general: 'general' }[onboardingState.role],
      age: Number(ageInput.value),
    };
    if (onboardingState.role === 'student') {
      onboarding.schoolName = education.school.trim();
      onboarding.gradeLevel = (education.level === 'อื่น ๆ' ? education.gradeOther : education.grade).trim();
    } else if (onboardingState.role === 'university') {
      onboarding.universityName = education.school.trim();
      onboarding.universityYear = Number(education.year);
    } else if (education.school.trim()) {
      onboarding.schoolName = education.school.trim();
    }
    const savedAccount = await window.UniGoAuth.completeOnboarding(onboarding);
    if (savedAccount.user.id !== currentAccount.user.id || !savedAccount.onboardingComplete) {
      throw new Error(uiText('เซิร์ฟเวอร์ยังไม่ยืนยันการตั้งค่าบัญชี'));
    }
    currentAccount = savedAccount;
    window.location.assign(window.UniGoRoutes.home.replace(/ /g, "%20"));
  } catch (error) {
    if (error?.message === 'Invalid age.' || error?.code === 'INVALID_AGE') {
      status.textContent = '';
      setFieldError(ageInput, uiText('ระบบไม่ยอมรับอายุที่กรอก กรุณาตรวจสอบและลองอีกครั้ง'), 'onboarding-age-error');
      goToStep(1, ageInput);
      return;
    }
    status.textContent = error?.message || uiText('บันทึกไม่ได้ กรุณาลองอีกครั้ง ข้อมูลที่กรอกยังอยู่');
  } finally {
    button.disabled = false;
  }
}

// คืน Object URL เมื่อผู้ใช้ออกจากหน้าเพื่อไม่ให้ค้างในหน่วยความจำ
function cleanUpPhotoUrls() {
  objectUrls.forEach((url) => URL.revokeObjectURL(url));
  objectUrls.clear();
}

// ล้างระดับชั้นและข้อความผิดพลาดเมื่อเปลี่ยนระดับการศึกษา
function handleStudentLevelChange() {
  studentGradeOther.value = "";
  setFieldError(studentGrade, "", "student-grade-error");
  setFieldError(studentGradeOther, "", "student-grade-other-error");
  updateStudentGradeOptions(true);
  saveActiveRoleValues();
}

// ตรวจข้อมูลการศึกษาก่อนเปิดขั้นแนะนำตัว
function handleEducationSubmit(event) {
  event.preventDefault();
  const firstInvalid = validateEducationStep();
  if (firstInvalid) firstInvalid.focus();
  else goToStep(2);
}

// ตรวจความสนใจก่อนเปิดขั้นตรวจสอบ
function handleIntroSubmit(event) {
  event.preventDefault();
  const firstInvalid = validateIntroStep();
  if (firstInvalid) firstInvalid.focus();
  else goToStep(3);
}

// อัปเดตรายการความสนใจและล้าง error เมื่อมีการเลือก
function handleInterestChange() {
  onboardingState.intro.interests = interestInputs.filter((interest) => interest.checked).map((interest) => interest.value);
  if (onboardingState.intro.interests.length > 0) validateIntroStep();
}

// ไปยังขั้นที่ระบุจากปุ่มย้อนกลับหรือแก้ไข
function handleStepButtonClick(event) {
  goToStep(Number(event.currentTarget.dataset.goStep));
}

// เปิดตัวเลือกรูปจากปุ่มที่มองเห็นได้
function handleProfileChooseClick() {
  profileInput.click();
}

document.querySelectorAll('input[name="onboarding-role"]').forEach((input) => input.addEventListener("change", handleRoleChange));
studentLevel.addEventListener("change", handleStudentLevelChange);
initializeStudentLevelPicker();
['student-grade', 'university-level', 'university-year', 'general-education', 'general-status'].forEach(initializeAdditionalPicker);
educationForm.addEventListener("input", saveActiveRoleValues);
educationForm.addEventListener("change", saveActiveRoleValues);
educationForm.addEventListener("submit", handleEducationSubmit);
introForm.addEventListener("submit", handleIntroSubmit);
confirmForm.addEventListener("submit", handleConfirmSubmit);
document.querySelectorAll("[data-go-step]").forEach((button) => button.addEventListener("click", handleStepButtonClick));
bioInput.addEventListener("input", updateBioCounter);
interestInputs.forEach((input) => input.addEventListener("change", handleInterestChange));
profileChooseButton.addEventListener("click", handleProfileChooseClick);
profileInput.addEventListener("change", handleProfilePhotoChange);
profileRemoveButton.addEventListener("click", removeProfilePhoto);
window.addEventListener("pagehide", cleanUpPhotoUrls);

async function initializeOnboarding() {
  try {
    currentAccount = await window.UniGoAuth.getCurrentAccount({ allowAdminWithoutProfile: true });
    if (currentAccount.user.role === 'admin') {
      window.location.replace('/frontend/admin.html');
      return;
    }
    const profile = currentAccount.profile;
    ageInput.value = profile.age ? String(profile.age) : '';
    bioInput.value = profile.bio || '';
    updateBioCounter();
    if (profile.avatarUrl) {
      onboardingState.intro.photoUrl = profile.avatarUrl;
      profileImage.src = profile.avatarUrl;
      profileImage.hidden = false;
      profileAvatar.hidden = true;
      profileChooseButton.textContent = uiText('เปลี่ยนรูป');
      profileRemoveButton.hidden = false;
    }
    const role = { school: 'student', university: 'university', general: 'general' }[profile.educationType];
    if (role) {
      onboardingState.role = role;
      document.querySelector(`input[name="onboarding-role"][value="${role}"]`).checked = true;
      Object.entries(rolePanels).forEach(([key, panel]) => { panel.hidden = key !== role; });
      document.querySelectorAll('.onboarding-role-option').forEach((option) => {
        option.classList.toggle('is-selected', option.querySelector('input').checked);
      });
      if (role === 'student') {
        const gradeValue = profile.gradeLevel || '';
        const detectedLevel = Object.entries(gradeOptions).find(([, grades]) => grades.includes(gradeValue))?.[0] || 'อื่น ๆ';
        studentLevel.value = detectedLevel;
        syncStudentLevelPicker();
        updateStudentGradeOptions(false);
        if (detectedLevel === 'อื่น ๆ') studentGradeOther.value = gradeValue;
        else studentGrade.value = gradeValue;
        additionalPickers.get('student-grade')?.sync();
        document.querySelector('#student-school').value = profile.schoolName || '';
        onboardingState.education.student.level = detectedLevel;
        onboardingState.education.student.grade = detectedLevel === 'อื่น ๆ' ? '' : gradeValue;
        onboardingState.education.student.gradeOther = detectedLevel === 'อื่น ๆ' ? gradeValue : '';
        onboardingState.education.student.school = profile.schoolName || '';
      } else if (role === 'university') {
        document.querySelector('#university-year').value = profile.universityYear ? String(profile.universityYear) : '';
        additionalPickers.get('university-year')?.sync();
        document.querySelector('#university-school').value = profile.universityName || '';
        onboardingState.education.university.year = profile.universityYear ? String(profile.universityYear) : '';
        onboardingState.education.university.school = profile.universityName || '';
      } else {
        document.querySelector('#general-status').value = profile.statusText || '';
        additionalPickers.get('general-status')?.sync();
        document.querySelector('#general-school').value = profile.schoolName || '';
        onboardingState.education.general.status = profile.statusText || '';
        onboardingState.education.general.school = profile.schoolName || '';
      }
    }
  } catch (error) {
    const status = document.querySelector('#onboarding-load-status');
    if (status) status.textContent = error.message || uiText('โหลดข้อมูลบัญชีไม่สำเร็จ กรุณาลองใหม่');
  }
}

initializeOnboarding();
