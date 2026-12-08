// สารบัญฟังก์ชันในไฟล์นี้
// บันทึกและเปลี่ยนข้อมูล
//   saveActiveRoleValues, restoreRoleValues, updateStudentGradeOptions, setFieldError
//   setPhotoError, removeProfilePhoto
// เหตุการณ์และการเปิดปิดหน้าต่าง
//   handleRoleChange, closeStudentLevelPicker, initializeStudentLevelPicker, initializeAdditionalPicker
//   close, handleKeys, handleProfilePhotoChange, handleConfirmSubmit
//   handleStudentLevelChange, handleEducationSubmit, handleIntroSubmit, handleInterestChange
//   handleStepButtonClick, handleProfileChooseClick, initializeOnboarding
// สถานะ ตัวกรอง และข้อมูลประกอบ
//   syncStudentLevelPicker, sync, goToStep, revokePhotoUrl
//   cleanUpPhotoUrls
// ตรวจข้อมูลและสิทธิ์
//   validateEducationStep, validateIntroStep
// แสดงผลและสร้างส่วนหน้าจอ
//   updateBioCounter, appendSummaryRows, updateSummary

// จัดขั้นตอนกรอกข้อมูลเริ่มต้นและตรวจสอบก่อนยืนยัน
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
  // ถ้า onboardingState.role เท่ากับ “student” ให้ทำคำสั่งในเงื่อนไขนี้
  if (onboardingState.role === "student") {
    // เก็บ ออบเจ็กต์ที่รวม level, grade, gradeOther, school ไว้ใน onboardingState.education.student
    onboardingState.education.student = {
      level: studentLevel.value,
      grade: studentGrade.value,
      gradeOther: studentGradeOther.value,
      school: document.querySelector("#student-school").value,
    };
  } else if (onboardingState.role === "university") {
    // เก็บ ออบเจ็กต์ที่รวม level, year, school ไว้ใน onboardingState.education.university
    onboardingState.education.university = {
      level: document.querySelector("#university-level").value,
      year: document.querySelector("#university-year").value,
      school: document.querySelector("#university-school").value,
    };
  } else {
    // เก็บ ออบเจ็กต์ที่รวม education, status, school ไว้ใน onboardingState.education.general
    onboardingState.education.general = {
      education: document.querySelector("#general-education").value,
      status: document.querySelector("#general-status").value,
      school: document.querySelector("#general-school").value,
    };
  }
}

// เติมค่าของบทบาทกลับลงฟอร์มเมื่อสลับบทบาท
function restoreRoleValues(role) {
  // ค่าที่รับมา: role

  // เก็บ ค่า onboardingState.education[role] ไว้ใน values
  const values = onboardingState.education[role];
  // ถ้า role เท่ากับ “student” ให้ทำคำสั่งในเงื่อนไขนี้
  if (role === "student") {
    // เติมค่าของช่อง studentLevel ด้วย ค่า values.level
    studentLevel.value = values.level;
    // เรียก syncStudentLevelPicker() เพื่อปรับตัวเลือกระดับการศึกษาให้ตรงกับค่าจริง
    syncStudentLevelPicker();
    // เรียก updateStudentGradeOptions() เพื่อปรับตัวเลือกระดับชั้นให้สัมพันธ์กับระดับการศึกษาที่เลือก
    updateStudentGradeOptions(false);
    // เติมค่าของช่อง studentGrade ด้วย ค่า values.grade
    studentGrade.value = values.grade;
    additionalPickers.get('student-grade')?.sync();
    // เติมค่าของช่อง studentGradeOther ด้วย ค่า values.gradeOther
    studentGradeOther.value = values.gradeOther;
    // เติมค่าของช่อง document.querySelector("#student-school") ด้วย ค่า values.school
    document.querySelector("#student-school").value = values.school;
  } else if (role === "university") {
    // เติมค่าของช่อง document.querySelector("#university-level") ด้วย ค่า values.level
    document.querySelector("#university-level").value = values.level;
    // เติมค่าของช่อง document.querySelector("#university-year") ด้วย ค่า values.year
    document.querySelector("#university-year").value = values.year;
    additionalPickers.get('university-level')?.sync();
    additionalPickers.get('university-year')?.sync();
    // เติมค่าของช่อง document.querySelector("#university-school") ด้วย ค่า values.school
    document.querySelector("#university-school").value = values.school;
  } else {
    // เติมค่าของช่อง document.querySelector("#general-education") ด้วย ค่า values.education
    document.querySelector("#general-education").value = values.education;
    // เติมค่าของช่อง document.querySelector("#general-status") ด้วย ค่า values.status
    document.querySelector("#general-status").value = values.status;
    additionalPickers.get('general-education')?.sync();
    additionalPickers.get('general-status')?.sync();
    // เติมค่าของช่อง document.querySelector("#general-school") ด้วย ค่า values.school
    document.querySelector("#general-school").value = values.school;
  }
  // เรียก saveActiveRoleValues() เพื่อบันทึกค่าจากฟอร์มตามบทบาทที่กำลังเลือก
  saveActiveRoleValues();
}

// ปรับตัวเลือกระดับชั้นให้สัมพันธ์กับระดับการศึกษาที่เลือก
function updateStudentGradeOptions(clearSelection = true) {
  // ค่าที่รับมา: clearSelection

  // เก็บ ค่าที่กรอกจาก studentLevel ไว้ใน level
  const level = studentLevel.value;
  // เก็บ ค่า gradeOptions[level] ถ้าเป็นค่าว่างหรือ false จึงใช้ รายการว่างสำหรับเก็บข้อมูล ไว้ใน options
  const options = gradeOptions[level] || [];
  // เก็บ ค่าที่เลือกตามเงื่อนไข clearSelection เป็นจริงหรือมีค่า ไว้ใน previousGrade
  const previousGrade = clearSelection ? "" : studentGrade.value;
  // แทนเนื้อหาเดิมของ studentGrade ด้วย new Option(uiText("เลือกระดับชั้น"), "")
  studentGrade.replaceChildren(new Option(uiText("เลือกระดับชั้น"), ""));
  // ทำคำสั่งด้านในทีละรายการของ options
  options.forEach((grade) => studentGrade.add(new Option(uiText(grade), grade)));
  // กำหนดว่าจะแสดงหรือซ่อน studentGradeSelectWrap ตาม level === "อื่น ๆ"
  studentGradeSelectWrap.hidden = level === "อื่น ๆ";
  // กำหนดว่าจะแสดงหรือซ่อน studentGradeOtherWrap ตาม level !== "อื่น ๆ"
  studentGradeOtherWrap.hidden = level !== "อื่น ๆ";
  // เก็บ level !== "อื่น ๆ" ไว้ใน studentGrade.required
  studentGrade.required = level !== "อื่น ๆ";
  // เก็บ level === "อื่น ๆ" ไว้ใน studentGradeOther.required
  studentGradeOther.required = level === "อื่น ๆ";
  // ถ้า level เท่ากับ “อื่น ๆ” ให้ทำคำสั่งในเงื่อนไขนี้
  if (level === "อื่น ๆ") {
    // ล้างค่าที่กรอกในช่อง studentGrade
    studentGrade.value = "";
  } else {
    // เติมค่าของช่อง studentGrade ด้วย ค่าที่เลือกตามเงื่อนไข options.includes(previousGrade) เป็นจริงหรือมีค่า
    studentGrade.value = options.includes(previousGrade) ? previousGrade : "";
    // ถ้า previousGrade เป็นจริงหรือมีค่า และ options.includes(previousGrade) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (previousGrade && !options.includes(previousGrade)) {
      // ล้างข้อความที่แสดงใน document.querySelector("#student-grade-error")
      document.querySelector("#student-grade-error").textContent = "";
      // ตั้ง document.querySelector("#student-grade-error").hidden เป็น true เพื่อซ่อนส่วนนี้
      document.querySelector("#student-grade-error").hidden = true;
      // เอาคุณสมบัติ “aria-invalid” ออกจาก studentGrade
      studentGrade.removeAttribute("aria-invalid");
    }
  }
  additionalPickers.get('student-grade')?.sync();
}

// เปลี่ยนบทบาทพร้อมรักษาค่าที่กรอกไว้แยกตามบทบาท
function handleRoleChange(event) {
  // ค่าที่รับมา: event = ข้อมูลเหตุการณ์ที่ผู้ใช้ทำ

  // เก็บ ค่าที่กรอกจาก event.target ไว้ใน selectedRole
  const selectedRole = event.target.value;
  // ถ้า rolePanels[selectedRole] เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
  if (!rolePanels[selectedRole]) return;
  // เรียก saveActiveRoleValues() เพื่อบันทึกค่าจากฟอร์มตามบทบาทที่กำลังเลือก
  saveActiveRoleValues();
  // เก็บค่าจาก selectedRole ไว้ใน onboardingState.role
  onboardingState.role = selectedRole;
  // ทำคำสั่งด้านในทีละรายการของ Object.entries(rolePanels)
  Object.entries(rolePanels).forEach(([role, panel]) => {
    // กำหนดว่าจะแสดงหรือซ่อน panel ตาม role !== selectedRole
    panel.hidden = role !== selectedRole;
  });
  // ทำคำสั่งด้านในทีละรายการของ document.querySelectorAll(".onboarding-role-option")
  document.querySelectorAll(".onboarding-role-option").forEach((option) => {
    // สลับคลาส “is-selected” ของ option เพื่ออัปเดตหน้าตาหรือสถานะ
    option.classList.toggle("is-selected", option.querySelector("input").checked);
  });
  // สลับคลาส “is-general” ของ roleQuestion เพื่ออัปเดตหน้าตาหรือสถานะ
  roleQuestion.classList.toggle("is-general", selectedRole === "general");
  // ใส่ ค่าที่เลือกตามเงื่อนไข selectedRole เท่ากับ “general” เป็นข้อความที่แสดงใน roleQuestion
  roleQuestion.textContent = selectedRole === "general"
    ? uiText("บอกเราเกี่ยวกับพื้นฐานและสถานะปัจจุบันของคุณ")
    : selectedRole === "university"
      ? uiText("คุณกำลังศึกษาอยู่ในระดับใด?")
      : uiText("คุณกำลังศึกษาอยู่ในระดับใด?");
  // เรียก restoreRoleValues() เพื่อเติมค่าของบทบาทกลับลงฟอร์มเมื่อสลับบทบาท
  restoreRoleValues(selectedRole);
}

// แสดง error ใกล้ช่องและอัปเดตสถานะสำหรับ screen reader
function setFieldError(input, message, errorId) {
  // ค่าที่รับมา: input = ช่องกรอกที่จะตรวจ / message = ข้อความที่จะใช้แจ้งผล / errorId

  // หาส่วนของหน้าเว็บที่ตรงกับ `#${errorId}` จาก document แล้วเก็บไว้ใน error
  const error = document.querySelector(`#${errorId}`);
  // ใส่ เรียก uiText() โดยส่ง message เป็นข้อความที่แสดงใน error
  error.textContent = uiText(message);
  // กำหนดว่าจะแสดงหรือซ่อน error ตาม message.length === 0
  error.hidden = message.length === 0;
  // ถ้า message เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
  if (message) input.setAttribute("aria-invalid", "true");
  else input.removeAttribute("aria-invalid");
}

// ปรับตัวเลือกระดับการศึกษาให้ตรงกับค่าจริง
function syncStudentLevelPicker() {
  // ใส่ studentLevel.selectedOptions[0]?.textContent ถ้าเป็นค่าว่างหรือ false จึงใช้ เรียก uiText() โดยส่ง “เลือกระดับการศึกษา” เป็นข้อความที่แสดงใน studentLevelValue
  studentLevelValue.textContent = studentLevel.selectedOptions[0]?.textContent || uiText('เลือกระดับการศึกษา');
  // ทำคำสั่งด้านในทีละรายการของ studentLevelOptions.querySelectorAll('[role="option"]')
  studentLevelOptions.querySelectorAll('[role="option"]').forEach((option) => {
    // กำหนดคุณสมบัติ “aria-selected” ของ option เป็น String(option.dataset.value === studentLevel.value)
    option.setAttribute('aria-selected', String(option.dataset.value === studentLevel.value));
  });
}

// ปิดรายการเลือกระดับการศึกษา
function closeStudentLevelPicker() {
  // ตั้ง studentLevelOptions.hidden เป็น true เพื่อซ่อนส่วนนี้
  studentLevelOptions.hidden = true;
  // กำหนดคุณสมบัติ “aria-expanded” ของ studentLevelTrigger เป็น “false”
  studentLevelTrigger.setAttribute('aria-expanded', 'false');
}

// เตรียมตัวเลือกระดับการศึกษาและการกดแป้นพิมพ์
function initializeStudentLevelPicker() {
  // เมื่อกดที่ document.querySelector('#student-level-label') ให้ทำคำสั่งในฟังก์ชันด้านใน
  document.querySelector('#student-level-label').addEventListener('click', event => {
    // หยุดพฤติกรรมปกติของเบราว์เซอร์ เช่น ส่งฟอร์มแล้วโหลดหน้าใหม่
    event.preventDefault();
    // เรียก studentLevelTrigger.click()
    studentLevelTrigger.click();
  });
  // ทำคำสั่งด้านในทีละรายการของ [...studentLevel.options]
  [...studentLevel.options].forEach((entry, index) => {
    // สร้างแท็ก “button” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน option
    const option = document.createElement('button');
    // เปลี่ยนชนิดของ option เป็น “button”
    option.type = 'button';
    // กำหนดคลาสให้ option เพื่อใช้จัดหน้าตาด้วย CSS
    option.className = 'onboarding-select-option';
    // กำหนดคุณสมบัติ “role” ของ option เป็น “option”
    option.setAttribute('role', 'option');
    // เก็บ ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...} ไว้ใน option.id
    option.id = `student-level-option-${index}`;
    // เติมค่าของช่อง option.dataset ด้วย ค่าที่กรอกจาก entry
    option.dataset.value = entry.value;
    // ใส่ ข้อความที่แสดงใน entry เป็นข้อความที่แสดงใน option
    option.textContent = entry.textContent;
    // เมื่อกดที่ option ให้ทำคำสั่งในฟังก์ชันด้านใน
    option.addEventListener('click', () => {
      // เติมค่าของช่อง studentLevel ด้วย ค่าที่กรอกจาก entry
      studentLevel.value = entry.value;
      // แจ้งเหตุการณ์ให้ส่วนอื่นที่รอฟังจาก studentLevel ทำงานต่อ
      studentLevel.dispatchEvent(new Event('change', { bubbles: true }));
      // เรียก syncStudentLevelPicker() เพื่อปรับตัวเลือกระดับการศึกษาให้ตรงกับค่าจริง
      syncStudentLevelPicker();
      // เรียก closeStudentLevelPicker() เพื่อปิดรายการเลือกระดับการศึกษา
      closeStudentLevelPicker();
      // ย้ายจุดกรอกหรือจุดกดไปที่ studentLevelTrigger เพื่อให้ใช้งานต่อได้ทันที
      studentLevelTrigger.focus();
    });
    // เพิ่ม option ลงใน studentLevelOptions
    studentLevelOptions.append(option);
  });
  // เรียก syncStudentLevelPicker() เพื่อปรับตัวเลือกระดับการศึกษาให้ตรงกับค่าจริง
  syncStudentLevelPicker();
  // เมื่อกดที่ studentLevelTrigger ให้ทำคำสั่งในฟังก์ชันด้านใน
  studentLevelTrigger.addEventListener('click', () => {
    // เก็บ สถานะซ่อนของ studentLevelOptions ไว้ใน open
    const open = studentLevelOptions.hidden;
    // ถ้า open มีค่าให้แสดง studentLevelOptions ถ้าค่าว่างหรือ false ให้ซ่อน
    studentLevelOptions.hidden = !open;
    // กำหนดคุณสมบัติ “aria-expanded” ของ studentLevelTrigger เป็น String(open)
    studentLevelTrigger.setAttribute('aria-expanded', String(open));
    // ถ้า open เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (open) studentLevelOptions.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  });
  // เมื่อกดแป้นพิมพ์ที่ studentLevelTrigger ให้ทำคำสั่งในฟังก์ชันด้านใน
  studentLevelTrigger.addEventListener('keydown', (event) => {
    // ถ้า event.key เท่ากับ “Escape” ให้ทำคำสั่งในเงื่อนไขนี้
    if (event.key === 'Escape') { closeStudentLevelPicker(); return; }
    // ถ้า event.key เท่ากับ “ArrowDown” หรือ event.key เท่ากับ “ArrowUp” ให้ทำคำสั่งในเงื่อนไขนี้
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      // หยุดพฤติกรรมปกติของเบราว์เซอร์ เช่น ส่งฟอร์มแล้วโหลดหน้าใหม่
      event.preventDefault();
      // ตั้ง studentLevelOptions.hidden เป็น false เพื่อแสดงส่วนนี้
      studentLevelOptions.hidden = false;
      // กำหนดคุณสมบัติ “aria-expanded” ของ studentLevelTrigger เป็น “true”
      studentLevelTrigger.setAttribute('aria-expanded', 'true');
      // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน options
      const options = [...studentLevelOptions.querySelectorAll('[role="option"]')];
      // หาตำแหน่งรายการที่ตรงเงื่อนไขใน options แล้วเก็บไว้ใน current
      const current = options.findIndex(option => option.dataset.value === studentLevel.value);
      options[(current + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length]?.focus();
    }
  });
  // เมื่อกดแป้นพิมพ์ที่ studentLevelOptions ให้ทำคำสั่งในฟังก์ชันด้านใน
  studentLevelOptions.addEventListener('keydown', (event) => {
    // ถ้า event.key เท่ากับ “Escape” ให้ทำคำสั่งในเงื่อนไขนี้
    if (event.key === 'Escape') { closeStudentLevelPicker(); studentLevelTrigger.focus(); }
    // ถ้า event.key เท่ากับ “ArrowDown” หรือ event.key เท่ากับ “ArrowUp” ให้ทำคำสั่งในเงื่อนไขนี้
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      // หยุดพฤติกรรมปกติของเบราว์เซอร์ เช่น ส่งฟอร์มแล้วโหลดหน้าใหม่
      event.preventDefault();
      // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน options
      const options = [...studentLevelOptions.querySelectorAll('[role="option"]')];
      // เรียก options.indexOf() โดยส่ง document.activeElement แล้วเก็บผลไว้ใน current
      const current = options.indexOf(document.activeElement);
      options[(current + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length]?.focus();
    }
  });
  // เมื่อกดที่ document ให้ทำคำสั่งในฟังก์ชันด้านใน
  document.addEventListener('click', (event) => {
    // ถ้า document.querySelector('#student-level-picker').contains(event.target) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!document.querySelector('#student-level-picker').contains(event.target)) closeStudentLevelPicker();
  });
}

// เตรียมช่องเลือกเพิ่มเติมให้ใช้กับฟอร์มได้
function initializeAdditionalPicker(id) {
  // ค่าที่รับมา: id = รหัสรายการ

  // หาส่วนของหน้าเว็บที่ตรงกับ `#${id}` จาก document แล้วเก็บไว้ใน select
  const select = document.querySelector(`#${id}`);
  // สร้างแท็ก “div” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน wrapper
  const wrapper = document.createElement('div');
  // กำหนดคลาสให้ wrapper เพื่อใช้จัดหน้าตาด้วย CSS
  wrapper.className = 'onboarding-custom-select';
  // สร้างแท็ก “button” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน trigger
  const trigger = document.createElement('button');
  // เปลี่ยนชนิดของ trigger เป็น “button”
  trigger.type = 'button';
  // กำหนดคลาสให้ trigger เพื่อใช้จัดหน้าตาด้วย CSS
  trigger.className = 'onboarding-select-trigger';
  // เก็บ ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...} ไว้ใน trigger.id
  trigger.id = `${id}-trigger`;
  // กำหนดคุณสมบัติ “role” ของ trigger เป็น “combobox”
  trigger.setAttribute('role', 'combobox');
  // กำหนดคุณสมบัติ “aria-controls” ของ trigger เป็น `${id}-options`
  trigger.setAttribute('aria-controls', `${id}-options`);
  // กำหนดคุณสมบัติ “aria-expanded” ของ trigger เป็น “false”
  trigger.setAttribute('aria-expanded', 'false');
  // กำหนดคุณสมบัติ “aria-haspopup” ของ trigger เป็น “listbox”
  trigger.setAttribute('aria-haspopup', 'listbox');
  // ถ้า select.getAttribute('aria-describedby') เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
  if (select.getAttribute('aria-describedby')) trigger.setAttribute('aria-describedby', select.getAttribute('aria-describedby'));
  // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน value
  const value = document.createElement('span');
  // เก็บ ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...} ไว้ใน value.id
  value.id = `${id}-value`;
  // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน chevron
  const chevron = document.createElement('span');
  // กำหนดคลาสให้ chevron เพื่อใช้จัดหน้าตาด้วย CSS
  chevron.className = 'onboarding-select-chevron';
  // กำหนดคุณสมบัติ “aria-hidden” ของ chevron เป็น “true”
  chevron.setAttribute('aria-hidden', 'true');
  // เพิ่ม value, chevron ลงใน trigger
  trigger.append(value, chevron);
  // สร้างแท็ก “div” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน optionsPanel
  const optionsPanel = document.createElement('div');
  // กำหนดคลาสให้ optionsPanel เพื่อใช้จัดหน้าตาด้วย CSS
  optionsPanel.className = 'onboarding-select-options';
  // เก็บ ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...} ไว้ใน optionsPanel.id
  optionsPanel.id = `${id}-options`;
  // กำหนดคุณสมบัติ “role” ของ optionsPanel เป็น “listbox”
  optionsPanel.setAttribute('role', 'listbox');
  // ตั้ง optionsPanel.hidden เป็น true เพื่อซ่อนส่วนนี้
  optionsPanel.hidden = true;
  // เรียก select.before() โดยส่ง wrapper
  select.before(wrapper);
  // เพิ่ม select, trigger, optionsPanel ลงใน wrapper
  wrapper.append(select, trigger, optionsPanel);
  // เก็บ -1 ไว้ใน select.tabIndex
  select.tabIndex = -1;
  // หาส่วนของหน้าเว็บที่ตรงกับ `label[for="${id}"]` จาก select.closest('.onboarding-field') แล้วเก็บไว้ใน label
  const label = select.closest('.onboarding-field').querySelector(`label[for="${id}"]`);
  // เก็บ ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...} ไว้ใน label.id
  label.id = `${id}-label`;
  // เมื่อกดที่ label ให้ทำคำสั่งในฟังก์ชันด้านใน
  label.addEventListener('click', event => { event.preventDefault(); trigger.click(); });
  // กำหนดคุณสมบัติ “aria-labelledby” ของ trigger เป็น `${id}-label ${id}-value`
  trigger.setAttribute('aria-labelledby', `${id}-label ${id}-value`);
  // กำหนดคุณสมบัติ “aria-labelledby” ของ optionsPanel เป็น label.id
  optionsPanel.setAttribute('aria-labelledby', label.id);
  // ปิดรายการตัวเลือกที่กำลังแสดง
  function close() { optionsPanel.hidden = true; trigger.setAttribute('aria-expanded', 'false'); }
  // ปรับข้อความที่แสดงให้ตรงกับค่าที่เลือกจริง
  function sync() {
    // ใส่ select.selectedOptions[0]?.textContent ถ้าเป็นค่าว่างหรือ false จึงใช้ “” เป็นข้อความที่แสดงใน value
    value.textContent = select.selectedOptions[0]?.textContent || '';
    // ล้างเนื้อหาที่อยู่ภายใน optionsPanel
    optionsPanel.replaceChildren();
    // ทำคำสั่งด้านในทีละรายการของ [...select.options]
    [...select.options].forEach((entry, index) => {
      // สร้างแท็ก “button” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน option
      const option = document.createElement('button');
      // เปลี่ยนชนิดของ option เป็น “button”
      option.type = 'button';
      // กำหนดคลาสให้ option เพื่อใช้จัดหน้าตาด้วย CSS
      option.className = 'onboarding-select-option';
      // กำหนดคุณสมบัติ “role” ของ option เป็น “option”
      option.setAttribute('role', 'option');
      // กำหนดคุณสมบัติ “aria-selected” ของ option เป็น String(entry.value === select.value)
      option.setAttribute('aria-selected', String(entry.value === select.value));
      // เติมค่าของช่อง option.dataset ด้วย ค่าที่กรอกจาก entry
      option.dataset.value = entry.value;
      // เก็บ ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...} ไว้ใน option.id
      option.id = `${id}-option-${index}`;
      // ใส่ ข้อความที่แสดงใน entry เป็นข้อความที่แสดงใน option
      option.textContent = entry.textContent;
      // เมื่อกดที่ option ให้ทำคำสั่งในฟังก์ชันด้านใน
      option.addEventListener('click', () => {
        // เติมค่าของช่อง select ด้วย ค่าที่กรอกจาก entry
        select.value = entry.value;
        // แจ้งเหตุการณ์ให้ส่วนอื่นที่รอฟังจาก select ทำงานต่อ
        select.dispatchEvent(new Event('change', { bubbles: true }));
        // เรียก sync() เพื่อปรับข้อความที่แสดงให้ตรงกับค่าที่เลือกจริง
        sync(); close(); trigger.focus();
      });
      // เพิ่ม option ลงใน optionsPanel
      optionsPanel.append(option);
    });
  }
  // เมื่อกดที่ trigger ให้ทำคำสั่งในฟังก์ชันด้านใน
  trigger.addEventListener('click', () => {
    // เก็บ สถานะซ่อนของ optionsPanel ไว้ใน open
    const open = optionsPanel.hidden;
    // ถ้า open มีค่าให้แสดง optionsPanel ถ้าค่าว่างหรือ false ให้ซ่อน
    optionsPanel.hidden = !open;
    // กำหนดคุณสมบัติ “aria-expanded” ของ trigger เป็น String(open)
    trigger.setAttribute('aria-expanded', String(open));
    // ถ้า open เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (open) optionsPanel.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  });
  // จัดการปุ่มแป้นพิมพ์สำหรับตัวเลือกที่เปิดอยู่
  function handleKeys(event) {
    // ค่าที่รับมา: event = ข้อมูลเหตุการณ์ที่ผู้ใช้ทำ

    // ถ้า event.key เท่ากับ “Escape” ให้ทำคำสั่งในเงื่อนไขนี้
    if (event.key === 'Escape') { close(); trigger.focus(); return; }
    // ถ้า event.key เท่ากับ “ArrowDown” หรือ event.key เท่ากับ “ArrowUp” ให้ทำคำสั่งในเงื่อนไขนี้
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      // หยุดพฤติกรรมปกติของเบราว์เซอร์ เช่น ส่งฟอร์มแล้วโหลดหน้าใหม่
      event.preventDefault();
      // ตั้ง optionsPanel.hidden เป็น false เพื่อแสดงส่วนนี้
      optionsPanel.hidden = false;
      // กำหนดคุณสมบัติ “aria-expanded” ของ trigger เป็น “true”
      trigger.setAttribute('aria-expanded', 'true');
      // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน options
      const options = [...optionsPanel.querySelectorAll('[role="option"]')];
      // เรียก options.indexOf() โดยส่ง document.activeElement แล้วเก็บผลไว้ใน current
      const current = options.indexOf(document.activeElement);
      // หาตำแหน่งรายการที่ตรงเงื่อนไขใน options แล้วเก็บไว้ใน selected
      const selected = options.findIndex(option => option.dataset.value === select.value);
      // เก็บ ค่าที่เลือกตามเงื่อนไข current น้อยกว่า 0 ไว้ใน index
      const index = current < 0 ? selected : current;
      options[(index + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length]?.focus();
    }
  }
  // เมื่อกดแป้นพิมพ์ที่ trigger ให้เรียก handleKeys() ต่อ
  trigger.addEventListener('keydown', handleKeys);
  // เมื่อกดแป้นพิมพ์ที่ optionsPanel ให้เรียก handleKeys() ต่อ
  optionsPanel.addEventListener('keydown', handleKeys);
  // เมื่อกดที่ document ให้ทำคำสั่งในฟังก์ชันด้านใน
  document.addEventListener('click', event => { if (!wrapper.contains(event.target)) close(); });
  // เมื่อเปลี่ยนค่าที่ select ให้เรียก sync() ต่อ
  select.addEventListener('change', sync);
  // เรียก additionalPickers.set() โดยส่ง id, { sync, trigger }
  additionalPickers.set(id, { sync, trigger });
  // เรียก sync() เพื่อปรับข้อความที่แสดงให้ตรงกับค่าที่เลือกจริง
  sync();
}

// ตรวจข้อมูลการศึกษาของบทบาทปัจจุบันและคืนช่องผิดช่องแรก
function validateEducationStep() {
  // เรียก saveActiveRoleValues() เพื่อบันทึกค่าจากฟอร์มตามบทบาทที่กำลังเลือก
  saveActiveRoleValues();
  // เก็บ ค่า onboardingState.education[onboardingState.role] ไว้ใน values
  const values = onboardingState.education[onboardingState.role];
  // เตรียมตัวแปร fields ไว้รับค่าภายหลัง
  let fields;
  // ถ้า onboardingState.role เท่ากับ “student” ให้ทำคำสั่งในเงื่อนไขนี้
  if (onboardingState.role === "student") {
    // เก็บ ค่าที่เลือกตามเงื่อนไข values.level เท่ากับ “อื่น ๆ” ไว้ใน gradeInput
    const gradeInput = values.level === "อื่น ๆ" ? studentGradeOther : studentGrade;
    // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน fields
    fields = [
      [studentLevel, values.level, "กรุณาเลือกระดับการศึกษา", "student-level-error"],
      [gradeInput, values.level === "อื่น ๆ" ? values.gradeOther : values.grade, "กรุณากรอกระดับชั้น", values.level === "อื่น ๆ" ? "student-grade-other-error" : "student-grade-error"],
      [document.querySelector("#student-school"), values.school, "กรุณากรอกโรงเรียนหรือสถานศึกษา", "student-school-error"],
    ];
  } else if (onboardingState.role === "university") {
    // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน fields
    fields = [
      [document.querySelector("#university-level"), values.level, "กรุณาเลือกระดับการศึกษา", "university-level-error"],
      [document.querySelector("#university-year"), values.year, "กรุณากรอกระดับชั้นหรือชั้นปี", "university-year-error"],
      [document.querySelector("#university-school"), values.school, "กรุณากรอกโรงเรียนหรือสถานศึกษา", "university-school-error"],
    ];
  } else {
    // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน fields
    fields = [[document.querySelector("#general-status"), values.status, "กรุณาเลือกสถานะปัจจุบัน", "general-status-error"]];
  }
  // เรียก Number() โดยส่ง ageInput.value แล้วเก็บผลไว้ใน age
  const age = Number(ageInput.value);
  // เก็บ ค่าที่เลือกตามเงื่อนไข !ageInput.value หรือ !Number.isInteger(age) หรือ age น้อยกว่า 7 หรือ age มากกว่า 120 ไว้ใน ageError
  const ageError = !ageInput.value || !Number.isInteger(age) || age < 7 || age > 120
    ? uiText('กรุณากรอกอายุเป็นตัวเลข 7 ถึง 120 ปี') : '';
  // เรียก setFieldError() เพื่อแสดง error ใกล้ช่องและอัปเดตสถานะสำหรับ screen reader
  setFieldError(ageInput, ageError, 'onboarding-age-error');
  // เก็บ ค่าที่เลือกตามเงื่อนไข ageError เป็นจริงหรือมีค่า ไว้ใน firstInvalid
  let firstInvalid = ageError ? ageInput : null;
  // ทำคำสั่งด้านในทีละรายการของ fields
  fields.forEach(([input, value, message, errorId]) => {
    // เก็บ ค่าที่เลือกตามเงื่อนไข value.trim().length เท่ากับ 0 ไว้ใน error
    const error = value.trim().length === 0 ? message : "";
    // เรียก setFieldError() เพื่อแสดง error ใกล้ช่องและอัปเดตสถานะสำหรับ screen reader
    setFieldError(input, error, errorId);
    // ถ้า error เป็นจริงหรือมีค่า และ firstInvalid เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (error && !firstInvalid) firstInvalid = input === studentLevel ? studentLevelTrigger : additionalPickers.get(input.id)?.trigger || input;
  });
  // ถ้า onboardingState.role เท่ากับ “university” ให้ทำคำสั่งในเงื่อนไขนี้
  if (onboardingState.role === 'university') {
    // เรียก Number() โดยส่ง values.year แล้วเก็บผลไว้ใน year
    const year = Number(values.year);
    // เก็บ ค่าที่เลือกตามเงื่อนไข Number.isInteger(year) เป็นค่าว่างหรือ false หรือ year น้อยกว่า 1 หรือ year มากกว่า 4 ไว้ใน yearError
    const yearError = !Number.isInteger(year) || year < 1 || year > 4
      ? uiText('กรุณาเลือกชั้นปี 1 ถึง 4')
      : '';
    // เรียก setFieldError() เพื่อแสดง error ใกล้ช่องและอัปเดตสถานะสำหรับ screen reader
    setFieldError(document.querySelector('#university-year'), yearError, 'university-year-error');
    // ถ้า yearError เป็นจริงหรือมีค่า และ firstInvalid เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (yearError && !firstInvalid) firstInvalid = additionalPickers.get('university-year')?.trigger;
  }
  // ส่งค่าใน firstInvalid กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
  return firstInvalid;
}

// อัปเดตตัวนับข้อความแนะนำตัว
function updateBioCounter() {
  // ใส่ ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...} เป็นข้อความที่แสดงใน document.querySelector("#bio-counter")
  document.querySelector("#bio-counter").textContent = `${bioInput.value.length}/200`;
  // เก็บ ค่าที่กรอกจาก bioInput ไว้ใน onboardingState.intro.bio
  onboardingState.intro.bio = bioInput.value;
}

// แสดง error ของกลุ่มความสนใจเมื่อยังไม่ได้เลือกหัวข้อ
function validateIntroStep() {
  // เก็บ ค่าที่กรอกจาก bioInput ไว้ใน onboardingState.intro.bio
  onboardingState.intro.bio = bioInput.value;
  // แปลงแต่ละรายการใน interestInputs.filter((input) => input.checked) แล้วรวมเป็นรายการใหม่ แล้วเก็บไว้ใน onboardingState.intro.interests
  onboardingState.intro.interests = interestInputs.filter((input) => input.checked).map((input) => input.value);
  // ล้างข้อความที่แสดงใน interestsError
  interestsError.textContent = "";
  // ตั้ง interestsError.hidden เป็น true เพื่อซ่อนส่วนนี้
  interestsError.hidden = true;
  // ทำคำสั่งด้านในทีละรายการของ interestInputs
  interestInputs.forEach((input) => input.removeAttribute("aria-invalid"));
  // ส่ง null กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
  return null;
}

// เปลี่ยนขั้น อัปเดต progress และนำ focus ไปยังหัวข้อใหม่
function goToStep(step, focusTarget = null) {
  // ค่าที่รับมา: step / focusTarget

  // เก็บค่าจาก step ไว้ใน onboardingState.step
  onboardingState.step = step;
  // ทำคำสั่งด้านในทีละรายการของ stepSections
  stepSections.forEach((section, index) => {
    // กำหนดว่าจะแสดงหรือซ่อน section ตาม index + 1 !== step
    section.hidden = index + 1 !== step;
  });
  // เก็บ uiFormat`ขั้นตอนที่ ${step} จาก 3 · ${stepNames[step]}` ไว้ใน description
  const description = uiFormat`ขั้นตอนที่ ${step} จาก 3 · ${stepNames[step]}`;
  // ทำคำสั่งด้านในทีละรายการของ progressBars
  progressBars.forEach((progressBar) => {
    // กำหนดคุณสมบัติ “aria-valuenow” ของ progressBar เป็น String(step)
    progressBar.setAttribute("aria-valuenow", String(step));
    // กำหนดคุณสมบัติ “aria-valuetext” ของ progressBar เป็น description
    progressBar.setAttribute("aria-valuetext", description);
    // เรียก String() โดยส่ง step แล้วเก็บผลไว้ใน progressBar.querySelector(".onboarding-progress-fill").dataset.step
    progressBar.querySelector(".onboarding-progress-fill").dataset.step = String(step);
  });
  // ทำคำสั่งด้านในทีละรายการของ progressCopies
  progressCopies.forEach((copy) => { copy.textContent = description; });
  // ถ้า step เท่ากับ 3 ให้ทำคำสั่งในเงื่อนไขนี้
  if (step === 3) updateSummary();
  // หาส่วนของหน้าเว็บที่ตรงกับ “.onboarding-heading” จาก stepSections[step - 1] แล้วเก็บไว้ใน heading
  const heading = stepSections[step - 1].querySelector(".onboarding-heading");
  // กำหนดคุณสมบัติ “aria-labelledby” ของ document.querySelector(".onboarding-card") เป็น heading.id
  document.querySelector(".onboarding-card").setAttribute("aria-labelledby", heading.id);
  // เรียก requestAnimationFrame() โดยส่ง () => { (focusTarget || heading).focus(); heading.scrollIntoView({ block: "start", behavior: wi
  requestAnimationFrame(() => {
    // ย้ายจุดกรอกหรือจุดกดไปที่ focusTarget || heading เพื่อให้ใช้งานต่อได้ทันที
    (focusTarget || heading).focus();
    // เรียก heading.scrollIntoView() โดยส่ง { block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "au
    heading.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  });
}

// เพิ่มแถวสรุปด้วย textContent เพื่อไม่ตีความข้อความที่ผู้ใช้กรอกเป็น HTML
function appendSummaryRows(container, entries) {
  // ค่าที่รับมา: container = พื้นที่ที่จะใส่เนื้อหา / entries

  // สร้างแท็ก “dl” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน list
  const list = document.createElement("dl");
  // กำหนดคลาสให้ list เพื่อใช้จัดหน้าตาด้วย CSS
  list.className = "onboarding-summary-list";
  // ทำคำสั่งด้านในทีละรายการของ entries
  entries.forEach(([label, value]) => {
    // สร้างแท็ก “div” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน row
    const row = document.createElement("div");
    // กำหนดคลาสให้ row เพื่อใช้จัดหน้าตาด้วย CSS
    row.className = "onboarding-summary-row";
    // สร้างแท็ก “dt” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน term
    const term = document.createElement("dt");
    // ใส่ เรียก uiText() โดยส่ง label เป็นข้อความที่แสดงใน term
    term.textContent = uiText(label);
    // สร้างแท็ก “dd” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน detail
    const detail = document.createElement("dd");
    // นำค่า value ถ้าเป็นค่าว่างหรือ false จึงใช้ เรียก uiText() โดยส่ง “ไม่ได้ระบุ” ไปแสดงเป็นข้อความใน detail
    detail.textContent = value || uiText("ไม่ได้ระบุ");
    // เพิ่ม term, detail ลงใน row
    row.append(term, detail);
    // เพิ่ม row ลงใน list
    list.append(row);
  });
  // เพิ่ม list ลงใน container
  container.append(list);
}

// สร้างสรุปข้อมูลปัจจุบันทั้งหมดก่อนแสดงขั้นยืนยัน
function updateSummary() {
  // เรียก saveActiveRoleValues() เพื่อบันทึกค่าจากฟอร์มตามบทบาทที่กำลังเลือก
  saveActiveRoleValues();
  // เก็บ ค่าที่กรอกจาก bioInput ไว้ใน onboardingState.intro.bio
  onboardingState.intro.bio = bioInput.value;
  // แปลงแต่ละรายการใน interestInputs.filter((input) => input.checked) แล้วรวมเป็นรายการใหม่ แล้วเก็บไว้ใน onboardingState.intro.interests
  onboardingState.intro.interests = interestInputs.filter((input) => input.checked).map((input) => input.value);
  // หาส่วนของหน้าเว็บที่ตรงกับ “#onboarding-summary” จาก document แล้วเก็บไว้ใน container
  const container = document.querySelector("#onboarding-summary");
  // ล้างเนื้อหาที่อยู่ภายใน container
  container.replaceChildren();
  // ตัวอย่างการ์ดใช้ชื่อเล่นและชื่อผู้ใช้จากบัญชีที่สมัครจริง
  const verifiedProfile = currentAccount?.profile;
  // เก็บ ค่าที่เลือกตามเงื่อนไข verifiedProfile เป็นจริงหรือมีค่า และ window.UniGoProfileStore.isCurrentAccountVerified(currentAccount.user.id) เป็นจริงหรือมีค่า ไว้ใน account
  const account = verifiedProfile && window.UniGoProfileStore.isCurrentAccountVerified(currentAccount.user.id)
    ? verifiedProfile
    : window.UniGoProfileStore.getVerifiedCurrentProfile();
  // ถ้า account เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
  if (!account) {
    // สร้างแท็ก “p” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน status
    const status = document.createElement('p');
    // กำหนดคุณสมบัติ “role” ของ status เป็น “status”
    status.setAttribute('role', 'status');
    // ใส่ เรียก uiText() โดยส่ง “กำลังตรวจสอบบัญชีก่อนแสดงข้อมูล” เป็นข้อความที่แสดงใน status
    status.textContent = uiText('กำลังตรวจสอบบัญชีก่อนแสดงข้อมูล');
    // เพิ่ม status ลงใน container
    container.append(status);
    // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
    return;
  }
  // เรียก window.UniGoProfileStore.getDisplayName() โดยส่ง account แล้วเก็บผลไว้ใน displayName
  const displayName = window.UniGoProfileStore.getDisplayName(account);
  // เก็บ ออบเจ็กต์ที่รวม student, university, general ไว้ใน roleNames
  const roleNames = { student: "นักเรียน", university: "นักศึกษา", general: "บุคคลทั่วไป" };
  // เก็บ ค่า roleNames[onboardingState.role] ไว้ใน roleName
  const roleName = roleNames[onboardingState.role];
  // สร้างแท็ก “article” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน profile
  const profile = document.createElement("article");
  // กำหนดคลาสให้ profile เพื่อใช้จัดหน้าตาด้วย CSS
  profile.className = "onboarding-summary-profile";
  // สร้างแท็ก “div” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน cover
  const cover = document.createElement("div");
  // กำหนดคลาสให้ cover เพื่อใช้จัดหน้าตาด้วย CSS
  cover.className = "profile-cover";
  // กำหนดคุณสมบัติ “aria-hidden” ของ cover เป็น “true”
  cover.setAttribute("aria-hidden", "true");
  // ถ้า account.coverUrl เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
  if (account.coverUrl) {
    // สร้างแท็ก “img” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน image
    const image = document.createElement("img");
    // กำหนดลิงก์ของ image เป็น ค่า account.coverUrl
    image.src = account.coverUrl;
    // เก็บ “” ไว้ใน image.alt
    image.alt = "";
    // เพิ่ม image ลงใน cover
    cover.append(image);
  }
  // สร้างแท็ก “div” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน body
  const body = document.createElement("div");
  // กำหนดคลาสให้ body เพื่อใช้จัดหน้าตาด้วย CSS
  body.className = "profile-card-content";
  // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน avatar
  const avatar = document.createElement("span");
  // กำหนดคลาสให้ avatar เพื่อใช้จัดหน้าตาด้วย CSS
  avatar.className = "profile-avatar";
  // ใส่ เรียก displayName.charAt() โดยส่ง 0 ถ้าเป็นค่าว่างหรือ false จึงใช้ “U” เป็นข้อความที่แสดงใน avatar
  avatar.textContent = displayName.charAt(0) || "U";
  // เก็บ ค่า onboardingState.intro.photoUrl ถ้าเป็นค่าว่างหรือ false จึงใช้ ค่า account.avatarUrl ไว้ใน avatarUrl
  const avatarUrl = onboardingState.intro.photoUrl || account.avatarUrl;
  // ถ้า avatarUrl เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
  if (avatarUrl) {
    // สร้างแท็ก “img” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน image
    const image = document.createElement("img");
    // กำหนดคลาสให้ image เพื่อใช้จัดหน้าตาด้วย CSS
    image.className = "user-avatar-image";
    // กำหนดลิงก์ของ image เป็น ค่าใน avatarUrl
    image.src = avatarUrl;
    // เก็บ "รูปโปรไฟล์ของ " + displayName ไว้ใน image.alt
    image.alt = "รูปโปรไฟล์ของ " + displayName;
    // แทนเนื้อหาเดิมของ avatar ด้วย image
    avatar.replaceChildren(image);
  }
  // สร้างแท็ก “h2” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน name
  const name = document.createElement("h2");
  // กำหนดคลาสให้ name เพื่อใช้จัดหน้าตาด้วย CSS
  name.className = "profile-name-line";
  // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน nickname
  const nickname = document.createElement("span");
  // นำค่า displayName ไปแสดงเป็นข้อความใน nickname
  nickname.textContent = displayName;
  // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน role
  const role = document.createElement("span");
  // กำหนดคลาสให้ role เพื่อใช้จัดหน้าตาด้วย CSS
  role.className = "profile-role";
  // เก็บค่าจาก roleName ไว้ใน role.dataset.role
  role.dataset.role = roleName;
  // ใส่ เรียก uiText() โดยส่ง roleName เป็นข้อความที่แสดงใน role
  role.textContent = uiText(roleName);
  // เพิ่ม nickname, “ - ”, role ลงใน name
  name.append(nickname, " - ", role);
  // สร้างแท็ก “p” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน username
  const username = document.createElement("p");
  // กำหนดคลาสให้ username เพื่อใช้จัดหน้าตาด้วย CSS
  username.className = "profile-username";
  // ใส่ "@" + (account.username || "") เป็นข้อความที่แสดงใน username
  username.textContent = "@" + (account.username || "");
  // สร้างแท็ก “p” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน bio
  const bio = document.createElement("p");
  // กำหนดคลาสให้ bio เพื่อใช้จัดหน้าตาด้วย CSS
  bio.className = "profile-bio";
  // ใส่ ค่า onboardingState.intro.bio เป็นข้อความที่แสดงใน bio
  bio.textContent = onboardingState.intro.bio;
  // ถ้า onboardingState.intro.bio มีค่าให้แสดง bio ถ้าค่าว่างหรือ false ให้ซ่อน
  bio.hidden = !onboardingState.intro.bio;
  // เพิ่ม avatar, name, username, bio ลงใน body
  body.append(avatar, name, username, bio);
  // เพิ่ม cover, body ลงใน profile
  profile.append(cover, body);
  // เพิ่ม profile ลงใน container
  container.append(profile);

  // เก็บ ค่า onboardingState.education[onboardingState.role] ไว้ใน education
  const education = onboardingState.education[onboardingState.role];
  // เตรียมตัวแปร educationRows ไว้รับค่าภายหลัง
  let educationRows;
  // ถ้า onboardingState.role เท่ากับ “student” ให้ทำคำสั่งในเงื่อนไขนี้
  if (onboardingState.role === "student") {
    // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน educationRows
    educationRows = [
      ["บทบาท", roleNames.student],
      ["ระดับการศึกษา", education.level],
      ["ระดับชั้น", education.level === "อื่น ๆ" ? education.gradeOther : education.grade],
      ["โรงเรียนหรือสถานศึกษา", education.school],
    ];
  } else if (onboardingState.role === "university") {
    // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน educationRows
    educationRows = [
      ["บทบาท", roleNames.university],
      ["ระดับการศึกษา", education.level],
      ["ระดับชั้นหรือชั้นปี", education.year],
      ["โรงเรียนหรือสถานศึกษา", education.school],
    ];
  } else {
    // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน educationRows
    educationRows = [
      ["บทบาท", roleNames.general],
      ["ระดับการศึกษาสูงสุด", education.education],
      ["สถานะปัจจุบัน", education.status],
      ["สถานศึกษาล่าสุด", education.school],
    ];
  }
  // สร้างแท็ก “section” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน educationSection
  const educationSection = document.createElement("section");
  // กำหนดคลาสให้ educationSection เพื่อใช้จัดหน้าตาด้วย CSS
  educationSection.className = "onboarding-summary-section";
  // สร้างแท็ก “h2” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน educationHeading
  const educationHeading = document.createElement("h2");
  // ใส่ เรียก uiText() โดยส่ง “ข้อมูลการศึกษา” เป็นข้อความที่แสดงใน educationHeading
  educationHeading.textContent = uiText("ข้อมูลการศึกษา");
  // เพิ่ม educationHeading ลงใน educationSection
  educationSection.append(educationHeading);
  // เรียก appendSummaryRows() เพื่อเพิ่มแถวสรุปด้วย textContent เพื่อไม่ตีความข้อความที่ผู้ใช้กรอกเป็น HTML
  appendSummaryRows(educationSection, educationRows);
  // เพิ่ม educationSection ลงใน container
  container.append(educationSection);

  // สร้างแท็ก “section” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน interestSection
  const interestSection = document.createElement("section");
  // กำหนดคลาสให้ interestSection เพื่อใช้จัดหน้าตาด้วย CSS
  interestSection.className = "onboarding-summary-section";
  // สร้างแท็ก “h2” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน interestHeading
  const interestHeading = document.createElement("h2");
  // ใส่ เรียก uiText() โดยส่ง “ความสนใจ” เป็นข้อความที่แสดงใน interestHeading
  interestHeading.textContent = uiText("ความสนใจ");
  // เพิ่ม interestHeading ลงใน interestSection
  interestSection.append(interestHeading);
  // เรียก appendSummaryRows() เพื่อเพิ่มแถวสรุปด้วย textContent เพื่อไม่ตีความข้อความที่ผู้ใช้กรอกเป็น HTML
  appendSummaryRows(interestSection, [["หัวข้อที่สนใจ", onboardingState.intro.interests.join(", ") || uiText("ยังไม่เลือก (ความสนใจยังไม่บันทึกในระบบ)")]]);
  // เพิ่ม interestSection ลงใน container
  container.append(interestSection);
}

// แสดงหรือล้างข้อผิดพลาดของไฟล์รูปโปรไฟล์
function setPhotoError(message) {
  // ค่าที่รับมา: message = ข้อความที่จะใช้แจ้งผล

  // หาส่วนของหน้าเว็บที่ตรงกับ “#profile-photo-error” จาก document แล้วเก็บไว้ใน error
  const error = document.querySelector("#profile-photo-error");
  // ใส่ เรียก uiText() โดยส่ง message เป็นข้อความที่แสดงใน error
  error.textContent = uiText(message);
  // กำหนดว่าจะแสดงหรือซ่อน error ตาม message.length === 0
  error.hidden = message.length === 0;
  // ถ้า message เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
  if (message) profileInput.setAttribute("aria-invalid", "true");
  else profileInput.removeAttribute("aria-invalid");
}

// ลบ URL ของรูปที่ไม่ถูกใช้งานอีกต่อไป
function revokePhotoUrl(url) {
  // ค่าที่รับมา: url = ที่อยู่ข้อมูล

  // ถ้า url เป็นค่าว่างหรือ false หรือ objectUrls.has(url) เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
  if (!url || !objectUrls.has(url)) return;
  // คืนหน่วยความจำของรูปชั่วคราวที่ไม่ได้ใช้แล้ว
  URL.revokeObjectURL(url);
  // เรียก objectUrls.delete() โดยส่ง url
  objectUrls.delete(url);
}

// ตรวจไฟล์และรอให้รูปใหม่โหลดก่อนสลับ preview แล้วจึงคืน URL เก่า
async function handleProfilePhotoChange() {
  // เก็บ ค่า profileInput.files[0] ไว้ใน file
  const file = profileInput.files[0];
  // ถ้า file เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
  if (!file) return;
  // เก็บ ++photoRequestNumber ไว้ใน requestNumber
  const requestNumber = ++photoRequestNumber;
  // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน allowedTypes
  const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
  // ถ้า allowedTypes.includes(file.type) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
  if (!allowedTypes.includes(file.type)) {
    // เรียก setPhotoError() เพื่อแสดงหรือล้างข้อผิดพลาดของไฟล์รูปโปรไฟล์
    setPhotoError(uiText("กรุณาเลือกไฟล์ JPEG, PNG หรือ WebP"));
    // ล้างค่าที่กรอกในช่อง profileInput
    profileInput.value = "";
    // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
    return;
  }
  // ถ้า file.size มากกว่า 5 * 1024 * 1024 ให้ทำคำสั่งในเงื่อนไขนี้
  if (file.size > 5 * 1024 * 1024) {
    // เรียก setPhotoError() เพื่อแสดงหรือล้างข้อผิดพลาดของไฟล์รูปโปรไฟล์
    setPhotoError(uiText("รูปโปรไฟล์ต้องมีขนาดไม่เกิน 5 MB"));
    // ล้างค่าที่กรอกในช่อง profileInput
    profileInput.value = "";
    // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
    return;
  }
  // สร้างลิงก์ชั่วคราวของไฟล์ในเครื่องเพื่อใช้แสดงรูปตัวอย่าง แล้วเก็บไว้ใน nextUrl
  const nextUrl = URL.createObjectURL(file);
  // เรียก objectUrls.add() โดยส่ง nextUrl
  objectUrls.add(nextUrl);
  // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
  try {
    // สร้าง Image ตามค่าที่ส่งเข้าไป แล้วเก็บไว้ใน probe
    const probe = new Image();
    // กำหนดลิงก์ของ probe เป็น ค่าใน nextUrl
    probe.src = nextUrl;
    // ถ้า probe.decode เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (probe.decode) await probe.decode();
    else await new Promise((resolve, reject) => {
      // กำหนดฟังก์ชันที่จะทำเมื่อเกิดเหตุการณ์ onload ของ probe
      probe.onload = resolve;
      // กำหนดฟังก์ชันที่จะทำเมื่อเกิดเหตุการณ์ onerror ของ probe
      probe.onerror = reject;
    });
    // ถ้า requestNumber ไม่เท่ากับ photoRequestNumber ให้ทำคำสั่งในเงื่อนไขนี้
    if (requestNumber !== photoRequestNumber) {
      // เรียก revokePhotoUrl() เพื่อลบ URL ของรูปที่ไม่ถูกใช้งานอีกต่อไป
      revokePhotoUrl(nextUrl);
      // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
      return;
    }
    // เก็บ ค่า onboardingState.intro.photoUrl ไว้ใน previousUrl
    const previousUrl = onboardingState.intro.photoUrl;
    // กำหนดลิงก์ของ profileImage เป็น ค่าใน nextUrl
    profileImage.src = nextUrl;
    // ตั้ง profileImage.hidden เป็น false เพื่อแสดงส่วนนี้
    profileImage.hidden = false;
    // ตั้ง profileAvatar.hidden เป็น true เพื่อซ่อนส่วนนี้
    profileAvatar.hidden = true;
    // ใส่ เรียก uiText() โดยส่ง “เปลี่ยนรูป” เป็นข้อความที่แสดงใน profileChooseButton
    profileChooseButton.textContent = uiText("เปลี่ยนรูป");
    // ตั้ง profileRemoveButton.hidden เป็น false เพื่อแสดงส่วนนี้
    profileRemoveButton.hidden = false;
    // เก็บค่าจาก nextUrl ไว้ใน onboardingState.intro.photoUrl
    onboardingState.intro.photoUrl = nextUrl;
    // เก็บค่าจาก file ไว้ใน onboardingState.intro.photoFile
    onboardingState.intro.photoFile = file;
    // เรียก setPhotoError() เพื่อแสดงหรือล้างข้อผิดพลาดของไฟล์รูปโปรไฟล์
    setPhotoError("");
    // เรียก revokePhotoUrl() เพื่อลบ URL ของรูปที่ไม่ถูกใช้งานอีกต่อไป
    revokePhotoUrl(previousUrl);
  } catch {
    // เรียก revokePhotoUrl() เพื่อลบ URL ของรูปที่ไม่ถูกใช้งานอีกต่อไป
    revokePhotoUrl(nextUrl);
    // ถ้า requestNumber เท่ากับ photoRequestNumber ให้ทำคำสั่งในเงื่อนไขนี้
    if (requestNumber === photoRequestNumber) setPhotoError(uiText("ไม่สามารถเปิดรูปนี้ได้ กรุณาเลือกไฟล์รูปภาพอีกครั้ง"));
  } finally {
    // ล้างค่าที่กรอกในช่อง profileInput
    profileInput.value = "";
  }
}

// ลบรูปปัจจุบันและคืนหน่วยความจำที่ URL ใช้
function removeProfilePhoto() {
  // ปรับค่า photoRequestNumber ด้วย += 1
  photoRequestNumber += 1;
  // เก็บ ค่า onboardingState.intro.photoUrl ไว้ใน previousUrl
  const previousUrl = onboardingState.intro.photoUrl;
  // เก็บ “” ไว้ใน onboardingState.intro.photoUrl
  onboardingState.intro.photoUrl = "";
  // เก็บ null ไว้ใน onboardingState.intro.photoFile
  onboardingState.intro.photoFile = null;
  // เก็บ true ไว้ใน onboardingState.intro.photoRemoved
  onboardingState.intro.photoRemoved = true;
  // เอาคุณสมบัติ “src” ออกจาก profileImage
  profileImage.removeAttribute("src");
  // ตั้ง profileImage.hidden เป็น true เพื่อซ่อนส่วนนี้
  profileImage.hidden = true;
  // ตั้ง profileAvatar.hidden เป็น false เพื่อแสดงส่วนนี้
  profileAvatar.hidden = false;
  // ใส่ เรียก uiText() โดยส่ง “เลือกรูป” เป็นข้อความที่แสดงใน profileChooseButton
  profileChooseButton.textContent = uiText("เลือกรูป");
  // ตั้ง profileRemoveButton.hidden เป็น true เพื่อซ่อนส่วนนี้
  profileRemoveButton.hidden = true;
  // ล้างค่าที่กรอกในช่อง profileInput
  profileInput.value = "";
  // เรียก setPhotoError() เพื่อแสดงหรือล้างข้อผิดพลาดของไฟล์รูปโปรไฟล์
  setPhotoError("");
  // เรียก revokePhotoUrl() เพื่อลบ URL ของรูปที่ไม่ถูกใช้งานอีกต่อไป
  revokePhotoUrl(previousUrl);
}

// ตรวจข้อมูลทุกขั้นก่อนพาไปหน้าชุมชน
async function handleConfirmSubmit(event) {
  // ค่าที่รับมา: event = ข้อมูลเหตุการณ์ที่ผู้ใช้ทำ

  // หยุดพฤติกรรมปกติของเบราว์เซอร์ เช่น ส่งฟอร์มแล้วโหลดหน้าใหม่
  event.preventDefault();
  // เรียก validateEducationStep() เพื่อตรวจข้อมูลการศึกษาของบทบาทปัจจุบันและคืนช่องผิดช่องแรก แล้วเก็บผลไว้ใน educationError
  const educationError = validateEducationStep();
  // ถ้า educationError เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
  if (educationError) {
    // เรียก goToStep() เพื่อเปลี่ยนขั้น อัปเดต progress และนำ focus ไปยังหัวข้อใหม่
    goToStep(1, educationError);
    // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
    return;
  }
  // เรียก validateIntroStep() เพื่อแสดง error ของกลุ่มความสนใจเมื่อยังไม่ได้เลือกหัวข้อ แล้วเก็บผลไว้ใน introError
  const introError = validateIntroStep();
  // ถ้า introError เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
  if (introError) {
    // เรียก goToStep() เพื่อเปลี่ยนขั้น อัปเดต progress และนำ focus ไปยังหัวข้อใหม่
    goToStep(2, introError);
    // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
    return;
  }
  // หาส่วนของหน้าเว็บที่ตรงกับ “[type="submit"]” จาก confirmForm แล้วเก็บไว้ใน button
  const button = confirmForm.querySelector('[type="submit"]');
  // ถ้า button.disabled เป็นจริงหรือมีค่า ให้จบฟังก์ชันตรงนี้
  if (button.disabled) return;
  // ถ้า currentAccount เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
  if (!currentAccount) {
    // เก็บ ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...} ไว้ใน next
    const next = `${window.location.pathname}${window.location.search}`;
    // พาผู้ใช้ไปยังหน้าที่ระบุใน `/frontend/index.html?next=${encodeURIComponent(next)}`
    window.location.assign(`/frontend/index.html?next=${encodeURIComponent(next)}`);
    // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
    return;
  }
  // ตั้ง button.disabled เป็น true เพื่อกันผู้ใช้กดหรือกรอกซ้ำ
  button.disabled = true;
  // หาส่วนของหน้าเว็บที่ตรงกับ “#confirm-save-status” จาก document แล้วเก็บไว้ใน status
  let status = document.querySelector('#confirm-save-status');
  // ถ้า status เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
  if (!status) {
    // สร้างแท็ก “p” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน status
    status = document.createElement('p');
    // เก็บ “confirm-save-status” ไว้ใน status.id
    status.id = 'confirm-save-status';
    // กำหนดคุณสมบัติ “role” ของ status เป็น “status”
    status.setAttribute('role', 'status');
    // เพิ่ม status ลงใน confirmForm
    confirmForm.append(status);
  }
  // ใส่ เรียก uiText() โดยส่ง “กำลังบันทึกโปรไฟล์…” เป็นข้อความที่แสดงใน status
  status.textContent = uiText('กำลังบันทึกโปรไฟล์…');
  // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
  try {
    // เรียก saveActiveRoleValues() เพื่อบันทึกค่าจากฟอร์มตามบทบาทที่กำลังเลือก
    saveActiveRoleValues();
    // เก็บ ค่า onboardingState.education[onboardingState.role] ไว้ใน education
    const education = onboardingState.education[onboardingState.role];
    // เก็บ ออบเจ็กต์ที่รวม bio ไว้ใน profileFields
    const profileFields = { bio: bioInput.value.trim() || null };
    // ถ้า onboardingState.role เท่ากับ “general” ให้ทำคำสั่งในเงื่อนไขนี้
    if (onboardingState.role === 'general') profileFields.statusText = education.status.trim() || null;
    // เรียก window.UniGoAuth.updateMyProfile() โดยส่ง profileFields และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
    await window.UniGoAuth.updateMyProfile(profileFields);
    // ถ้า onboardingState.intro.photoFile เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (onboardingState.intro.photoFile) await window.UniGoAuth.uploadAvatar(onboardingState.intro.photoFile);
    else if (onboardingState.intro.photoRemoved) await window.UniGoAuth.deleteAvatar();

    // เก็บ ออบเจ็กต์ที่รวม educationType, age ไว้ใน onboarding
    const onboarding = {
      educationType: { student: 'school', university: 'university', general: 'general' }[onboardingState.role],
      age: Number(ageInput.value),
    };
    // ถ้า onboardingState.role เท่ากับ “student” ให้ทำคำสั่งในเงื่อนไขนี้
    if (onboardingState.role === 'student') {
      // ตัดช่องว่างหน้าและหลังข้อความใน education.school แล้วเก็บไว้ใน onboarding.schoolName
      onboarding.schoolName = education.school.trim();
      // ตัดช่องว่างหน้าและหลังข้อความใน education.level === 'อื่น ๆ' ? education.gradeOther : education.grade แล้วเก็บไว้ใน onboarding.gradeLevel
      onboarding.gradeLevel = (education.level === 'อื่น ๆ' ? education.gradeOther : education.grade).trim();
    } else if (onboardingState.role === 'university') {
      // ตัดช่องว่างหน้าและหลังข้อความใน education.school แล้วเก็บไว้ใน onboarding.universityName
      onboarding.universityName = education.school.trim();
      // เรียก Number() โดยส่ง education.year แล้วเก็บผลไว้ใน onboarding.universityYear
      onboarding.universityYear = Number(education.year);
    } else if (education.school.trim()) {
      // ตัดช่องว่างหน้าและหลังข้อความใน education.school แล้วเก็บไว้ใน onboarding.schoolName
      onboarding.schoolName = education.school.trim();
    }
    // รอเรียก window.UniGoAuth.completeOnboarding() โดยส่ง onboarding และรอให้เสร็จ แล้วเก็บผลไว้ใน savedAccount
    const savedAccount = await window.UniGoAuth.completeOnboarding(onboarding);
    // ถ้า savedAccount.user.id ไม่เท่ากับ currentAccount.user.id หรือ savedAccount.onboardingComplete เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (savedAccount.user.id !== currentAccount.user.id || !savedAccount.onboardingComplete) {
      // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
      throw new Error(uiText('เซิร์ฟเวอร์ยังไม่ยืนยันการตั้งค่าบัญชี'));
    }
    // เก็บค่าจาก savedAccount ไว้ใน currentAccount
    currentAccount = savedAccount;
    // พาผู้ใช้ไปยังหน้าที่ระบุใน window.UniGoRoutes.home.replace(/ /g, "%20")
    window.location.assign(window.UniGoRoutes.home.replace(/ /g, "%20"));
  } catch (error) {
    // ถ้า error?.message เท่ากับ “Invalid age.” หรือ error?.code เท่ากับ “INVALID_AGE” ให้ทำคำสั่งในเงื่อนไขนี้
    if (error?.message === 'Invalid age.' || error?.code === 'INVALID_AGE') {
      // ล้างข้อความที่แสดงใน status
      status.textContent = '';
      // เรียก setFieldError() เพื่อแสดง error ใกล้ช่องและอัปเดตสถานะสำหรับ screen reader
      setFieldError(ageInput, uiText('ระบบไม่ยอมรับอายุที่กรอก กรุณาตรวจสอบและลองอีกครั้ง'), 'onboarding-age-error');
      // เรียก goToStep() เพื่อเปลี่ยนขั้น อัปเดต progress และนำ focus ไปยังหัวข้อใหม่
      goToStep(1, ageInput);
      // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
      return;
    }
    // ใส่ error?.message ถ้าเป็นค่าว่างหรือ false จึงใช้ เรียก uiText() โดยส่ง “บันทึกไม่ได้ กรุณาลองอีกครั้ง ข้อมูลที่กรอกยังอยู่” เป็นข้อความที่แสดงใน status
    status.textContent = error?.message || uiText('บันทึกไม่ได้ กรุณาลองอีกครั้ง ข้อมูลที่กรอกยังอยู่');
  } finally {
    // ตั้ง button.disabled เป็น false เพื่อให้กลับมาใช้งานได้
    button.disabled = false;
  }
}

// คืน Object URL เมื่อผู้ใช้ออกจากหน้าเพื่อไม่ให้ค้างในหน่วยความจำ
function cleanUpPhotoUrls() {
  // ทำคำสั่งด้านในทีละรายการของ objectUrls
  objectUrls.forEach((url) => URL.revokeObjectURL(url));
  // เรียก objectUrls.clear()
  objectUrls.clear();
}

// ล้างระดับชั้นและข้อความผิดพลาดเมื่อเปลี่ยนระดับการศึกษา
function handleStudentLevelChange() {
  // ล้างค่าที่กรอกในช่อง studentGradeOther
  studentGradeOther.value = "";
  // เรียก setFieldError() เพื่อแสดง error ใกล้ช่องและอัปเดตสถานะสำหรับ screen reader
  setFieldError(studentGrade, "", "student-grade-error");
  // เรียก setFieldError() เพื่อแสดง error ใกล้ช่องและอัปเดตสถานะสำหรับ screen reader
  setFieldError(studentGradeOther, "", "student-grade-other-error");
  // เรียก updateStudentGradeOptions() เพื่อปรับตัวเลือกระดับชั้นให้สัมพันธ์กับระดับการศึกษาที่เลือก
  updateStudentGradeOptions(true);
  // เรียก saveActiveRoleValues() เพื่อบันทึกค่าจากฟอร์มตามบทบาทที่กำลังเลือก
  saveActiveRoleValues();
}

// ตรวจข้อมูลการศึกษาก่อนเปิดขั้นแนะนำตัว
function handleEducationSubmit(event) {
  // ค่าที่รับมา: event = ข้อมูลเหตุการณ์ที่ผู้ใช้ทำ

  // หยุดพฤติกรรมปกติของเบราว์เซอร์ เช่น ส่งฟอร์มแล้วโหลดหน้าใหม่
  event.preventDefault();
  // เรียก validateEducationStep() เพื่อตรวจข้อมูลการศึกษาของบทบาทปัจจุบันและคืนช่องผิดช่องแรก แล้วเก็บผลไว้ใน firstInvalid
  const firstInvalid = validateEducationStep();
  // ถ้า firstInvalid เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
  if (firstInvalid) firstInvalid.focus();
  else goToStep(2);
}

// ตรวจความสนใจก่อนเปิดขั้นตรวจสอบ
function handleIntroSubmit(event) {
  // ค่าที่รับมา: event = ข้อมูลเหตุการณ์ที่ผู้ใช้ทำ

  // หยุดพฤติกรรมปกติของเบราว์เซอร์ เช่น ส่งฟอร์มแล้วโหลดหน้าใหม่
  event.preventDefault();
  // เรียก validateIntroStep() เพื่อแสดง error ของกลุ่มความสนใจเมื่อยังไม่ได้เลือกหัวข้อ แล้วเก็บผลไว้ใน firstInvalid
  const firstInvalid = validateIntroStep();
  // ถ้า firstInvalid เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
  if (firstInvalid) firstInvalid.focus();
  else goToStep(3);
}

// อัปเดตรายการความสนใจและล้าง error เมื่อมีการเลือก
function handleInterestChange() {
  // แปลงแต่ละรายการใน interestInputs.filter((interest) => interest.checked) แล้วรวมเป็นรายการใหม่ แล้วเก็บไว้ใน onboardingState.intro.interests
  onboardingState.intro.interests = interestInputs.filter((interest) => interest.checked).map((interest) => interest.value);
  // ถ้า onboardingState.intro.interests.length มากกว่า 0 ให้ทำคำสั่งในเงื่อนไขนี้
  if (onboardingState.intro.interests.length > 0) validateIntroStep();
}

// ไปยังขั้นที่ระบุจากปุ่มย้อนกลับหรือแก้ไข
function handleStepButtonClick(event) {
  // ค่าที่รับมา: event = ข้อมูลเหตุการณ์ที่ผู้ใช้ทำ

  // เรียก goToStep() เพื่อเปลี่ยนขั้น อัปเดต progress และนำ focus ไปยังหัวข้อใหม่
  goToStep(Number(event.currentTarget.dataset.goStep));
}

// เปิดตัวเลือกรูปจากปุ่มที่มองเห็นได้
function handleProfileChooseClick() {
  // เรียก profileInput.click()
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

// เตรียมฟอร์มตั้งค่าบัญชีจากข้อมูลผู้ใช้ปัจจุบัน
async function initializeOnboarding() {
  // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
  try {
    // เก็บ ผลจาก เรียก window.UniGoAuth.getCurrentAccount() โดยส่ง { allowAdminWithoutProfile: true } และรอให้เสร็จ ไว้ใน currentAccount
    currentAccount = await window.UniGoAuth.getCurrentAccount({ allowAdminWithoutProfile: true });
    // ถ้า currentAccount.user.role เท่ากับ “admin” ให้ทำคำสั่งในเงื่อนไขนี้
    if (currentAccount.user.role === 'admin') {
      // เรียก window.location.replace() โดยส่ง “/frontend/admin.html”
      window.location.replace('/frontend/admin.html');
      // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
      return;
    }
    // เก็บ ค่า currentAccount.profile ไว้ใน profile
    const profile = currentAccount.profile;
    // เติมค่าของช่อง ageInput ด้วย ค่าที่เลือกตามเงื่อนไข profile.age เป็นจริงหรือมีค่า
    ageInput.value = profile.age ? String(profile.age) : '';
    // เติมค่าของช่อง bioInput ด้วย ค่า profile.bio ถ้าเป็นค่าว่างหรือ false จึงใช้ “”
    bioInput.value = profile.bio || '';
    // เรียก updateBioCounter() เพื่ออัปเดตตัวนับข้อความแนะนำตัว
    updateBioCounter();
    // ถ้า profile.avatarUrl เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (profile.avatarUrl) {
      // เก็บ ค่า profile.avatarUrl ไว้ใน onboardingState.intro.photoUrl
      onboardingState.intro.photoUrl = profile.avatarUrl;
      // กำหนดลิงก์ของ profileImage เป็น ค่า profile.avatarUrl
      profileImage.src = profile.avatarUrl;
      // ตั้ง profileImage.hidden เป็น false เพื่อแสดงส่วนนี้
      profileImage.hidden = false;
      // ตั้ง profileAvatar.hidden เป็น true เพื่อซ่อนส่วนนี้
      profileAvatar.hidden = true;
      // ใส่ เรียก uiText() โดยส่ง “เปลี่ยนรูป” เป็นข้อความที่แสดงใน profileChooseButton
      profileChooseButton.textContent = uiText('เปลี่ยนรูป');
      // ตั้ง profileRemoveButton.hidden เป็น false เพื่อแสดงส่วนนี้
      profileRemoveButton.hidden = false;
    }
    // เก็บ ค่า { school: 'student', university: 'university', general: 'general' }[profile.educationType] ไว้ใน role
    const role = { school: 'student', university: 'university', general: 'general' }[profile.educationType];
    // ถ้า role เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (role) {
      // เก็บค่าจาก role ไว้ใน onboardingState.role
      onboardingState.role = role;
      // เก็บ true ไว้ใน document.querySelector(`input[name="onboarding-role"][value="${role}"]`).checked
      document.querySelector(`input[name="onboarding-role"][value="${role}"]`).checked = true;
      // ทำคำสั่งด้านในทีละรายการของ Object.entries(rolePanels)
      Object.entries(rolePanels).forEach(([key, panel]) => { panel.hidden = key !== role; });
      // ทำคำสั่งด้านในทีละรายการของ document.querySelectorAll('.onboarding-role-option')
      document.querySelectorAll('.onboarding-role-option').forEach((option) => {
        // สลับคลาส “is-selected” ของ option เพื่ออัปเดตหน้าตาหรือสถานะ
        option.classList.toggle('is-selected', option.querySelector('input').checked);
      });
      // ถ้า role เท่ากับ “student” ให้ทำคำสั่งในเงื่อนไขนี้
      if (role === 'student') {
        // เก็บ ค่า profile.gradeLevel ถ้าเป็นค่าว่างหรือ false จึงใช้ “” ไว้ใน gradeValue
        const gradeValue = profile.gradeLevel || '';
        // เก็บ Object.entries(gradeOptions).find(([, grades]) => grades.includes(gradeValue))?.[0] ถ้าเป็นค่าว่างหรือ false จึงใช้ “อื่น ๆ” ไว้ใน detectedLevel
        const detectedLevel = Object.entries(gradeOptions).find(([, grades]) => grades.includes(gradeValue))?.[0] || 'อื่น ๆ';
        // เติมค่าของช่อง studentLevel ด้วย ค่าใน detectedLevel
        studentLevel.value = detectedLevel;
        // เรียก syncStudentLevelPicker() เพื่อปรับตัวเลือกระดับการศึกษาให้ตรงกับค่าจริง
        syncStudentLevelPicker();
        // เรียก updateStudentGradeOptions() เพื่อปรับตัวเลือกระดับชั้นให้สัมพันธ์กับระดับการศึกษาที่เลือก
        updateStudentGradeOptions(false);
        // ถ้า detectedLevel เท่ากับ “อื่น ๆ” ให้ทำคำสั่งในเงื่อนไขนี้
        if (detectedLevel === 'อื่น ๆ') studentGradeOther.value = gradeValue;
        else studentGrade.value = gradeValue;
        additionalPickers.get('student-grade')?.sync();
        // เติมค่าของช่อง document.querySelector('#student-school') ด้วย ค่า profile.schoolName ถ้าเป็นค่าว่างหรือ false จึงใช้ “”
        document.querySelector('#student-school').value = profile.schoolName || '';
        // เก็บค่าจาก detectedLevel ไว้ใน onboardingState.education.student.level
        onboardingState.education.student.level = detectedLevel;
        // เก็บ ค่าที่เลือกตามเงื่อนไข detectedLevel เท่ากับ “อื่น ๆ” ไว้ใน onboardingState.education.student.grade
        onboardingState.education.student.grade = detectedLevel === 'อื่น ๆ' ? '' : gradeValue;
        // เก็บ ค่าที่เลือกตามเงื่อนไข detectedLevel เท่ากับ “อื่น ๆ” ไว้ใน onboardingState.education.student.gradeOther
        onboardingState.education.student.gradeOther = detectedLevel === 'อื่น ๆ' ? gradeValue : '';
        // เก็บ ค่า profile.schoolName ถ้าเป็นค่าว่างหรือ false จึงใช้ “” ไว้ใน onboardingState.education.student.school
        onboardingState.education.student.school = profile.schoolName || '';
      } else if (role === 'university') {
        // เติมค่าของช่อง document.querySelector('#university-year') ด้วย ค่าที่เลือกตามเงื่อนไข profile.universityYear เป็นจริงหรือมีค่า
        document.querySelector('#university-year').value = profile.universityYear ? String(profile.universityYear) : '';
        additionalPickers.get('university-year')?.sync();
        // เติมค่าของช่อง document.querySelector('#university-school') ด้วย ค่า profile.universityName ถ้าเป็นค่าว่างหรือ false จึงใช้ “”
        document.querySelector('#university-school').value = profile.universityName || '';
        // เก็บ ค่าที่เลือกตามเงื่อนไข profile.universityYear เป็นจริงหรือมีค่า ไว้ใน onboardingState.education.university.year
        onboardingState.education.university.year = profile.universityYear ? String(profile.universityYear) : '';
        // เก็บ ค่า profile.universityName ถ้าเป็นค่าว่างหรือ false จึงใช้ “” ไว้ใน onboardingState.education.university.school
        onboardingState.education.university.school = profile.universityName || '';
      } else {
        // เติมค่าของช่อง document.querySelector('#general-status') ด้วย ค่า profile.statusText ถ้าเป็นค่าว่างหรือ false จึงใช้ “”
        document.querySelector('#general-status').value = profile.statusText || '';
        additionalPickers.get('general-status')?.sync();
        // เติมค่าของช่อง document.querySelector('#general-school') ด้วย ค่า profile.schoolName ถ้าเป็นค่าว่างหรือ false จึงใช้ “”
        document.querySelector('#general-school').value = profile.schoolName || '';
        // เก็บ ค่า profile.statusText ถ้าเป็นค่าว่างหรือ false จึงใช้ “” ไว้ใน onboardingState.education.general.status
        onboardingState.education.general.status = profile.statusText || '';
        // เก็บ ค่า profile.schoolName ถ้าเป็นค่าว่างหรือ false จึงใช้ “” ไว้ใน onboardingState.education.general.school
        onboardingState.education.general.school = profile.schoolName || '';
      }
    }
  } catch (error) {
    // หาส่วนของหน้าเว็บที่ตรงกับ “#onboarding-load-status” จาก document แล้วเก็บไว้ใน status
    const status = document.querySelector('#onboarding-load-status');
    // ถ้า status เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (status) status.textContent = error.message || uiText('โหลดข้อมูลบัญชีไม่สำเร็จ กรุณาลองใหม่');
  }
}

initializeOnboarding();
