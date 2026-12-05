(() => {
  'use strict';

  const API_ROOT = '/api/v1';
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const state = {
    user: null, page: 'dashboard', language: 'th', theme: 'light',
    users: [], usersCursor: null, reports: [], reportsCursor: null,
    auditLogs: [], auditCursor: null, selectedUserId: null,
    selectedReportId: null, selectedReport: null, selectedReportPost: null,
    selectedPost: null, pendingPostId: null, dialogAction: null, busy: false, alertTimer: null,
  };
  const iconShapes = {
    menu: [['path', { d: 'M4 6h16M4 12h16M4 18h16' }]],
    search: [['circle', { cx: '10.8', cy: '10.8', r: '6.8' }], ['path', { d: 'm16 16 4.5 4.5' }]],
    theme: [['path', { d: 'M20.4 15.2A8.5 8.5 0 0 1 8.8 3.6a8.7 8.7 0 1 0 11.6 11.6Z' }], ['path', { d: 'M16.5 3.5v4M14.5 5.5h4' }]],
    dashboard: [['rect', { x: '3.5', y: '3.5', width: '7', height: '7', rx: '1.5' }], ['rect', { x: '13.5', y: '3.5', width: '7', height: '7', rx: '1.5' }], ['rect', { x: '3.5', y: '13.5', width: '7', height: '7', rx: '1.5' }], ['rect', { x: '13.5', y: '13.5', width: '7', height: '7', rx: '1.5' }]],
    users: [['circle', { cx: '9', cy: '8', r: '3.2' }], ['path', { d: 'M3.5 19v-1.4a5.5 5.5 0 0 1 11 0V19z' }], ['path', { d: 'M16 5.2a3.2 3.2 0 0 1 0 6.1M17 14.4a5.2 5.2 0 0 1 3.5 4.9' }]],
    posts: [['rect', { x: '4', y: '3', width: '16', height: '18', rx: '2' }], ['path', { d: 'M8 8h8M8 12h8M8 16h5' }]],
    reports: [['path', { d: 'M6 21V4' }], ['path', { d: 'M6 4h12l-2.5 4L18 12H6' }]],
    audit: [['circle', { cx: '12', cy: '12', r: '8.5' }], ['path', { d: 'M12 7v5l3.5 2' }]],
    arrow: [['path', { d: 'M7 17 17 7M7 7h10v10' }]],
    logout: [['path', { d: 'M10 17l5-5-5-5M15 12H3' }], ['path', { d: 'M12 4h6a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-6' }]],
    refresh: [['path', { d: 'M20 7v5h-5M4 17v-5h5' }], ['path', { d: 'M5.5 9a7 7 0 0 1 11.7-2L20 12M4 12l2.8 5a7 7 0 0 0 11.7-2' }]],
    shield: [['path', { d: 'M12 3 19 6v5c0 4.7-3 8-7 10-4-2-7-5.3-7-10V6z' }], ['path', { d: 'm9 12 2 2 4-4' }]],
    user: [['circle', { cx: '12', cy: '8', r: '3.5' }], ['path', { d: 'M4.5 20a7.5 7.5 0 0 1 15 0' }]],
    info: [['circle', { cx: '12', cy: '12', r: '9' }], ['path', { d: 'M12 11v5M12 8h.01' }]],
    lock: [['rect', { x: '4', y: '10', width: '16', height: '11', rx: '2' }], ['path', { d: 'M8 10V7a4 4 0 0 1 8 0v3M12 14v3' }]],
    portfolio: [['path', { d: 'M3 7.5A2.5 2.5 0 0 1 5.5 5H10l2 2h6.5A2.5 2.5 0 0 1 21 9.5v8a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z' }], ['path', { d: 'M3.5 10h17' }]],
  };

  const copy = {
    th: {
      checking: 'กำลังตรวจสอบสิทธิ์ผู้ดูแล…', administrator: 'ผู้ดูแลระบบ', workspace: 'WORKSPACE',
      dashboard: 'ภาพรวม', users: 'ผู้ใช้งาน', posts: 'จัดการโพสต์', reports: 'รายงาน', audit: 'Audit Logs',
      secureWorkspace: 'พื้นที่จัดการที่ปลอดภัย', userView: 'กลับไปหน้าผู้ใช้งาน', logout: 'ออกจากระบบ',
      searchUsers: 'ค้นหาผู้ใช้ด้วย Username', overviewEyebrow: 'ADMINISTRATION · OVERVIEW',
      dashboardTitle: 'ภาพรวมระบบ', dashboardSubtitle: 'ติดตามสถานะและจัดการพื้นที่ UniGO! จากจุดเดียว',
      refresh: 'รีเฟรช', moderationQueue: 'MODERATION QUEUE', recentReports: 'รายงานที่รอตรวจสอบ',
      viewAll: 'ดูทั้งหมด', loading: 'กำลังโหลด…', adminOnly: 'ADMIN ONLY',
      safetyFirst: 'ทุกการเปลี่ยนแปลงมีบันทึก', auditHint: 'การดำเนินการสำคัญจะบันทึกผู้ดำเนินการและเวลาไว้ใน Audit Logs',
      reviewAudit: 'ตรวจสอบประวัติ', peopleEyebrow: 'ADMINISTRATION · PEOPLE', usersTitle: 'จัดการผู้ใช้งาน',
      usersSubtitle: 'ค้นหา ตรวจสอบ และจัดการสถานะบัญชีสมาชิก', search: 'ค้นหา', accountStatus: 'สถานะบัญชี',
      allStatuses: 'ทุกสถานะ', active: 'ใช้งาน', inactive: 'ระงับ', applyFilters: 'ค้นหา', clear: 'ล้าง',
      memberList: 'รายชื่อสมาชิก', newestFirst: 'เรียงตามวันที่สมัครล่าสุด', selectMember: 'เลือกสมาชิก',
      selectMemberHint: 'เลือกรายชื่อเพื่อดูรายละเอียดและจัดการสถานะบัญชี', contentEyebrow: 'ADMINISTRATION · CONTENT',
      postsTitle: 'ตรวจสอบโพสต์', postsSubtitle: 'เปิดโพสต์ด้วยรหัส หรือไปยังโพสต์จากรายละเอียดรายงาน',
      postListUnavailable: 'Admin API ปัจจุบันไม่มี endpoint สำหรับรายการหรือค้นหาโพสต์ จึงค้นด้วย Post ID หรือเปิดจากรายงานเท่านั้น',
      postId: 'Post ID', inspectPost: 'ตรวจสอบโพสต์', noPostSelected: 'ยังไม่ได้เลือกโพสต์',
      postLookupHint: 'กรอก Post ID หรือเลือกโพสต์จากหน้ารายงานเพื่อเริ่มตรวจสอบ',
      trustEyebrow: 'ADMINISTRATION · TRUST & SAFETY', reportsTitle: 'จัดการรายงาน',
      reportsSubtitle: 'ตรวจสอบเนื้อหาที่ถูกรายงานและบันทึกผลการพิจารณา', reportQueue: 'คิวรายงาน',
      filterStatus: 'กรองสถานะ', allReports: 'ทั้งหมด', pending: 'รอตรวจสอบ', dismissed: 'ยกเลิก',
      actionTaken: 'ดำเนินการแล้ว', selectReport: 'เลือกรายงาน', selectReportHint: 'เลือกรายการเพื่อดูรายละเอียดและตัดสินใจ',
      securityEyebrow: 'ADMINISTRATION · SECURITY', auditTitle: 'ประวัติการดำเนินการ',
      auditSubtitle: 'ตรวจสอบกิจกรรมผู้ดูแลระบบแบบอ่านอย่างเดียว', actorId: 'Actor User ID', action: 'Action',
      target: 'Target', result: 'ผลลัพธ์', allActions: 'ทุก Action', allTargets: 'ทุกประเภท', allResults: 'ทั้งหมด',
      fromDate: 'ตั้งแต่', toDate: 'ถึง', auditRangeHint: 'ค้นย้อนหลังได้ไม่เกิน 90 วัน · เวลาอ้างอิง UTC',
      auditEntries: 'รายการ Audit', readOnly: 'อ่านอย่างเดียว', footerPrivate: 'ข้อมูลนี้แสดงเฉพาะผู้ดูแลระบบที่ได้รับอนุญาต',
      reportIdOptional: 'Report ID (ไม่บังคับ)', linkedReportHint: 'หากระบุ รายงานจะถูกปิดเป็น action_taken พร้อมกัน',
      cancel: 'ยกเลิก', confirm: 'ยืนยัน', close: 'ปิด', auditDetail: 'AUDIT DETAIL', auditRecord: 'รายละเอียด Audit',
      retry: 'ลองอีกครั้ง', noResults: 'ไม่พบรายการ', noResultsHint: 'ลองเปลี่ยนตัวกรองหรือคำค้นหา',
      nextPage: 'โหลดเพิ่มเติม', showing: 'แสดงรายการ', userId: 'User ID', username: 'Username', displayName: 'ชื่อที่แสดง',
      role: 'Role', account: 'บัญชี', createdAt: 'สมัครเมื่อ', deactivate: 'ระงับบัญชี', reactivate: 'เปิดใช้งานบัญชี',
      reason: 'เหตุผล', adminNote: 'หมายเหตุผู้ดูแล', optionalNote: 'หมายเหตุเพิ่มเติม (ไม่บังคับ)',
      deactivateTitle: 'ยืนยันการระงับบัญชี', reactivateTitle: 'ยืนยันการเปิดบัญชี',
      deactivateDescription: 'บัญชีจะเข้าใช้งานไม่ได้และ session เดิมจะถูกเพิกถอน',
      reactivateDescription: 'ผู้ใช้จะต้องเข้าสู่ระบบใหม่อีกครั้ง', deactivateReason: 'Reason code',
      deactivateReasonPolicy: 'ละเมิดนโยบาย', deactivateReasonSpam: 'สแปมหรือใช้ระบบในทางที่ผิด',
      deactivateReasonSecurity: 'ข้อกังวลด้านความปลอดภัย', other: 'อื่น ๆ', reactivateReason: 'Reason code',
      reviewCleared: 'ตรวจสอบแล้ว ไม่พบปัญหา', appealApproved: 'อนุมัติคำอุทธรณ์',
      noteRequired: 'หมายเหตุผู้ดูแล (จำเป็น)', dismissTitle: 'ยืนยันการยกเลิกรายงาน',
      dismissDescription: 'ระบุหมายเหตุประกอบการพิจารณา รายงานที่ปิดแล้วจะไม่สามารถเปิดใหม่ผ่าน API นี้ได้',
      actionTakenTitle: 'ยืนยันการบันทึกผลดำเนินการ', actionTakenDescription: 'โพสต์นี้ถูกซ่อนแล้ว ระบุหมายเหตุเพื่อปิดรายงาน',
      hideTitle: 'ซ่อนโพสต์', hideDescription: 'โพสต์จะถูกซ่อนจากพื้นที่สาธารณะ โดยยังเก็บข้อมูลไว้สำหรับการตรวจสอบ',
      restoreTitle: 'คืนการแสดงโพสต์', restoreDescription: 'ทำได้เฉพาะโพสต์ที่ถูกซ่อนและไม่ได้ถูกเจ้าของลบ',
      userReasonRequired: 'กรุณาเลือก reason code', noteRequiredError: 'กรุณากรอกหมายเหตุผู้ดูแล',
      invalidId: 'กรุณากรอก ID รูปแบบ BIGINT ที่ถูกต้อง', fromDateRequired: 'กรุณาระบุทั้งวันเริ่มต้นและวันสิ้นสุด',
      dateOrder: 'วันเริ่มต้นต้องไม่อยู่หลังวันสิ้นสุด', dateRange: 'ช่วงค้นหาต้องไม่เกิน 90 วัน',
      postContent: 'เนื้อหาโพสต์', postOwner: 'เจ้าของโพสต์', moderationStatus: 'สถานะ moderation',
      deletedAt: 'เจ้าของลบเมื่อ', visible: 'แสดงอยู่', hidden: 'ซ่อนแล้ว', ownerDeleted: 'เจ้าของลบแล้ว',
      openPost: 'ดูโพสต์', openPostAndHide: 'ซ่อนโพสต์และดำเนินการ', markActionTaken: 'บันทึกว่าดำเนินการแล้ว',
      reportDescription: 'รายละเอียด', reporter: 'ผู้รายงาน', reportedPost: 'โพสต์ที่ถูกรายงาน',
      reviewedAt: 'ตรวจสอบเมื่อ', reviewedBy: 'ผู้ตรวจสอบ ID', adminOnlyNote: 'หมายเหตุผู้ดูแล',
      noReportDescription: 'ไม่มีรายละเอียดเพิ่มเติม', reportPendingAction: 'โพสต์ยังแสดงอยู่ ให้ซ่อนโพสต์พร้อมรายงานเพื่อบันทึกผลในครั้งเดียว',
      hiddenActionHint: 'โพสต์ถูกซ่อนแล้ว สามารถบันทึก action_taken ให้รายงานนี้ได้',
      ownerDeletedHint: 'โพสต์ถูกเจ้าของลบ ไม่สามารถคืนการแสดงด้วย Admin ได้',
      noPostList: 'ไม่มี API สำหรับค้นหารายการโพสต์', statusConflict: 'ข้อมูลอาจเปลี่ยนจากผู้ดูแลคนอื่นแล้ว กำลังโหลดข้อมูลล่าสุด',
      errorPrefix: 'คำขอไม่สำเร็จ', networkError: 'เชื่อมต่อ API ไม่ได้ กรุณาตรวจ Backend แล้วลองใหม่',
      sessionExpired: 'Session หมดอายุ กำลังกลับไปหน้าเข้าสู่ระบบ', accessDenied: 'บัญชีนี้ไม่มีสิทธิ์ผู้ดูแลระบบ',
      backToUser: 'กลับไปหน้า UniGO!', login: 'ไปหน้าเข้าสู่ระบบ', actionSuccess: 'บันทึกการเปลี่ยนแปลงแล้ว',
      dashboardRefresh: 'อัปเดตข้อมูลเมื่อ', statusSuccess: 'สำเร็จ', statusFailed: 'ไม่สำเร็จ',
      targetId: 'Target ID', requestId: 'Request ID', metadata: 'ข้อมูลประกอบ', noMetadata: 'ไม่มีข้อมูลประกอบที่แสดงได้',
      reportReason: 'ประเภทเหตุผล', reportStatus: 'สถานะรายงาน', auditActor: 'ผู้ดำเนินการ', maxChars: 'ไม่เกิน {count} ตัวอักษร',
    },
    en: {
      checking: 'Checking administrator access…', administrator: 'Administrator', workspace: 'WORKSPACE',
      dashboard: 'Overview', users: 'Users', posts: 'Post moderation', reports: 'Reports', audit: 'Audit Logs',
      secureWorkspace: 'Secure workspace', userView: 'Back to UniGO!', logout: 'Sign out',
      searchUsers: 'Search users by username', overviewEyebrow: 'ADMINISTRATION · OVERVIEW', dashboardTitle: 'System overview',
      dashboardSubtitle: 'Monitor activity and manage UniGO! from one workspace', refresh: 'Refresh',
      moderationQueue: 'MODERATION QUEUE', recentReports: 'Reports to review', viewAll: 'View all', loading: 'Loading…',
      adminOnly: 'ADMIN ONLY', safetyFirst: 'Every change is recorded', auditHint: 'Important actions record the administrator and timestamp in Audit Logs.',
      reviewAudit: 'Review history', peopleEyebrow: 'ADMINISTRATION · PEOPLE', usersTitle: 'User management',
      usersSubtitle: 'Search, inspect, and manage member accounts', search: 'Search', accountStatus: 'Account status',
      allStatuses: 'All statuses', active: 'Active', inactive: 'Suspended', applyFilters: 'Search', clear: 'Clear',
      memberList: 'Members', newestFirst: 'Newest accounts first', selectMember: 'Select a member',
      selectMemberHint: 'Choose a member to inspect details and account status', contentEyebrow: 'ADMINISTRATION · CONTENT',
      postsTitle: 'Post moderation', postsSubtitle: 'Open a post by ID or review it from a report',
      postListUnavailable: 'The current Admin API has no endpoint to list or search posts. Use a Post ID or open a post from a report.',
      postId: 'Post ID', inspectPost: 'Inspect post', noPostSelected: 'No post selected',
      postLookupHint: 'Enter a Post ID or select a post from a report', trustEyebrow: 'ADMINISTRATION · TRUST & SAFETY',
      reportsTitle: 'Report management', reportsSubtitle: 'Review reported content and record decisions', reportQueue: 'Report queue',
      filterStatus: 'Filter status', allReports: 'All reports', pending: 'Pending', dismissed: 'Dismissed',
      actionTaken: 'Action taken', selectReport: 'Select a report', selectReportHint: 'Choose a report to review details and take action',
      securityEyebrow: 'ADMINISTRATION · SECURITY', auditTitle: 'Activity history', auditSubtitle: 'Read-only administrator activity history',
      actorId: 'Actor User ID', action: 'Action', target: 'Target', result: 'Result', allActions: 'All actions',
      allTargets: 'All targets', allResults: 'All results', fromDate: 'From', toDate: 'To',
      auditRangeHint: 'Search up to 90 days · UTC timestamps', auditEntries: 'Audit entries', readOnly: 'Read only',
      footerPrivate: 'Visible only to authorized administrators', reportIdOptional: 'Report ID (optional)',
      linkedReportHint: 'When provided, the report is finalized as action_taken with the post action.',
      cancel: 'Cancel', confirm: 'Confirm', close: 'Close', auditDetail: 'AUDIT DETAIL', auditRecord: 'Audit details',
      retry: 'Retry', noResults: 'No records found', noResultsHint: 'Try changing the filters or search', nextPage: 'Load more',
      showing: 'Showing', userId: 'User ID', username: 'Username', displayName: 'Display name', role: 'Role',
      account: 'Account', createdAt: 'Joined', deactivate: 'Suspend account', reactivate: 'Reactivate account', reason: 'Reason',
      adminNote: 'Admin note', optionalNote: 'Additional note (optional)', deactivateTitle: 'Confirm account suspension',
      reactivateTitle: 'Confirm account reactivation', deactivateDescription: 'The account will be disabled and existing sessions revoked.',
      reactivateDescription: 'The user will need to sign in again.', deactivateReason: 'Reason code',
      deactivateReasonPolicy: 'Policy violation', deactivateReasonSpam: 'Spam or abuse', deactivateReasonSecurity: 'Security concern',
      other: 'Other', reactivateReason: 'Reason code', reviewCleared: 'Review cleared', appealApproved: 'Appeal approved',
      noteRequired: 'Admin note (required)', dismissTitle: 'Confirm report dismissal',
      dismissDescription: 'Add a review note. A finalized report cannot be reopened through this API.',
      actionTakenTitle: 'Confirm action taken', actionTakenDescription: 'This post is hidden. Add a note to finalize this report.',
      hideTitle: 'Hide post', hideDescription: 'The post will be hidden publicly and retained for review.',
      restoreTitle: 'Restore post visibility', restoreDescription: 'Only hidden posts not deleted by their owner can be restored.',
      userReasonRequired: 'Select a reason code', noteRequiredError: 'Enter an admin note', invalidId: 'Enter a valid BIGINT ID',
      fromDateRequired: 'Enter both a start and end date', dateOrder: 'Start date must not be after end date',
      dateRange: 'The search range cannot exceed 90 days', postContent: 'Post content', postOwner: 'Post owner',
      moderationStatus: 'Moderation status', deletedAt: 'Owner deleted at', visible: 'Visible', hidden: 'Hidden',
      ownerDeleted: 'Owner deleted', openPost: 'View post', openPostAndHide: 'Hide post and take action',
      markActionTaken: 'Mark action taken', reportDescription: 'Description', reporter: 'Reporter', reportedPost: 'Reported post',
      reviewedAt: 'Reviewed at', reviewedBy: 'Reviewer ID', adminOnlyNote: 'Admin note', noReportDescription: 'No additional description',
      reportPendingAction: 'This post is visible. Hide it with this report to record the action in one step.',
      hiddenActionHint: 'The post is hidden. You can mark this report as action_taken.',
      ownerDeletedHint: 'The post was deleted by its owner and cannot be restored by Admin.',
      noPostList: 'There is no API to search post listings', statusConflict: 'The record may have changed. Refreshing the latest data.',
      errorPrefix: 'Request failed', networkError: 'Could not reach the API. Check the backend and try again.',
      sessionExpired: 'Your session expired. Returning to sign in.', accessDenied: 'This account is not authorized for Admin access.',
      backToUser: 'Back to UniGO!', login: 'Go to sign in', actionSuccess: 'Changes saved',
      dashboardRefresh: 'Updated', statusSuccess: 'Success', statusFailed: 'Failed', targetId: 'Target ID',
      requestId: 'Request ID', metadata: 'Metadata', noMetadata: 'No permitted metadata', reportReason: 'Reason',
      reportStatus: 'Report status', auditActor: 'Actor', maxChars: 'Maximum {count} characters',
    },
  };

  class ApiError extends Error {
    constructor(status, payload) { super(payload?.message || `HTTP ${status}`); this.status = status; this.payload = payload; }
  }

  function t(key) { return copy[state.language]?.[key] ?? copy.th[key] ?? key; }
  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }
  function icon(name, extraClass = '') {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true');
    svg.classList.add('icon', `icon-${name}`); if (extraClass) svg.classList.add(extraClass);
    for (const [tag, attrs] of iconShapes[name] || []) {
      const shape = document.createElementNS('http://www.w3.org/2000/svg', tag);
      for (const [key, value] of Object.entries(attrs)) shape.setAttribute(key, value);
      svg.append(shape);
    }
    return svg;
  }
  function upgradeStaticIcons() {
    $$('span.icon[class*="icon-"]').forEach(node => {
      const name = [...node.classList].find(c => c.startsWith('icon-'))?.slice(5);
      if (name && iconShapes[name]) node.replaceWith(icon(name));
    });
  }
  function addText(parent, tag, className, text) { const node = element(tag, className, text); parent.append(node); return node; }
  function setChildren(node, ...children) { node.replaceChildren(...children.filter(Boolean)); }
  function getId(value) {
    if (typeof value !== 'string' || !/^[1-9][0-9]{0,19}$/.test(value)) return false;
    try { return BigInt(value) <= 18446744073709551615n; } catch { return false; }
  }
  function dateText(value) {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    return new Intl.DateTimeFormat(state.language === 'th' ? 'th-TH' : 'en-GB', {
      timeZone: 'Asia/Bangkok', dateStyle: 'medium', timeStyle: 'short',
    }).format(date);
  }
  function initials(value) { return Array.from(String(value || '?').trim())[0]?.toUpperCase() || '?'; }
  function routePath(path) { return `${API_ROOT}${path}`; }
  async function api(path, { method = 'GET', body, query } = {}) {
    const url = new URL(routePath(path), window.location.origin);
    if (query) for (const [key, value] of Object.entries(query)) if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value));
    const headers = { Accept: 'application/json' };
    if (body !== undefined) { headers['Content-Type'] = 'application/json'; headers['X-UniGO-CSRF'] = '1'; }
    let response;
    try {
      response = await fetch(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), credentials: 'same-origin', cache: 'no-store' });
    } catch { throw new ApiError(0, { message: t('networkError') }); }
    let payload = null;
    if (response.status !== 204) { try { payload = await response.json(); } catch { payload = null; } }
    if (response.status === 401) {
      showGate(t('sessionExpired'), true);
      const destination = `index.html?next=${encodeURIComponent(`${window.location.pathname}${window.location.hash}`)}`;
      window.setTimeout(() => window.location.assign(destination), 450);
      throw new ApiError(401, payload);
    }
    if (!response.ok) throw new ApiError(response.status, payload);
    return payload;
  }
  function showGate(message, loginLink = false) {
    const gate = $('#auth-gate');
    const card = $('.gate-card', gate);
    const p = element('p', '', message);
    const link = element('a', 'gate-link', loginLink ? t('login') : t('backToUser'));
    link.href = loginLink ? 'index.html' : 'Social%20Community.html';
    setChildren(card, element('span', 'brand-mark', 'UNIGo!'), p, link);
    gate.hidden = false;
    $('#admin-app').hidden = true;
  }
  function showAlert(message, kind = 'error') {
    const alert = $('#global-alert');
    alert.textContent = message;
    alert.className = `global-alert alert-${kind}`;
    alert.hidden = false;
    window.clearTimeout(state.alertTimer);
    state.alertTimer = window.setTimeout(() => { alert.hidden = true; }, kind === 'error' ? 9000 : 4500);
  }
  async function handleError(error, refreshAfterConflict = null) {
    if (error.status === 401) return;
    if (error.status === 403 && error.payload?.errors?.some(item => item.code === 'ADMIN_ACCESS_DENIED')) {
      showGate(t('accessDenied'));
      return;
    }
    const status = error.status ? `HTTP ${error.status} · ` : '';
    showAlert(`${status}${error.message || t('networkError')}`, 'error');
    if (error.status === 409) {
      showAlert(t('statusConflict'), 'error');
      if (refreshAfterConflict) await refreshAfterConflict().catch(() => {});
    }
  }
  function emptyState(title = t('noResults'), hint = t('noResultsHint')) {
    const box = element('div', 'empty-state');
    addText(box, 'strong', '', title);
    addText(box, 'span', '', hint);
    return box;
  }
  function loadingState() {
    const box = element('div', 'inline-loading');
    box.append(icon('refresh'));
    addText(box, 'span', '', t('loading'));
    return box;
  }
  function statusChip(value, label) {
    const safe = String(value || 'unknown').replace(/[^a-z0-9_-]/gi, '').toLowerCase();
    return element('span', `status-chip status-${safe}`, label || t(value) || value || '—');
  }
  function detailItem(parent, label, value) {
    const wrap = element('div', 'detail-item');
    addText(wrap, 'dt', '', label);
    const dd = addText(wrap, 'dd', '', value ?? '—');
    parent.append(wrap);
    return dd;
  }
  function setPagination(target, cursor, onNext, shown = null) {
    const box = $(`#${target}`);
    box.hidden = !cursor;
    if (!cursor) { box.replaceChildren(); return; }
    const label = element('span', '', shown ? `${t('showing')} ${shown}` : '');
    const controls = element('div', 'pagination-controls');
    const next = element('button', 'button button-outline button-small', t('nextPage'));
    next.type = 'button';
    next.addEventListener('click', async () => { next.disabled = true; await onNext(cursor).finally(() => { next.disabled = false; }); });
    controls.append(next);
    setChildren(box, label, controls);
  }
  function setTheme(theme) {
    state.theme = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.dataset.theme = state.theme;
    try { localStorage.setItem('unigo-admin-theme', state.theme); } catch { /* preference remains for this page only */ }
    $('#theme-toggle').setAttribute('aria-label', state.theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
    $('#theme-toggle').setAttribute('title', state.theme === 'dark' ? 'Light mode' : 'Dark mode');
  }
  function setLanguage(language, refresh = true) {
    state.language = language === 'en' ? 'en' : 'th';
    document.documentElement.lang = state.language;
    $$('[data-i18n]').forEach(node => { node.textContent = t(node.dataset.i18n); });
    $$('[data-i18n-placeholder]').forEach(node => { node.placeholder = t(node.dataset.i18nPlaceholder); });
    $$('[data-language]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.language === state.language)));
    $('#admin-name').textContent = state.user?.profile?.displayName || state.user?.username || 'Admin';
    if (state.page && state.user) navigate(state.page, refresh);
  }

  const pageTitles = { dashboard: 'dashboard', users: 'users', posts: 'posts', reports: 'reports', audit: 'audit' };
  async function navigate(page, load = true) {
    if (!pageTitles[page]) page = 'dashboard';
    state.page = page;
    $$('[data-view]').forEach(view => { view.hidden = view.dataset.view !== page; });
    $$('[data-page]').forEach(link => {
      const active = link.dataset.page === page;
      link.classList.toggle('is-active', active);
      if (active) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current');
    });
    $('#crumb-current').textContent = t(pageTitles[page]);
    if (load) {
      if (page === 'dashboard') await loadDashboard();
      if (page === 'users') await loadUsers(false);
      if (page === 'posts' && state.pendingPostId) {
        const id = state.pendingPostId; state.pendingPostId = null; await loadPost(id);
      } else if (page === 'posts' && state.selectedPost) await loadPost(state.selectedPost.id);
      if (page === 'reports') await loadReports(false);
      if (page === 'audit') await loadAudit(false);
    }
    closeMobileNav();
  }
  function go(page) { window.location.hash = page; }

  async function loadDashboard() {
    $('#dashboard-stats').replaceChildren(...Array.from({ length: 4 }, () => element('div', 'stat-skeleton')));
    $('#dashboard-reports').replaceChildren(loadingState());
    try {
      const [summary, queue] = await Promise.all([
        api('/admin/dashboard/summary'),
        api('/admin/reports', { query: { status: 'pending', limit: 4 } }),
      ]);
      const d = summary.data;
      const cards = [
        { key: 'activeUsers', label: state.language === 'th' ? 'สมาชิกที่ใช้งาน' : 'Active members', sub: state.language === 'th' ? 'บัญชีที่ยังเปิดใช้งาน' : 'Accounts currently active', tone: 'blue', icon: 'users', page: 'users' },
        { key: 'visiblePosts', label: state.language === 'th' ? 'โพสต์ที่แสดง' : 'Visible posts', sub: state.language === 'th' ? 'โพสต์สาธารณะที่พร้อมใช้งาน' : 'Public posts available', tone: 'yellow', icon: 'posts', page: 'posts' },
        { key: 'pendingReports', label: state.language === 'th' ? 'รายงานที่รอตรวจ' : 'Pending reports', sub: state.language === 'th' ? 'รายการในคิวตรวจสอบ' : 'Items in the review queue', tone: 'orange', icon: 'reports', page: 'reports' },
        { key: 'publicPortfolios', label: state.language === 'th' ? 'พอร์ตสาธารณะ' : 'Public portfolios', sub: state.language === 'th' ? 'พอร์ตที่เผยแพร่และเจ้าของ active' : 'Published portfolios by active users', tone: 'lilac', icon: 'portfolio', href: 'Portfolio.html' },
      ];
      const nodes = cards.map(item => {
        const card = element(item.href ? 'a' : 'a', `stat-card stat-${item.tone}`);
        card.href = item.href || `#${item.page}`;
        const top = element('span', 'stat-top');
        top.append(element('span', 'stat-label', item.label));
        const badge = element('span', 'stat-icon'); badge.append(icon(item.icon)); top.append(badge);
        const value = element('strong', 'stat-value', Number(d[item.key] ?? 0).toLocaleString(state.language === 'th' ? 'th-TH' : 'en-US'));
        const bottom = element('span', 'stat-foot', item.sub); bottom.append(element('span', 'stat-arrow', '↗'));
        card.append(top, value, bottom);
        return card;
      });
      $('#dashboard-stats').replaceChildren(...nodes);
      renderCompactReports(queue.data.reports || []);
      $('#pending-pill').textContent = String(d.pendingReports || 0);
      $('#pending-pill').hidden = !d.pendingReports;
      $('#dashboard-updated').textContent = `${t('dashboardRefresh')} ${dateText(d.generatedAt)}`;
    } catch (error) { $('#dashboard-stats').replaceChildren(emptyState(t('networkError'), error.message)); $('#dashboard-reports').replaceChildren(emptyState()); await handleError(error); }
  }
  function renderCompactReports(reports) {
    if (!reports.length) { $('#dashboard-reports').replaceChildren(emptyState(t('noResults'), t('noResultsHint'))); return; }
    const nodes = reports.map(report => {
      const row = element('a', 'compact-report'); row.href = '#reports';
      const main = element('span', 'compact-report-main');
      addText(main, 'strong', '', `${report.reason || t('reports')} · #${report.id}`);
      addText(main, 'small', '', `${t('reportedPost')} #${report.postId} · ${dateText(report.createdAt)}`);
      row.append(main, statusChip(report.status, t(report.status)));
      row.addEventListener('click', () => { state.selectedReportId = report.id; });
      return row;
    });
    $('#dashboard-reports').replaceChildren(...nodes);
  }

  function userQuery(cursor) {
    const params = { limit: 20, cursor };
    const query = $('#users-query').value.trim();
    const status = $('#users-status').value;
    if (query) params.query = query;
    if (status) params.status = status;
    return params;
  }
  async function loadUsers(append, cursor) {
    const list = $('#users-list');
    if (!append) { state.users = []; state.usersCursor = null; list.replaceChildren(loadingState()); }
    try {
      const response = await api('/admin/users', { query: userQuery(cursor) });
      const rows = response.data.users || [];
      state.users = append ? [...state.users, ...rows] : rows;
      state.usersCursor = response.data.nextCursor;
      renderUsers();
      setPagination('users-pagination', state.usersCursor, c => loadUsers(true, c), state.users.length);
      if (!append && state.selectedUserId) await loadUserDetail(state.selectedUserId);
    } catch (error) { if (!append) list.replaceChildren(emptyState(t('networkError'), error.message)); await handleError(error, () => loadUsers(false)); }
  }
  function renderUsers() {
    const list = $('#users-list');
    $('#users-count').textContent = `· ${state.users.length}`;
    if (!state.users.length) { list.replaceChildren(emptyState()); return; }
    const rows = state.users.map(user => {
      const row = element('button', `record-row${user.id === state.selectedUserId ? ' is-selected' : ''}`);
      row.type = 'button';
      row.append(element('span', 'record-avatar', initials(user.displayName || user.username)));
      const main = element('span', 'record-main');
      addText(main, 'strong', '', user.displayName || user.username);
      addText(main, 'small', '', `@${user.username} · ${t('userId')} ${user.id}`);
      row.append(main);
      const trailing = element('span', 'record-trailing');
      trailing.append(statusChip(user.isActive ? 'active' : 'inactive', t(user.isActive ? 'active' : 'inactive')));
      addText(trailing, 'small', 'role-label', user.role);
      row.append(trailing);
      row.addEventListener('click', () => { state.selectedUserId = user.id; renderUsers(); loadUserDetail(user.id); });
      return row;
    });
    list.replaceChildren(...rows);
  }
  async function loadUserDetail(id) {
    const panel = $('#user-detail'); panel.replaceChildren(loadingState());
    try {
      const response = await api(`/admin/users/${encodeURIComponent(id)}`);
      const user = response.data.user;
      const wrap = element('div', 'detail-panel-inner');
      const heading = element('header', 'detail-heading');
      const title = element('div');
      addText(title, 'p', 'eyebrow', t('account'));
      addText(title, 'h2', '', user.displayName || user.username);
      addText(title, 'small', '', `@${user.username}`);
      heading.append(title, statusChip(user.isActive ? 'active' : 'inactive', t(user.isActive ? 'active' : 'inactive')));
      const grid = element('dl', 'detail-grid');
      detailItem(grid, t('userId'), user.id); detailItem(grid, t('username'), `@${user.username}`);
      detailItem(grid, t('displayName'), user.displayName || '—'); detailItem(grid, t('role'), user.role);
      detailItem(grid, t('accountStatus'), t(user.isActive ? 'active' : 'inactive')); detailItem(grid, t('createdAt'), dateText(user.createdAt));
      const actions = element('div', 'detail-actions');
      if (user.role === 'user' && user.isActive && user.id !== state.user.id) actions.append(actionButton('deactivate', 'button button-danger-outline button-small', t('deactivate'), () => openUserAction(user, false)));
      if (user.role === 'user' && !user.isActive) actions.append(actionButton('reactivate', 'button button-primary button-small', t('reactivate'), () => openUserAction(user, true)));
      if (user.role !== 'user') actions.append(element('p', 'detail-note', t('accessDenied')));
      if (user.id === state.user.id) actions.append(element('p', 'detail-note', t('accessDenied')));
      wrap.append(heading, grid, actions);
      panel.className = 'surface-panel detail-panel'; panel.replaceChildren(wrap);
    } catch (error) { panel.replaceChildren(emptyState(t('networkError'), error.message)); await handleError(error); }
  }
  function actionButton(key, cls, label, fn) { const b = element('button', cls, label); b.type = 'button'; b.dataset.action = key; b.addEventListener('click', fn); return b; }

  async function loadPost(id) {
    if (!getId(String(id))) { showAlert(t('invalidId')); return; }
    const panel = $('#post-detail'); panel.className = 'surface-panel post-detail-wrap'; panel.replaceChildren(loadingState());
    $('#post-id-input').value = String(id);
    try {
      const response = await api(`/admin/posts/${encodeURIComponent(String(id))}`);
      const post = response.data.post; state.selectedPost = post;
      renderPost(post);
    } catch (error) { panel.replaceChildren(emptyState(t('noResults'), error.message)); await handleError(error, () => loadPost(id)); }
  }
  function renderPost(post) {
    const panel = $('#post-detail'); panel.className = 'surface-panel post-detail-wrap';
    const header = element('header', 'post-detail-header');
    const heading = element('div', 'detail-heading');
    const title = element('div');
    addText(title, 'p', 'eyebrow', `${t('postId')} ${post.id}`);
    addText(title, 'h2', '', t('postContent'));
    heading.append(title, statusChip(post.deletedAt ? 'inactive' : post.moderationStatus, post.deletedAt ? t('ownerDeleted') : t(post.moderationStatus)));
    const meta = element('div', 'post-meta');
    meta.append(statusChip(post.moderationStatus, `${t('moderationStatus')}: ${t(post.moderationStatus)}`));
    if (post.deletedAt) meta.append(statusChip('inactive', t('ownerDeleted')));
    const owner = element('div', 'detail-grid'); detailItem(owner, t('postOwner'), post.userId); detailItem(owner, t('createdAt'), dateText(post.createdAt));
    const content = element('div', 'post-detail-content', post.content || '—');
    const actions = element('div', 'detail-actions');
    if (!post.deletedAt && post.moderationStatus === 'visible') actions.append(actionButton('hide-post', 'button button-danger button-small', t('hideTitle'), () => openPostAction(post, 'hide')));
    if (!post.deletedAt && post.moderationStatus === 'hidden') actions.append(actionButton('restore-post', 'button button-primary button-small', t('restoreTitle'), () => openPostAction(post, 'restore')));
    if (post.deletedAt) actions.append(element('p', 'post-warning', t('ownerDeletedHint')));
    addText(panel, 'p', 'eyebrow', `${t('postId')} ${post.id}`);
    panel.append(heading, meta, owner, content, actions);
  }

  async function loadReports(append, cursor) {
    const list = $('#reports-list');
    if (!append) { state.reports = []; state.reportsCursor = null; list.replaceChildren(loadingState()); }
    try {
      const query = { limit: 20, cursor };
      if ($('#reports-status').value) query.status = $('#reports-status').value;
      const response = await api('/admin/reports', { query });
      const rows = response.data.reports || [];
      state.reports = append ? [...state.reports, ...rows] : rows;
      state.reportsCursor = response.data.nextCursor;
      renderReports();
      setPagination('reports-pagination', state.reportsCursor, c => loadReports(true, c), state.reports.length);
      if (state.selectedReportId) await loadReportDetail(state.selectedReportId);
      else if (!append && state.reports.length) { state.selectedReportId = state.reports[0].id; renderReports(); await loadReportDetail(state.selectedReportId); }
    } catch (error) { if (!append) list.replaceChildren(emptyState(t('networkError'), error.message)); await handleError(error, () => loadReports(false)); }
  }
  function renderReports() {
    const list = $('#reports-list');
    if (!state.reports.length) { list.replaceChildren(emptyState()); return; }
    const rows = state.reports.map(report => {
      const row = element('button', `record-row${report.id === state.selectedReportId ? ' is-selected' : ''}`);
      row.type = 'button'; row.append(element('span', 'record-avatar', initials(report.reason)));
      const main = element('span', 'record-main');
      addText(main, 'strong', '', `${report.reason || t('reports')} · #${report.id}`);
      addText(main, 'small', '', `${t('reportedPost')} #${report.postId}`);
      row.append(main);
      const trailing = element('span', 'record-trailing');
      trailing.append(statusChip(report.status, t(report.status)));
      addText(trailing, 'small', 'record-date', dateText(report.createdAt)); row.append(trailing);
      row.addEventListener('click', () => { state.selectedReportId = report.id; renderReports(); loadReportDetail(report.id); });
      return row;
    });
    list.replaceChildren(...rows);
  }
  async function loadReportDetail(id) {
    const panel = $('#report-detail'); panel.className = 'surface-panel report-detail-panel'; panel.replaceChildren(loadingState());
    try {
      const response = await api(`/admin/reports/${encodeURIComponent(id)}`);
      const report = response.data.report; state.selectedReport = report;
      state.selectedReportPost = null;
      try { const postResponse = await api(`/admin/posts/${encodeURIComponent(report.postId)}`); state.selectedReportPost = postResponse.data.post; } catch (error) { if (error.status === 401) throw error; }
      renderReportDetail(report, state.selectedReportPost);
    } catch (error) { panel.replaceChildren(emptyState(t('noResults'), error.message)); await handleError(error); }
  }
  function renderReportDetail(report, post) {
    const panel = $('#report-detail'); panel.className = 'surface-panel report-detail-panel';
    const head = element('header', 'detail-heading');
    const title = element('div'); addText(title, 'p', 'eyebrow', `${t('reports')} · #${report.id}`); addText(title, 'h2', '', report.reason || '—');
    head.append(title, statusChip(report.status, t(report.status)));
    const reporter = element('div', 'reporter-card'); reporter.append(element('span', 'record-avatar', initials(report.reporter?.username)));
    const reporterCopy = element('span'); addText(reporterCopy, 'strong', '', report.reporter?.username || '—'); addText(reporterCopy, 'small', '', `${t('reporter')} ID ${report.reporter?.id || '—'}`); reporter.append(reporterCopy);
    const postBox = element('div', 'post-reference');
    const postCopy = element('span'); addText(postCopy, 'strong', '', `${t('reportedPost')} · #${report.postId}`); addText(postCopy, 'small', '', post ? `${t(post.deletedAt ? 'ownerDeleted' : post.moderationStatus)} · ${post.userId}` : t('noResultsHint'));
    const open = actionButton('open-post', 'button button-outline button-small', t('openPost'), () => {
      state.selectedPost = null; state.pendingPostId = report.postId;
      if (state.page === 'posts') { const id = state.pendingPostId; state.pendingPostId = null; loadPost(id); }
      else go('posts');
    });
    postBox.append(postCopy, open);
    const grid = element('dl', 'detail-grid'); detailItem(grid, t('reportStatus'), t(report.status)); detailItem(grid, t('createdAt'), dateText(report.createdAt));
    detailItem(grid, t('reviewedBy'), report.reviewedBy || '—'); detailItem(grid, t('reviewedAt'), dateText(report.reviewedAt));
    const actions = element('div', 'detail-actions');
    if (report.status === 'pending') {
      actions.append(actionButton('dismiss-report', 'button button-quiet button-small', t('dismissed'), () => openReportAction(report, 'dismiss')));
      if (post?.moderationStatus === 'hidden') actions.append(actionButton('action-taken', 'button button-primary button-small', t('markActionTaken'), () => openReportAction(report, 'action-taken')));
      else if (post && !post.deletedAt && post.moderationStatus === 'visible') actions.append(actionButton('hide-with-report', 'button button-danger button-small', t('openPostAndHide'), () => openPostAction(post, 'hide', report.id)));
      else actions.append(element('span', 'detail-note', t('ownerDeletedHint')));
    }
    panel.append(head, reporter, postBox, grid);
    if (report.description) { const desc = element('div', 'detail-note'); addText(desc, 'strong', '', `${t('reportDescription')}: `); desc.append(document.createTextNode(report.description)); panel.append(desc); }
    if (report.adminNote) { const note = element('div', 'detail-note'); addText(note, 'strong', '', `${t('adminOnlyNote')}: `); note.append(document.createTextNode(report.adminNote)); panel.append(note); }
    if (report.status === 'pending' && post?.moderationStatus === 'hidden') panel.append(element('p', 'detail-note', t('hiddenActionHint')));
    if (report.status === 'pending' && post?.moderationStatus === 'visible') panel.append(element('p', 'detail-note', t('reportPendingAction')));
    panel.append(actions);
  }

  function auditQuery(cursor) {
    const form = $('#audit-filter'); const data = new FormData(form); const query = { limit: 20, cursor };
    for (const key of ['actorUserId', 'action', 'targetType', 'result']) { const value = String(data.get(key) || '').trim(); if (value) query[key] = value; }
    const from = String(data.get('startDate') || ''); const to = String(data.get('endDate') || '');
    if (from || to) {
      if (!from || !to) throw new Error(t('fromDateRequired'));
      const fromDate = new Date(`${from}T00:00:00.000Z`); const toDate = new Date(`${to}T23:59:59.000Z`);
      if (fromDate > toDate) throw new Error(t('dateOrder'));
      const endExclusive = new Date(`${to}T00:00:00.000Z`).getTime() + 86400000;
      if (endExclusive - fromDate.getTime() > 90 * 86400000) throw new Error(t('dateRange'));
      query.startDate = fromDate.toISOString(); query.endDate = toDate.toISOString();
    }
    if (query.actorUserId && !getId(query.actorUserId)) throw new Error(t('invalidId'));
    return query;
  }
  async function loadAudit(append, cursor) {
    const list = $('#audit-list');
    let query;
    try { query = auditQuery(cursor); } catch (error) { showAlert(error.message, 'error'); return; }
    if (!append) { state.auditLogs = []; state.auditCursor = null; list.replaceChildren(loadingState()); }
    try {
      const response = await api('/admin/audit-logs', { query });
      const rows = response.data.logs || [];
      state.auditLogs = append ? [...state.auditLogs, ...rows] : rows;
      state.auditCursor = response.data.nextCursor;
      renderAudit();
      setPagination('audit-pagination', state.auditCursor, c => loadAudit(true, c), state.auditLogs.length);
    } catch (error) { if (!append) list.replaceChildren(emptyState(t('networkError'), error.message)); await handleError(error, () => loadAudit(false)); }
  }
  function renderAudit() {
    const list = $('#audit-list');
    if (!state.auditLogs.length) { list.replaceChildren(emptyState()); return; }
    const rows = state.auditLogs.map(log => {
      const row = element('button', 'record-row audit-record'); row.type = 'button'; row.append(element('span', 'record-avatar', initials(log.actor?.username)));
      const main = element('span', 'record-main'); addText(main, 'strong', '', log.action); addText(main, 'small', '', `${log.actor?.username || '—'} · ${log.targetType || '—'}`);
      row.append(main);
      const trailing = element('span', 'record-trailing'); trailing.append(statusChip(log.result === 'success' ? 'active' : 'inactive', t(log.result === 'success' ? 'statusSuccess' : 'statusFailed')));
      addText(trailing, 'small', 'record-date', dateText(log.createdAt)); row.append(element('span', 'audit-target', `${log.targetType || '—'} #${log.targetId || '—'}`), trailing);
      row.addEventListener('click', () => loadAuditDetail(log.id)); return row;
    });
    list.replaceChildren(...rows);
  }
  async function loadAuditDetail(id) {
    try {
      const response = await api(`/admin/audit-logs/${encodeURIComponent(id)}`);
      renderAuditDetail(response.data.log);
      $('#audit-dialog').showModal();
    } catch (error) { await handleError(error); }
  }
  function renderAuditDetail(log) {
    const body = $('#audit-detail-content'); body.replaceChildren();
    const grid = element('div', 'audit-detail-grid');
    detailItem(grid, t('auditActor'), `${log.actor?.username || '—'} · ${log.actor?.id || '—'}`);
    detailItem(grid, t('action'), log.action); detailItem(grid, t('target'), log.targetType || '—'); detailItem(grid, t('targetId'), log.targetId || '—');
    detailItem(grid, t('result'), log.result === 'success' ? t('statusSuccess') : t('statusFailed'));
    detailItem(grid, t('createdAt'), dateText(log.createdAt));
    detailItem(grid, t('requestId'), log.requestId || '—');
    const metaWrap = element('div', 'detail-item wide'); addText(metaWrap, 'dt', '', t('metadata'));
    const meta = log.metadata && Object.keys(log.metadata).length ? log.metadata : null;
    addText(metaWrap, 'pre', 'audit-metadata', meta ? JSON.stringify(meta, null, 2) : t('noMetadata'));
    grid.append(metaWrap); body.append(grid);
  }

  function setDialog({ title, description, action, noteRequired = true, noteMax = 1000, reasonCodes = null, showReportLink = false, reasonLabel = t('reason') }) {
    state.dialogAction = action;
    $('#dialog-title').textContent = title;
    $('#dialog-description').textContent = description || '';
    $('#dialog-error').hidden = true;
    $('#dialog-error').textContent = '';
    $('#admin-note').value = '';
    $('#admin-note').maxLength = noteMax;
    $('#note-label').textContent = noteRequired ? t('noteRequired') : t('optionalNote');
    $('#note-help').textContent = t('maxChars').replace('{count}', String(noteMax));
    $('#reason-field').hidden = !reasonCodes;
    $('#report-link-field').hidden = !showReportLink;
    $('#linked-report-id').value = '';
    $('#note-field').hidden = false;
    const reasonSelect = $('#reason-code');
    if (reasonCodes) {
      const options = reasonCodes.map(([value, label]) => { const option = element('option', '', label); option.value = value; return option; });
      reasonSelect.replaceChildren(...options);
      $('#reason-label').textContent = reasonLabel;
    } else reasonSelect.replaceChildren();
    $('#dialog-submit').disabled = false;
    $('#action-dialog').showModal();
  }
  function openUserAction(user, reactivate) {
    const reasonCodes = reactivate
      ? [['review_cleared', t('reviewCleared')], ['appeal_approved', t('appealApproved')], ['other', t('other')]]
      : [['policy_violation', t('deactivateReasonPolicy')], ['spam_abuse', t('deactivateReasonSpam')], ['security_concern', t('deactivateReasonSecurity')], ['other', t('other')]];
    setDialog({ title: `${reactivate ? t('reactivateTitle') : t('deactivateTitle')} · ${user.username}`, description: reactivate ? t('reactivateDescription') : t('deactivateDescription'), reasonCodes, noteRequired: false, noteMax: 500, reasonLabel: reactivate ? t('reactivateReason') : t('deactivateReason'), action: async body => {
      await api(`/admin/users/${encodeURIComponent(user.id)}/${reactivate ? 'reactivate' : 'deactivate'}`, { method: 'POST', body });
      state.selectedUserId = user.id;
      await Promise.all([loadUsers(false), loadDashboard()]);
    } });
  }
  function openPostAction(post, action, reportId = null) {
    if (post.deletedAt) { showAlert(t('ownerDeletedHint')); return; }
    const hide = action === 'hide';
    setDialog({ title: `${hide ? t('hideTitle') : t('restoreTitle')} · #${post.id}`, description: hide ? t('hideDescription') : t('restoreDescription'), noteRequired: true, noteMax: 1000, showReportLink: hide && !reportId, action: async body => {
      if (hide) {
        const linkedId = reportId || $('#linked-report-id').value.trim();
        if (linkedId) { if (!getId(linkedId)) throw new Error(t('invalidId')); body.reportId = linkedId; }
      }
      await api(`/admin/posts/${encodeURIComponent(post.id)}/${hide ? 'hide' : 'restore'}`, { method: 'POST', body });
      await loadPost(post.id);
      await loadDashboard();
      if (reportId) {
        $('#reports-status').value = '';
        state.selectedReportId = reportId;
        await loadReports(false);
        await loadReportDetail(reportId);
      } else if (state.selectedReportId) await loadReportDetail(state.selectedReportId);
    } });
  }
  function openReportAction(report, action) {
    const dismiss = action === 'dismiss';
    setDialog({ title: `${dismiss ? t('dismissTitle') : t('actionTakenTitle')} · #${report.id}`, description: dismiss ? t('dismissDescription') : t('actionTakenDescription'), noteRequired: true, noteMax: 1000, action: async body => {
      await api(`/admin/reports/${encodeURIComponent(report.id)}/${dismiss ? 'dismiss' : 'action-taken'}`, { method: 'POST', body });
      $('#reports-status').value = '';
      state.selectedReportId = report.id;
      await Promise.all([loadReports(false), loadDashboard()]);
      await loadReportDetail(report.id);
    } });
  }
  async function submitAction(event) {
    event.preventDefault();
    if (!state.dialogAction || state.busy) return;
    const note = $('#admin-note').value.trim();
    const required = $('#note-label').textContent === t('noteRequired');
    const reason = $('#reason-field').hidden ? null : $('#reason-code').value;
    if (required && !note) return setDialogError(t('noteRequiredError'));
    if (reason !== null && !reason) return setDialogError(t('userReasonRequired'));
    const body = {};
    if (!$('#reason-field').hidden) body.reasonCode = reason;
    if (note) body.adminNote = note;
    const submit = $('#dialog-submit'); state.busy = true; submit.disabled = true;
    try {
      await state.dialogAction(body);
      $('#action-dialog').close(); showAlert(t('actionSuccess'), 'success');
    } catch (error) { setDialogError(`${error.status ? `HTTP ${error.status} · ` : ''}${error.message}`); await handleError(error, () => refreshCurrent()); }
    finally { state.busy = false; submit.disabled = false; }
  }
  function setDialogError(message) { const box = $('#dialog-error'); box.textContent = message; box.hidden = false; }

  async function refreshCurrent() {
    if (state.page === 'dashboard') return loadDashboard();
    if (state.page === 'users') return loadUsers(false);
    if (state.page === 'posts' && state.selectedPost) return loadPost(state.selectedPost.id);
    if (state.page === 'reports') return loadReports(false);
    if (state.page === 'audit') return loadAudit(false);
  }
  function closeMobileNav() {
    $('#admin-sidebar').classList.remove('is-open'); $('#sidebar-scrim').hidden = true;
    $('#sidebar-toggle').setAttribute('aria-expanded', 'false');
  }
  function wireEvents() {
    window.addEventListener('hashchange', () => navigate(window.location.hash.slice(1) || 'dashboard'));
    $$('[data-page]').forEach(link => link.addEventListener('click', event => { event.preventDefault(); go(link.dataset.page); }));
    $$('[data-refresh]').forEach(button => button.addEventListener('click', () => refreshCurrent()));
    $('#users-filter').addEventListener('submit', event => { event.preventDefault(); state.selectedUserId = null; loadUsers(false); });
    $('#users-clear').addEventListener('click', () => { $('#users-filter').reset(); state.selectedUserId = null; loadUsers(false); });
    $('#reports-status').addEventListener('change', () => { state.selectedReportId = null; state.selectedReport = null; loadReports(false); });
    $('#post-lookup').addEventListener('submit', event => { event.preventDefault(); const id = $('#post-id-input').value.trim(); if (!getId(id)) return showAlert(t('invalidId')); state.selectedPost = null; loadPost(id); });
    $('#audit-filter').addEventListener('submit', event => { event.preventDefault(); loadAudit(false); });
    $('#audit-clear').addEventListener('click', () => { $('#audit-filter').reset(); loadAudit(false); });
    $('#action-form').addEventListener('submit', submitAction);
    $$('[data-dialog-close]').forEach(button => button.addEventListener('click', () => $('#action-dialog').close()));
    $$('[data-audit-close]').forEach(button => button.addEventListener('click', () => $('#audit-dialog').close()));
    $('#theme-toggle').addEventListener('click', () => setTheme(state.theme === 'dark' ? 'light' : 'dark'));
    $$('[data-language]').forEach(button => button.addEventListener('click', () => setLanguage(button.dataset.language)));
    $('#sidebar-toggle').addEventListener('click', () => {
      const open = !$('#admin-sidebar').classList.contains('is-open');
      $('#admin-sidebar').classList.toggle('is-open', open); $('#sidebar-scrim').hidden = !open;
      $('#sidebar-toggle').setAttribute('aria-expanded', String(open));
    });
    $('#sidebar-scrim').addEventListener('click', closeMobileNav);
    $('#global-admin-search').addEventListener('keydown', event => {
      if (event.key === 'Enter') { event.preventDefault(); $('#users-query').value = event.currentTarget.value.trim(); if (state.page === 'users') loadUsers(false); else go('users'); }
    });
    document.addEventListener('keydown', event => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); $('#global-admin-search').focus(); }
    });
    $('#logout-button').addEventListener('click', async event => {
      const button = event.currentTarget; button.disabled = true;
      try { await api('/auth/logout', { method: 'POST', body: {} }); window.location.assign('index.html'); }
      catch (error) { await handleError(error); button.disabled = false; }
    });
  }
  function applyLanguageAndTheme() {
    try { const savedTheme = localStorage.getItem('unigo-admin-theme'); setTheme(savedTheme === 'dark' ? 'dark' : 'light'); }
    catch { setTheme('light'); }
    setLanguage('th', false);
  }
  async function init() {
    upgradeStaticIcons();
    wireEvents(); applyLanguageAndTheme();
    try {
      const response = await api('/auth/me');
      const user = response?.data?.user;
      if (!user?.id || user.role !== 'admin') { showGate(t('accessDenied')); return; }
      state.user = user;
      const displayName = user.profile?.displayName || user.username || 'Admin';
      $('#admin-name').textContent = displayName;
      $('#admin-avatar').textContent = initials(displayName);
      $('#auth-gate').hidden = true; $('#admin-app').hidden = false;
      await navigate(window.location.hash.slice(1) || 'dashboard');
    } catch (error) {
      if (error.status === 401) return;
      showGate(`${t('networkError')} ${error.message}`, true);
    }
  }

  init();
})();
