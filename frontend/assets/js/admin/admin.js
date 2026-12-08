// สารบัญฟังก์ชันในไฟล์นี้
// สถานะ ตัวกรอง และข้อมูลประกอบ
//   t, upgradeStaticIcons, dateText, initials
//   routePath, emptyState, statusChip, detailItem
//   navigate, go, userQuery, actionButton
//   auditQuery, refreshCurrent, applyLanguageAndTheme
// แสดงผลและสร้างส่วนหน้าจอ
//   element, icon, showGate, showAlert
//   renderCompactReports, renderUsers, renderPost, renderReports
//   renderReportDetail, renderAudit, renderAuditDetail
// บันทึกและเปลี่ยนข้อมูล
//   addText, setChildren, setPagination, setTheme
//   setLanguage, setDialog, submitAction, setDialogError
// อ่านข้อมูลและเรียก API
//   getId, api, loadingState, loadDashboard
//   loadUsers, loadUserDetail, loadPost, loadReports
//   loadReportDetail, loadAudit, loadAuditDetail
// เหตุการณ์และการเปิดปิดหน้าต่าง
//   handleError, openUserAction, openPostAction, openReportAction
//   closeMobileNav, wireEvents, init

// จัดการหน้าตรวจสอบผู้ใช้ โพสต์ รายงาน และประวัติของแอดมิน
(() => {
  'use strict';

  // เก็บ “/api/v1” ไว้ใน API_ROOT
  const API_ROOT = '/api/v1';
  // หาองค์ประกอบที่ตรงกับตัวเลือก
  const $ = (selector, root = document) => root.querySelector(selector);
  // หารายการองค์ประกอบที่ตรงกับตัวเลือก
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  // เก็บ ออบเจ็กต์ที่รวม user, page, language, theme, users, usersCursor และข้อมูลอื่นในวงเล็บปีกกา ไว้ใน state
  const state = {
    user: null, page: 'dashboard', language: 'th', theme: 'light',
    users: [], usersCursor: null, reports: [], reportsCursor: null,
    auditLogs: [], auditCursor: null, selectedUserId: null,
    selectedReportId: null, selectedReport: null, selectedReportPost: null,
    selectedPost: null, pendingPostId: null, dialogAction: null, busy: false, alertTimer: null,
  };
  // เก็บ ออบเจ็กต์ที่รวม menu, search, theme, dashboard, users, posts และข้อมูลอื่นในวงเล็บปีกกา ไว้ใน iconShapes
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

  // เก็บ ออบเจ็กต์ที่รวม th, en ไว้ใน copy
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

  // เลือกข้อความตามภาษาที่ใช้อยู่
  function t(key) { return copy[state.language]?.[key] ?? copy.th[key] ?? key; }
  // สร้างองค์ประกอบพร้อมคลาสและข้อความ
  function element(tag, className, text) {
    // ค่าที่รับมา: tag / className / text = ข้อความที่ต้องแสดงหรือบันทึก

    // สร้างแท็ก tag ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน node
    const node = document.createElement(tag);
    // ถ้า className เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (className) node.className = className;
    // ถ้า text ไม่เท่ากับ undefined และ text ไม่เท่ากับ null ให้ทำคำสั่งในเงื่อนไขนี้
    if (text !== undefined && text !== null) node.textContent = String(text);
    // ส่งค่าใน node กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return node;
  }
  // สร้างไอคอนตามชื่อที่ส่งมา
  function icon(name, extraClass = '') {
    // ค่าที่รับมา: name = ชื่อที่ใช้ระบุรายการ / extraClass

    // เรียก document.createElementNS() โดยส่ง “http://www.w3.org/2000/svg”, “svg” แล้วเก็บผลไว้ใน svg
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    // กำหนดคุณสมบัติ “viewBox” ของ svg เป็น “0 0 24 24”
    svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true');
    // เพิ่มคลาส “icon” ของ svg เพื่ออัปเดตหน้าตาหรือสถานะ
    svg.classList.add('icon', `icon-${name}`); if (extraClass) svg.classList.add(extraClass);
    // อ่าน iconShapes[name] || [] ทีละรายการแล้วทำคำสั่งในลูป
    for (const [tag, attrs] of iconShapes[name] || []) {
      // เรียก document.createElementNS() โดยส่ง “http://www.w3.org/2000/svg”, tag แล้วเก็บผลไว้ใน shape
      const shape = document.createElementNS('http://www.w3.org/2000/svg', tag);
      // อ่าน Object.entries(attrs) ทีละรายการแล้วทำคำสั่งในลูป
      for (const [key, value] of Object.entries(attrs)) shape.setAttribute(key, value);
      // เพิ่ม shape ลงใน svg
      svg.append(shape);
    }
    // ส่งค่าใน svg กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return svg;
  }
  // เปลี่ยนตำแหน่งไอคอนที่เตรียมไว้ให้เป็นไอคอนจริง
  function upgradeStaticIcons() {
    // ทำคำสั่งด้านในทีละรายการของ $$('span.icon[class*="icon-"]')
    $$('span.icon[class*="icon-"]').forEach(node => {
      // เก็บ [...node.classList].find(c => c.startsWith('icon-'))?.slice(5) ไว้ใน name
      const name = [...node.classList].find(c => c.startsWith('icon-'))?.slice(5);
      // ถ้า name เป็นจริงหรือมีค่า และ iconShapes[name] เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (name && iconShapes[name]) node.replaceWith(icon(name));
    });
  }
  // เพิ่มองค์ประกอบที่มีข้อความลงในตำแหน่งที่กำหนด
  function addText(parent, tag, className, text) { const node = element(tag, className, text); parent.append(node); return node; }
  // แทนที่เนื้อหาเดิมด้วยรายการใหม่
  function setChildren(node, ...children) { node.replaceChildren(...children.filter(Boolean)); }
  // อ่านรหัสรายการและตรวจรูปแบบก่อนใช้
  function getId(value) {
    // ค่าที่รับมา: value = ค่าที่ต้องการตรวจหรือใช้งาน

    // ถ้า typeof value ไม่เท่ากับ “string” หรือ /^[1-9][0-9]{0,19}$/.test(value) เป็นค่าว่างหรือ false ให้ส่ง false กลับไปทันที
    if (typeof value !== 'string' || !/^[1-9][0-9]{0,19}$/.test(value)) return false;
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try { return BigInt(value) <= 18446744073709551615n; } catch { return false; }
  }
  // จัดวันเวลาให้อ่านง่ายก่อนนำไปแสดง
  function dateText(value) {
    // ค่าที่รับมา: value = ค่าที่ต้องการตรวจหรือใช้งาน

    // ถ้า value เป็นค่าว่างหรือ false ให้ส่ง '—' กลับไปทันที
    if (!value) return '—';
    // สร้างค่าวันเวลาจากข้อมูลที่รับมา แล้วเก็บไว้ใน date
    const date = new Date(value);
    // ถ้า Number.isNaN(date.getTime()) เป็นจริงหรือมีค่า ให้ส่ง '—' กลับไปทันที
    if (Number.isNaN(date.getTime())) return '—';
    // ส่ง เรียก new Intl.DateTimeFormat(state.language === 'th' ? 'th-TH' : 'en-GB', { timeZone: 'Asia/Bangkok'.format() โดยส่ง date กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return new Intl.DateTimeFormat(state.language === 'th' ? 'th-TH' : 'en-GB', {
      timeZone: 'Asia/Bangkok', dateStyle: 'medium', timeStyle: 'short',
    }).format(date);
  }
  // ใช้ตัวอักษรแรกของชื่อแทนรูปโปรไฟล์
  function initials(value) { return Array.from(String(value || '?').trim())[0]?.toUpperCase() || '?'; }
  // เติมพาธหลักของ API ให้เส้นทางที่เรียก
  function routePath(path) { return `${API_ROOT}${path}`; }
  // ส่งคำขอไปยัง API และอ่านผลตอบกลับ
  async function api(path, { method = 'GET', body, query } = {}) {
    // ค่าที่รับมา: path = เส้นทางที่จะเรียก / แยกค่าจากออบเจ็กต์ method, body, query

    // แยกที่อยู่เว็บออกเป็นส่วนต่าง ๆ เช่น พาธและคำค้น แล้วเก็บไว้ใน url
    const url = new URL(routePath(path), window.location.origin);
    // ถ้า query เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (query) for (const [key, value] of Object.entries(query)) if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value));
    // เก็บ ออบเจ็กต์ที่รวม Accept ไว้ใน headers
    const headers = { Accept: 'application/json' };
    // ถ้า body ไม่เท่ากับ undefined ให้ทำคำสั่งในเงื่อนไขนี้
    if (body !== undefined) { headers['Content-Type'] = 'application/json'; headers['X-UniGO-CSRF'] = '1'; }
    // เตรียมตัวแปร response ไว้รับค่าภายหลัง
    let response;
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
      // เก็บ ผลจาก ส่งคำขอไป url แล้วรอผลตอบกลับ ไว้ใน response
      response = await fetch(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), credentials: 'same-origin', cache: 'no-store' });
    } catch { throw new ApiError(0, { message: t('networkError') }); }
    // เก็บ null ไว้ใน payload
    let payload = null;
    // ถ้า response.status ไม่เท่ากับ 204 ให้ทำคำสั่งในเงื่อนไขนี้
    if (response.status !== 204) { try { payload = await response.json(); } catch { payload = null; } }
    // ถ้า response.status เท่ากับ 401 ให้ทำคำสั่งในเงื่อนไขนี้
    if (response.status === 401) {
      // เรียก showGate() เพื่อแสดงหน้าสถานะเมื่อยังเข้าใช้งานส่วนแอดมินไม่ได้
      showGate(t('sessionExpired'), true);
      // เก็บ ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...} ไว้ใน destination
      const destination = `index.html?next=${encodeURIComponent(`${window.location.pathname}${window.location.hash}`)}`;
      // ตั้งให้เรียกฟังก์ชันด้านในหลังรอเวลาที่ระบุ หน่วยเป็นมิลลิวินาที
      window.setTimeout(() => window.location.assign(destination), 450);
      // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
      throw new ApiError(401, payload);
    }
    // ถ้า response.ok เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (!response.ok) throw new ApiError(response.status, payload);
    // ส่งค่าใน payload กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return payload;
  }
  // แสดงหน้าสถานะเมื่อยังเข้าใช้งานส่วนแอดมินไม่ได้
  function showGate(message, loginLink = false) {
    // ค่าที่รับมา: message = ข้อความที่จะใช้แจ้งผล / loginLink

    // เรียก $() โดยส่ง “#auth-gate” แล้วเก็บผลไว้ใน gate
    const gate = $('#auth-gate');
    // เรียก $() โดยส่ง “.gate-card”, gate แล้วเก็บผลไว้ใน card
    const card = $('.gate-card', gate);
    // เรียก element() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน p
    const p = element('p', '', message);
    // เรียก element() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน link
    const link = element('a', 'gate-link', loginLink ? t('login') : t('backToUser'));
    // กำหนดลิงก์ของ link เป็น ค่าที่เลือกตามเงื่อนไข loginLink เป็นจริงหรือมีค่า
    link.href = loginLink ? 'index.html' : 'Social%20Community.html';
    // เรียก setChildren() เพื่อแทนที่เนื้อหาเดิมด้วยรายการใหม่
    setChildren(card, element('span', 'brand-mark', 'UNIGo!'), p, link);
    // ตั้ง gate.hidden เป็น false เพื่อแสดงส่วนนี้
    gate.hidden = false;
    // ตั้ง $('#admin-app').hidden เป็น true เพื่อซ่อนส่วนนี้
    $('#admin-app').hidden = true;
  }
  // แสดงข้อความแจ้งผลหรือข้อผิดพลาด
  function showAlert(message, kind = 'error') {
    // ค่าที่รับมา: message = ข้อความที่จะใช้แจ้งผล / kind

    // เรียก $() โดยส่ง “#global-alert” แล้วเก็บผลไว้ใน alert
    const alert = $('#global-alert');
    // นำค่า message ไปแสดงเป็นข้อความใน alert
    alert.textContent = message;
    // กำหนดคลาสให้ alert เพื่อใช้จัดหน้าตาด้วย CSS
    alert.className = `global-alert alert-${kind}`;
    // ตั้ง alert.hidden เป็น false เพื่อแสดงส่วนนี้
    alert.hidden = false;
    // ยกเลิกงานที่ตั้งเวลาไว้ เพื่อไม่ให้ทำรายการเก่าซ้ำ
    window.clearTimeout(state.alertTimer);
    // เรียก window.setTimeout() โดยส่ง () => { alert.hidden = true; }, kind === 'error' ? 9000 : 4500 แล้วเก็บผลไว้ใน state.alertTimer
    state.alertTimer = window.setTimeout(() => { alert.hidden = true; }, kind === 'error' ? 9000 : 4500);
  }
  // แยกข้อผิดพลาดแล้วแสดงทางแก้ที่เหมาะกับกรณีนั้น
  async function handleError(error, refreshAfterConflict = null) {
    // ค่าที่รับมา: error = ข้อผิดพลาดที่เกิดขึ้น / refreshAfterConflict

    // ถ้า error.status เท่ากับ 401 ให้จบฟังก์ชันตรงนี้
    if (error.status === 401) return;
    // ถ้า error.status เท่ากับ 403 และ error.payload?.errors?.some(item => item.code === 'ADMIN_ACCESS_DENIED') เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (error.status === 403 && error.payload?.errors?.some(item => item.code === 'ADMIN_ACCESS_DENIED')) {
      // เรียก showGate() เพื่อแสดงหน้าสถานะเมื่อยังเข้าใช้งานส่วนแอดมินไม่ได้
      showGate(t('accessDenied'));
      // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
      return;
    }
    // เก็บ ค่าที่เลือกตามเงื่อนไข error.status เป็นจริงหรือมีค่า ไว้ใน status
    const status = error.status ? `HTTP ${error.status} · ` : '';
    // เรียก showAlert() เพื่อแสดงข้อความแจ้งผลหรือข้อผิดพลาด
    showAlert(`${status}${error.message || t('networkError')}`, 'error');
    // ถ้า error.status เท่ากับ 409 ให้ทำคำสั่งในเงื่อนไขนี้
    if (error.status === 409) {
      // เรียก showAlert() เพื่อแสดงข้อความแจ้งผลหรือข้อผิดพลาด
      showAlert(t('statusConflict'), 'error');
      // ถ้า refreshAfterConflict เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (refreshAfterConflict) await refreshAfterConflict().catch(() => {});
    }
  }
  // สร้างข้อความสำหรับกรณีไม่มีรายการ
  function emptyState(title = t('noResults'), hint = t('noResultsHint')) {
    // ค่าที่รับมา: title = ข้อความหัวเรื่อง / hint

    // เรียก element() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน box
    const box = element('div', 'empty-state');
    // เรียก addText() เพื่อเพิ่มองค์ประกอบที่มีข้อความลงในตำแหน่งที่กำหนด
    addText(box, 'strong', '', title);
    // เรียก addText() เพื่อเพิ่มองค์ประกอบที่มีข้อความลงในตำแหน่งที่กำหนด
    addText(box, 'span', '', hint);
    // ส่งค่าใน box กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return box;
  }
  // แสดงสถานะระหว่างรอโหลดข้อมูล
  function loadingState() {
    // เรียก element() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน box
    const box = element('div', 'inline-loading');
    // เพิ่ม icon('refresh') ลงใน box
    box.append(icon('refresh'));
    // เรียก addText() เพื่อเพิ่มองค์ประกอบที่มีข้อความลงในตำแหน่งที่กำหนด
    addText(box, 'span', '', t('loading'));
    // ส่งค่าใน box กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return box;
  }
  // สร้างป้ายสถานะของรายการ
  function statusChip(value, label) {
    // ค่าที่รับมา: value = ค่าที่ต้องการตรวจหรือใช้งาน / label = ข้อความหัวข้อ

    // เรียก String(value || 'unknown').replace(/[^a-z0-9_-]/gi, '').toLowerCase() แล้วเก็บผลไว้ใน safe
    const safe = String(value || 'unknown').replace(/[^a-z0-9_-]/gi, '').toLowerCase();
    // ส่ง เรียก element() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return element('span', `status-chip status-${safe}`, label || t(value) || value || '—');
  }
  // เพิ่มหัวข้อและค่าลงในส่วนรายละเอียด
  function detailItem(parent, label, value) {
    // ค่าที่รับมา: parent = องค์ประกอบแม่ที่รับเนื้อหา / label = ข้อความหัวข้อ / value = ค่าที่ต้องการตรวจหรือใช้งาน

    // เรียก element() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน wrap
    const wrap = element('div', 'detail-item');
    // เรียก addText() เพื่อเพิ่มองค์ประกอบที่มีข้อความลงในตำแหน่งที่กำหนด
    addText(wrap, 'dt', '', label);
    // เรียก addText() เพื่อเพิ่มองค์ประกอบที่มีข้อความลงในตำแหน่งที่กำหนด แล้วเก็บผลไว้ใน dd
    const dd = addText(wrap, 'dd', '', value ?? '—');
    // เพิ่ม wrap ลงใน parent
    parent.append(wrap);
    // ส่งค่าใน dd กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return dd;
  }
  // ตั้งค่าปุ่มโหลดหน้าถัดไปและจำนวนที่แสดง
  function setPagination(target, cursor, onNext, shown = null) {
    // ค่าที่รับมา: target / cursor = จุดเริ่มต้นของรายการหน้าถัดไป / onNext / shown

    // เรียก $() โดยส่ง `#${target}` แล้วเก็บผลไว้ใน box
    const box = $(`#${target}`);
    // ถ้า cursor มีค่าให้แสดง box ถ้าค่าว่างหรือ false ให้ซ่อน
    box.hidden = !cursor;
    // ถ้า cursor เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!cursor) { box.replaceChildren(); return; }
    // เรียก element() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน label
    const label = element('span', '', shown ? `${t('showing')} ${shown}` : '');
    // เรียก element() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน controls
    const controls = element('div', 'pagination-controls');
    // เรียก element() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน next
    const next = element('button', 'button button-outline button-small', t('nextPage'));
    // เปลี่ยนชนิดของ next เป็น “button”
    next.type = 'button';
    // เมื่อกดที่ next ให้ทำคำสั่งในฟังก์ชันด้านใน
    next.addEventListener('click', async () => { next.disabled = true; await onNext(cursor).finally(() => { next.disabled = false; }); });
    // เพิ่ม next ลงใน controls
    controls.append(next);
    // เรียก setChildren() เพื่อแทนที่เนื้อหาเดิมด้วยรายการใหม่
    setChildren(box, label, controls);
  }
  // เปลี่ยนธีมที่ใช้แสดงหน้าเว็บ
  function setTheme(theme) {
    // ค่าที่รับมา: theme

    // เก็บ ค่าที่เลือกตามเงื่อนไข theme เท่ากับ “dark” ไว้ใน state.theme
    state.theme = theme === 'dark' ? 'dark' : 'light';
    // เก็บ ค่า state.theme ไว้ใน document.documentElement.dataset.theme
    document.documentElement.dataset.theme = state.theme;
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try { localStorage.setItem('unigo-admin-theme', state.theme); } catch { /* preference remains for this page only */ }
    // กำหนดคุณสมบัติ “aria-label” ของ $('#theme-toggle') เป็น state.theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'
    $('#theme-toggle').setAttribute('aria-label', state.theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
    // กำหนดคุณสมบัติ “title” ของ $('#theme-toggle') เป็น state.theme === 'dark' ? 'Light mode' : 'Dark mode'
    $('#theme-toggle').setAttribute('title', state.theme === 'dark' ? 'Light mode' : 'Dark mode');
  }
  // เปลี่ยนภาษาที่ใช้แสดงข้อความ
  function setLanguage(language, refresh = true) {
    // ค่าที่รับมา: language / refresh

    // เก็บ ค่าที่เลือกตามเงื่อนไข language เท่ากับ “en” ไว้ใน state.language
    state.language = language === 'en' ? 'en' : 'th';
    // เก็บ ค่า state.language ไว้ใน document.documentElement.lang
    document.documentElement.lang = state.language;
    // ทำคำสั่งด้านในทีละรายการของ $$('[data-i18n]')
    $$('[data-i18n]').forEach(node => { node.textContent = t(node.dataset.i18n); });
    // ทำคำสั่งด้านในทีละรายการของ $$('[data-i18n-placeholder]')
    $$('[data-i18n-placeholder]').forEach(node => { node.placeholder = t(node.dataset.i18nPlaceholder); });
    // ทำคำสั่งด้านในทีละรายการของ $$('[data-language]')
    $$('[data-language]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.language === state.language)));
    // ใส่ state.user?.profile?.displayName ถ้าเป็นค่าว่างหรือ false จึงใช้ state.user?.username ถ้าเป็นค่าว่างหรือ false จึงใช้ “Admin” เป็นข้อความที่แสดงใน $('#admin-name')
    $('#admin-name').textContent = state.user?.profile?.displayName || state.user?.username || 'Admin';
    // ถ้า state.page เป็นจริงหรือมีค่า และ state.user เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (state.page && state.user) navigate(state.page, refresh);
  }

  // เก็บ ออบเจ็กต์ที่รวม dashboard, users, posts, reports, audit ไว้ใน pageTitles
  const pageTitles = { dashboard: 'dashboard', users: 'users', posts: 'posts', reports: 'reports', audit: 'audit' };
  // เปลี่ยนหน้าภายในส่วนแอดมินแล้วโหลดข้อมูลของหน้านั้น
  async function navigate(page, load = true) {
    // ค่าที่รับมา: page = หมายเลขหน้า / load

    // ถ้า pageTitles[page] เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!pageTitles[page]) page = 'dashboard';
    // เก็บค่าจาก page ไว้ใน state.page
    state.page = page;
    // ทำคำสั่งด้านในทีละรายการของ $$('[data-view]')
    $$('[data-view]').forEach(view => { view.hidden = view.dataset.view !== page; });
    // ทำคำสั่งด้านในทีละรายการของ $$('[data-page]')
    $$('[data-page]').forEach(link => {
      // เก็บ link.dataset.page === page ไว้ใน active
      const active = link.dataset.page === page;
      // สลับคลาส “is-active” ของ link เพื่ออัปเดตหน้าตาหรือสถานะ
      link.classList.toggle('is-active', active);
      // ถ้า active เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (active) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current');
    });
    // ใส่ เรียก t() เพื่อเลือกข้อความตามภาษาที่ใช้อยู่ เป็นข้อความที่แสดงใน $('#crumb-current')
    $('#crumb-current').textContent = t(pageTitles[page]);
    // ถ้า load เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (load) {
      // ถ้า page เท่ากับ “dashboard” ให้ทำคำสั่งในเงื่อนไขนี้
      if (page === 'dashboard') await loadDashboard();
      // ถ้า page เท่ากับ “users” ให้ทำคำสั่งในเงื่อนไขนี้
      if (page === 'users') await loadUsers(false);
      // ถ้า page เท่ากับ “posts” และ state.pendingPostId เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (page === 'posts' && state.pendingPostId) {
        // เก็บ ค่า state.pendingPostId ไว้ใน id
        const id = state.pendingPostId; state.pendingPostId = null; await loadPost(id);
      } else if (page === 'posts' && state.selectedPost) await loadPost(state.selectedPost.id);
      // ถ้า page เท่ากับ “reports” ให้ทำคำสั่งในเงื่อนไขนี้
      if (page === 'reports') await loadReports(false);
      // ถ้า page เท่ากับ “audit” ให้ทำคำสั่งในเงื่อนไขนี้
      if (page === 'audit') await loadAudit(false);
    }
    // เรียก closeMobileNav() เพื่อปิดเมนูสำหรับหน้าจอมือถือ
    closeMobileNav();
  }
  // เปลี่ยนเส้นทางตามหน้าที่เลือก
  function go(page) { window.location.hash = page; }

  // โหลดตัวเลขสรุปสำหรับหน้าแอดมิน
  async function loadDashboard() {
    // แทนเนื้อหาเดิมของ $('#dashboard-stats') ด้วย ...Array.from({ length: 4 }, () => element('div', 'stat-skeleton'))
    $('#dashboard-stats').replaceChildren(...Array.from({ length: 4 }, () => element('div', 'stat-skeleton')));
    // แทนเนื้อหาเดิมของ $('#dashboard-reports') ด้วย loadingState()
    $('#dashboard-reports').replaceChildren(loadingState());
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
      // รอรอชุดงานใน Promise ให้ทำงานครบก่อนทำต่อ แล้วเก็บผลไว้ใน [summary, queue]
      const [summary, queue] = await Promise.all([
        api('/admin/dashboard/summary'),
        api('/admin/reports', { query: { status: 'pending', limit: 4 } }),
      ]);
      // เก็บ ค่า summary.data ไว้ใน d
      const d = summary.data;
      // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน cards
      const cards = [
        { key: 'activeUsers', label: state.language === 'th' ? 'สมาชิกที่ใช้งาน' : 'Active members', sub: state.language === 'th' ? 'บัญชีที่ยังเปิดใช้งาน' : 'Accounts currently active', tone: 'blue', icon: 'users', page: 'users' },
        { key: 'visiblePosts', label: state.language === 'th' ? 'โพสต์ที่แสดง' : 'Visible posts', sub: state.language === 'th' ? 'โพสต์สาธารณะที่พร้อมใช้งาน' : 'Public posts available', tone: 'yellow', icon: 'posts', page: 'posts' },
        { key: 'pendingReports', label: state.language === 'th' ? 'รายงานที่รอตรวจ' : 'Pending reports', sub: state.language === 'th' ? 'รายการในคิวตรวจสอบ' : 'Items in the review queue', tone: 'orange', icon: 'reports', page: 'reports' },
        { key: 'publicPortfolios', label: state.language === 'th' ? 'พอร์ตสาธารณะ' : 'Public portfolios', sub: state.language === 'th' ? 'พอร์ตที่เผยแพร่และเจ้าของ active' : 'Published portfolios by active users', tone: 'lilac', icon: 'portfolio', href: 'Portfolio.html' },
      ];
      // แปลงแต่ละรายการใน cards แล้วรวมเป็นรายการใหม่ แล้วเก็บไว้ใน nodes
      const nodes = cards.map(item => {
        // เรียก element() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน card
        const card = element(item.href ? 'a' : 'a', `stat-card stat-${item.tone}`);
        // กำหนดลิงก์ของ card เป็น ค่า item.href ถ้าเป็นค่าว่างหรือ false จึงใช้ ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...}
        card.href = item.href || `#${item.page}`;
        // เรียก element() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน top
        const top = element('span', 'stat-top');
        // เพิ่ม element('span', 'stat-label', item.label) ลงใน top
        top.append(element('span', 'stat-label', item.label));
        // เรียก element() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน badge
        const badge = element('span', 'stat-icon'); badge.append(icon(item.icon)); top.append(badge);
        // เรียก element() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน value
        const value = element('strong', 'stat-value', Number(d[item.key] ?? 0).toLocaleString(state.language === 'th' ? 'th-TH' : 'en-US'));
        // เรียก element() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน bottom
        const bottom = element('span', 'stat-foot', item.sub); bottom.append(element('span', 'stat-arrow', '↗'));
        // เพิ่ม top, value, bottom ลงใน card
        card.append(top, value, bottom);
        // ส่งค่าใน card กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return card;
      });
      // แทนเนื้อหาเดิมของ $('#dashboard-stats') ด้วย ...nodes
      $('#dashboard-stats').replaceChildren(...nodes);
      // เรียก renderCompactReports() เพื่อแสดงรายการรายงานแบบย่อในหน้าสรุป
      renderCompactReports(queue.data.reports || []);
      // ใส่ เรียก String() โดยส่ง d.pendingReports || 0 เป็นข้อความที่แสดงใน $('#pending-pill')
      $('#pending-pill').textContent = String(d.pendingReports || 0);
      // ถ้า d.pendingReports มีค่าให้แสดง $('#pending-pill') ถ้าค่าว่างหรือ false ให้ซ่อน
      $('#pending-pill').hidden = !d.pendingReports;
      // ใส่ ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...} เป็นข้อความที่แสดงใน $('#dashboard-updated')
      $('#dashboard-updated').textContent = `${t('dashboardRefresh')} ${dateText(d.generatedAt)}`;
    } catch (error) { $('#dashboard-stats').replaceChildren(emptyState(t('networkError'), error.message)); $('#dashboard-reports').replaceChildren(emptyState()); await handleError(error); }
  }
  // แสดงรายการรายงานแบบย่อในหน้าสรุป
  function renderCompactReports(reports) {
    // ค่าที่รับมา: reports

    // ถ้า reports.length เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!reports.length) { $('#dashboard-reports').replaceChildren(emptyState(t('noResults'), t('noResultsHint'))); return; }
    // แปลงแต่ละรายการใน reports แล้วรวมเป็นรายการใหม่ แล้วเก็บไว้ใน nodes
    const nodes = reports.map(report => {
      // เรียก element() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน row
      const row = element('a', 'compact-report'); row.href = '#reports';
      // เรียก element() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน main
      const main = element('span', 'compact-report-main');
      // เรียก addText() เพื่อเพิ่มองค์ประกอบที่มีข้อความลงในตำแหน่งที่กำหนด
      addText(main, 'strong', '', `${report.reason || t('reports')} · #${report.id}`);
      // เรียก addText() เพื่อเพิ่มองค์ประกอบที่มีข้อความลงในตำแหน่งที่กำหนด
      addText(main, 'small', '', `${t('reportedPost')} #${report.postId} · ${dateText(report.createdAt)}`);
      // เพิ่ม main, statusChip(report.status, t(report.status)) ลงใน row
      row.append(main, statusChip(report.status, t(report.status)));
      // เมื่อกดที่ row ให้ทำคำสั่งในฟังก์ชันด้านใน
      row.addEventListener('click', () => { state.selectedReportId = report.id; });
      // ส่งค่าใน row กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return row;
    });
    // แทนเนื้อหาเดิมของ $('#dashboard-reports') ด้วย ...nodes
    $('#dashboard-reports').replaceChildren(...nodes);
  }

  // รวมเงื่อนไขค้นหาผู้ใช้และจุดเริ่มรายการถัดไป
  function userQuery(cursor) {
    // ค่าที่รับมา: cursor = จุดเริ่มต้นของรายการหน้าถัดไป

    // เก็บ ออบเจ็กต์ที่รวม limit, cursor ไว้ใน params
    const params = { limit: 20, cursor };
    // ตัดช่องว่างหน้าและหลังข้อความใน $('#users-query').value แล้วเก็บไว้ใน query
    const query = $('#users-query').value.trim();
    // เก็บ ค่าที่กรอกจาก $('#users-status') ไว้ใน status
    const status = $('#users-status').value;
    // ถ้า query เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (query) params.query = query;
    // ถ้า status เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (status) params.status = status;
    // ส่งค่าใน params กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return params;
  }
  // โหลดผู้ใช้ตามตัวกรองที่เลือก
  async function loadUsers(append, cursor) {
    // ค่าที่รับมา: append / cursor = จุดเริ่มต้นของรายการหน้าถัดไป

    // เรียก $() โดยส่ง “#users-list” แล้วเก็บผลไว้ใน list
    const list = $('#users-list');
    // ถ้า append เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!append) { state.users = []; state.usersCursor = null; list.replaceChildren(loadingState()); }
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
      // รอเรียก api() เพื่อส่งคำขอไปยัง API และอ่านผลตอบกลับ แล้วเก็บผลไว้ใน response
      const response = await api('/admin/users', { query: userQuery(cursor) });
      // เก็บ ค่า response.data.users ถ้าเป็นค่าว่างหรือ false จึงใช้ รายการว่างสำหรับเก็บข้อมูล ไว้ใน rows
      const rows = response.data.users || [];
      // เก็บ ค่าที่เลือกตามเงื่อนไข append เป็นจริงหรือมีค่า ไว้ใน state.users
      state.users = append ? [...state.users, ...rows] : rows;
      // เก็บ ค่า response.data.nextCursor ไว้ใน state.usersCursor
      state.usersCursor = response.data.nextCursor;
      // เรียก renderUsers() เพื่อแสดงตารางผู้ใช้จากข้อมูลที่โหลดมา
      renderUsers();
      // เรียก setPagination() เพื่อตั้งค่าปุ่มโหลดหน้าถัดไปและจำนวนที่แสดง
      setPagination('users-pagination', state.usersCursor, c => loadUsers(true, c), state.users.length);
      // ถ้า append เป็นค่าว่างหรือ false และ state.selectedUserId เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (!append && state.selectedUserId) await loadUserDetail(state.selectedUserId);
    } catch (error) { if (!append) list.replaceChildren(emptyState(t('networkError'), error.message)); await handleError(error, () => loadUsers(false)); }
  }
  // แสดงตารางผู้ใช้จากข้อมูลที่โหลดมา
  function renderUsers() {
    // เรียก $() โดยส่ง “#users-list” แล้วเก็บผลไว้ใน list
    const list = $('#users-list');
    // ใส่ ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...} เป็นข้อความที่แสดงใน $('#users-count')
    $('#users-count').textContent = `· ${state.users.length}`;
    // ถ้า state.users.length เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!state.users.length) { list.replaceChildren(emptyState()); return; }
    // แปลงแต่ละรายการใน state.users แล้วรวมเป็นรายการใหม่ แล้วเก็บไว้ใน rows
    const rows = state.users.map(user => {
      // เรียก element() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน row
      const row = element('button', `record-row${user.id === state.selectedUserId ? ' is-selected' : ''}`);
      // เปลี่ยนชนิดของ row เป็น “button”
      row.type = 'button';
      // เพิ่ม element('span', 'record-avatar', initials(user.displayName || user.username)) ลงใน row
      row.append(element('span', 'record-avatar', initials(user.displayName || user.username)));
      // เรียก element() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน main
      const main = element('span', 'record-main');
      // เรียก addText() เพื่อเพิ่มองค์ประกอบที่มีข้อความลงในตำแหน่งที่กำหนด
      addText(main, 'strong', '', user.displayName || user.username);
      // เรียก addText() เพื่อเพิ่มองค์ประกอบที่มีข้อความลงในตำแหน่งที่กำหนด
      addText(main, 'small', '', `@${user.username} · ${t('userId')} ${user.id}`);
      // เพิ่ม main ลงใน row
      row.append(main);
      // เรียก element() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน trailing
      const trailing = element('span', 'record-trailing');
      // เพิ่ม statusChip(user.isActive ? 'active' : 'inactive', t(user.isActive ? 'active' : 'inactive')) ลงใน trailing
      trailing.append(statusChip(user.isActive ? 'active' : 'inactive', t(user.isActive ? 'active' : 'inactive')));
      // เรียก addText() เพื่อเพิ่มองค์ประกอบที่มีข้อความลงในตำแหน่งที่กำหนด
      addText(trailing, 'small', 'role-label', user.role);
      // เพิ่ม trailing ลงใน row
      row.append(trailing);
      // เมื่อกดที่ row ให้ทำคำสั่งในฟังก์ชันด้านใน
      row.addEventListener('click', () => { state.selectedUserId = user.id; renderUsers(); loadUserDetail(user.id); });
      // ส่งค่าใน row กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return row;
    });
    // แทนเนื้อหาเดิมของ list ด้วย ...rows
    list.replaceChildren(...rows);
  }
  // โหลดรายละเอียดของผู้ใช้ที่เลือก
  async function loadUserDetail(id) {
    // ค่าที่รับมา: id = รหัสรายการ

    // เรียก $() โดยส่ง “#user-detail” แล้วเก็บผลไว้ใน panel
    const panel = $('#user-detail'); panel.replaceChildren(loadingState());
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
      // รอเรียก api() เพื่อส่งคำขอไปยัง API และอ่านผลตอบกลับ แล้วเก็บผลไว้ใน response
      const response = await api(`/admin/users/${encodeURIComponent(id)}`);
      // เก็บ ค่า response.data.user ไว้ใน user
      const user = response.data.user;
      // เรียก element() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน wrap
      const wrap = element('div', 'detail-panel-inner');
      // เรียก element() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน heading
      const heading = element('header', 'detail-heading');
      // เรียก element() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน title
      const title = element('div');
      // เรียก addText() เพื่อเพิ่มองค์ประกอบที่มีข้อความลงในตำแหน่งที่กำหนด
      addText(title, 'p', 'eyebrow', t('account'));
      // เรียก addText() เพื่อเพิ่มองค์ประกอบที่มีข้อความลงในตำแหน่งที่กำหนด
      addText(title, 'h2', '', user.displayName || user.username);
      // เรียก addText() เพื่อเพิ่มองค์ประกอบที่มีข้อความลงในตำแหน่งที่กำหนด
      addText(title, 'small', '', `@${user.username}`);
      // เพิ่ม title, statusChip(user.isActive ? 'active' : 'inactive', t(user.isActive ? 'active' : 'inactive')) ลงใน heading
      heading.append(title, statusChip(user.isActive ? 'active' : 'inactive', t(user.isActive ? 'active' : 'inactive')));
      // เรียก element() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน grid
      const grid = element('dl', 'detail-grid');
      // เรียก detailItem() เพื่อเพิ่มหัวข้อและค่าลงในส่วนรายละเอียด
      detailItem(grid, t('userId'), user.id); detailItem(grid, t('username'), `@${user.username}`);
      // เรียก detailItem() เพื่อเพิ่มหัวข้อและค่าลงในส่วนรายละเอียด
      detailItem(grid, t('displayName'), user.displayName || '—'); detailItem(grid, t('role'), user.role);
      // เรียก detailItem() เพื่อเพิ่มหัวข้อและค่าลงในส่วนรายละเอียด
      detailItem(grid, t('accountStatus'), t(user.isActive ? 'active' : 'inactive')); detailItem(grid, t('createdAt'), dateText(user.createdAt));
      // เรียก element() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน actions
      const actions = element('div', 'detail-actions');
      // ถ้า user.role เท่ากับ “user” และ user.isActive เป็นจริงหรือมีค่า และ user.id ไม่เท่ากับ state.user.id ให้ทำคำสั่งในเงื่อนไขนี้
      if (user.role === 'user' && user.isActive && user.id !== state.user.id) actions.append(actionButton('deactivate', 'button button-danger-outline button-small', t('deactivate'), () => openUserAction(user, false)));
      // ถ้า user.role เท่ากับ “user” และ user.isActive เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
      if (user.role === 'user' && !user.isActive) actions.append(actionButton('reactivate', 'button button-primary button-small', t('reactivate'), () => openUserAction(user, true)));
      // ถ้า user.role ไม่เท่ากับ “user” ให้ทำคำสั่งในเงื่อนไขนี้
      if (user.role !== 'user') actions.append(element('p', 'detail-note', t('accessDenied')));
      // ถ้า user.id เท่ากับ state.user.id ให้ทำคำสั่งในเงื่อนไขนี้
      if (user.id === state.user.id) actions.append(element('p', 'detail-note', t('accessDenied')));
      // เพิ่ม heading, grid, actions ลงใน wrap
      wrap.append(heading, grid, actions);
      // กำหนดคลาสให้ panel เพื่อใช้จัดหน้าตาด้วย CSS
      panel.className = 'surface-panel detail-panel'; panel.replaceChildren(wrap);
    } catch (error) { panel.replaceChildren(emptyState(t('networkError'), error.message)); await handleError(error); }
  }
  // สร้างปุ่มพร้อมผูกการทำงานเมื่อกด
  function actionButton(key, cls, label, fn) { const b = element('button', cls, label); b.type = 'button'; b.dataset.action = key; b.addEventListener('click', fn); return b; }

  // โหลดโพสต์ที่เลือกเพื่อตรวจสอบ
  async function loadPost(id) {
    // ค่าที่รับมา: id = รหัสรายการ

    // ถ้า getId(String(id)) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!getId(String(id))) { showAlert(t('invalidId')); return; }
    // เรียก $() โดยส่ง “#post-detail” แล้วเก็บผลไว้ใน panel
    const panel = $('#post-detail'); panel.className = 'surface-panel post-detail-wrap'; panel.replaceChildren(loadingState());
    // เติมค่าของช่อง $('#post-id-input') ด้วย เรียก String() โดยส่ง id
    $('#post-id-input').value = String(id);
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
      // รอเรียก api() เพื่อส่งคำขอไปยัง API และอ่านผลตอบกลับ แล้วเก็บผลไว้ใน response
      const response = await api(`/admin/posts/${encodeURIComponent(String(id))}`);
      // เก็บ ค่า response.data.post ไว้ใน post
      const post = response.data.post; state.selectedPost = post;
      // เรียก renderPost() เพื่อแสดงโพสต์และสถานะที่เกี่ยวข้อง
      renderPost(post);
    } catch (error) { panel.replaceChildren(emptyState(t('noResults'), error.message)); await handleError(error, () => loadPost(id)); }
  }
  // แสดงโพสต์และสถานะที่เกี่ยวข้อง
  function renderPost(post) {
    // ค่าที่รับมา: post = ข้อมูลโพสต์

    // เรียก $() โดยส่ง “#post-detail” แล้วเก็บผลไว้ใน panel
    const panel = $('#post-detail'); panel.className = 'surface-panel post-detail-wrap';
    // เรียก element() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน header
    const header = element('header', 'post-detail-header');
    // เรียก element() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน heading
    const heading = element('div', 'detail-heading');
    // เรียก element() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน title
    const title = element('div');
    // เรียก addText() เพื่อเพิ่มองค์ประกอบที่มีข้อความลงในตำแหน่งที่กำหนด
    addText(title, 'p', 'eyebrow', `${t('postId')} ${post.id}`);
    // เรียก addText() เพื่อเพิ่มองค์ประกอบที่มีข้อความลงในตำแหน่งที่กำหนด
    addText(title, 'h2', '', t('postContent'));
    // เพิ่ม title, statusChip(post.deletedAt ? 'inactive' : post.moderationStatus, post.deletedAt ? t('ownerDelete ลงใน heading
    heading.append(title, statusChip(post.deletedAt ? 'inactive' : post.moderationStatus, post.deletedAt ? t('ownerDeleted') : t(post.moderationStatus)));
    // เรียก element() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน meta
    const meta = element('div', 'post-meta');
    // เพิ่ม statusChip(post.moderationStatus, `${t('moderationStatus')}: ${t(post.moderationStatus)}`) ลงใน meta
    meta.append(statusChip(post.moderationStatus, `${t('moderationStatus')}: ${t(post.moderationStatus)}`));
    // ถ้า post.deletedAt เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (post.deletedAt) meta.append(statusChip('inactive', t('ownerDeleted')));
    // เรียก element() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน owner
    const owner = element('div', 'detail-grid'); detailItem(owner, t('postOwner'), post.userId); detailItem(owner, t('createdAt'), dateText(post.createdAt));
    // เรียก element() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน content
    const content = element('div', 'post-detail-content', post.content || '—');
    // เรียก element() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน actions
    const actions = element('div', 'detail-actions');
    // ถ้า post.deletedAt เป็นค่าว่างหรือ false และ post.moderationStatus เท่ากับ “visible” ให้ทำคำสั่งในเงื่อนไขนี้
    if (!post.deletedAt && post.moderationStatus === 'visible') actions.append(actionButton('hide-post', 'button button-danger button-small', t('hideTitle'), () => openPostAction(post, 'hide')));
    // ถ้า post.deletedAt เป็นค่าว่างหรือ false และ post.moderationStatus เท่ากับ “hidden” ให้ทำคำสั่งในเงื่อนไขนี้
    if (!post.deletedAt && post.moderationStatus === 'hidden') actions.append(actionButton('restore-post', 'button button-primary button-small', t('restoreTitle'), () => openPostAction(post, 'restore')));
    // ถ้า post.deletedAt เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (post.deletedAt) actions.append(element('p', 'post-warning', t('ownerDeletedHint')));
    // เรียก addText() เพื่อเพิ่มองค์ประกอบที่มีข้อความลงในตำแหน่งที่กำหนด
    addText(panel, 'p', 'eyebrow', `${t('postId')} ${post.id}`);
    // เพิ่ม heading, meta, owner, content ลงใน panel
    panel.append(heading, meta, owner, content, actions);
  }

  // โหลดรายงานตามตัวกรองและหน้าที่เลือก
  async function loadReports(append, cursor) {
    // ค่าที่รับมา: append / cursor = จุดเริ่มต้นของรายการหน้าถัดไป

    // เรียก $() โดยส่ง “#reports-list” แล้วเก็บผลไว้ใน list
    const list = $('#reports-list');
    // ถ้า append เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!append) { state.reports = []; state.reportsCursor = null; list.replaceChildren(loadingState()); }
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
      // เก็บ ออบเจ็กต์ที่รวม limit, cursor ไว้ใน query
      const query = { limit: 20, cursor };
      // ถ้า $('#reports-status').value เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if ($('#reports-status').value) query.status = $('#reports-status').value;
      // รอเรียก api() เพื่อส่งคำขอไปยัง API และอ่านผลตอบกลับ แล้วเก็บผลไว้ใน response
      const response = await api('/admin/reports', { query });
      // เก็บ ค่า response.data.reports ถ้าเป็นค่าว่างหรือ false จึงใช้ รายการว่างสำหรับเก็บข้อมูล ไว้ใน rows
      const rows = response.data.reports || [];
      // เก็บ ค่าที่เลือกตามเงื่อนไข append เป็นจริงหรือมีค่า ไว้ใน state.reports
      state.reports = append ? [...state.reports, ...rows] : rows;
      // เก็บ ค่า response.data.nextCursor ไว้ใน state.reportsCursor
      state.reportsCursor = response.data.nextCursor;
      // เรียก renderReports() เพื่อแสดงรายการรายงานที่โหลดมา
      renderReports();
      // เรียก setPagination() เพื่อตั้งค่าปุ่มโหลดหน้าถัดไปและจำนวนที่แสดง
      setPagination('reports-pagination', state.reportsCursor, c => loadReports(true, c), state.reports.length);
      // ถ้า state.selectedReportId เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (state.selectedReportId) await loadReportDetail(state.selectedReportId);
      else if (!append && state.reports.length) { state.selectedReportId = state.reports[0].id; renderReports(); await loadReportDetail(state.selectedReportId); }
    } catch (error) { if (!append) list.replaceChildren(emptyState(t('networkError'), error.message)); await handleError(error, () => loadReports(false)); }
  }
  // แสดงรายการรายงานที่โหลดมา
  function renderReports() {
    // เรียก $() โดยส่ง “#reports-list” แล้วเก็บผลไว้ใน list
    const list = $('#reports-list');
    // ถ้า state.reports.length เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!state.reports.length) { list.replaceChildren(emptyState()); return; }
    // แปลงแต่ละรายการใน state.reports แล้วรวมเป็นรายการใหม่ แล้วเก็บไว้ใน rows
    const rows = state.reports.map(report => {
      // เรียก element() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน row
      const row = element('button', `record-row${report.id === state.selectedReportId ? ' is-selected' : ''}`);
      // เปลี่ยนชนิดของ row เป็น “button”
      row.type = 'button'; row.append(element('span', 'record-avatar', initials(report.reason)));
      // เรียก element() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน main
      const main = element('span', 'record-main');
      // เรียก addText() เพื่อเพิ่มองค์ประกอบที่มีข้อความลงในตำแหน่งที่กำหนด
      addText(main, 'strong', '', `${report.reason || t('reports')} · #${report.id}`);
      // เรียก addText() เพื่อเพิ่มองค์ประกอบที่มีข้อความลงในตำแหน่งที่กำหนด
      addText(main, 'small', '', `${t('reportedPost')} #${report.postId}`);
      // เพิ่ม main ลงใน row
      row.append(main);
      // เรียก element() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน trailing
      const trailing = element('span', 'record-trailing');
      // เพิ่ม statusChip(report.status, t(report.status)) ลงใน trailing
      trailing.append(statusChip(report.status, t(report.status)));
      // เรียก addText() เพื่อเพิ่มองค์ประกอบที่มีข้อความลงในตำแหน่งที่กำหนด
      addText(trailing, 'small', 'record-date', dateText(report.createdAt)); row.append(trailing);
      // เมื่อกดที่ row ให้ทำคำสั่งในฟังก์ชันด้านใน
      row.addEventListener('click', () => { state.selectedReportId = report.id; renderReports(); loadReportDetail(report.id); });
      // ส่งค่าใน row กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return row;
    });
    // แทนเนื้อหาเดิมของ list ด้วย ...rows
    list.replaceChildren(...rows);
  }
  // โหลดรายงานพร้อมเนื้อหาที่ถูกรายงาน
  async function loadReportDetail(id) {
    // ค่าที่รับมา: id = รหัสรายการ

    // เรียก $() โดยส่ง “#report-detail” แล้วเก็บผลไว้ใน panel
    const panel = $('#report-detail'); panel.className = 'surface-panel report-detail-panel'; panel.replaceChildren(loadingState());
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
      // รอเรียก api() เพื่อส่งคำขอไปยัง API และอ่านผลตอบกลับ แล้วเก็บผลไว้ใน response
      const response = await api(`/admin/reports/${encodeURIComponent(id)}`);
      // เก็บ ค่า response.data.report ไว้ใน report
      const report = response.data.report; state.selectedReport = report;
      // เก็บ null ไว้ใน state.selectedReportPost
      state.selectedReportPost = null;
      // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
      try { const postResponse = await api(`/admin/posts/${encodeURIComponent(report.postId)}`); state.selectedReportPost = postResponse.data.post; } catch (error) { if (error.status === 401) throw error; }
      // เรียก renderReportDetail() เพื่อแสดงรายละเอียดรายงานและปุ่มจัดการ
      renderReportDetail(report, state.selectedReportPost);
    } catch (error) { panel.replaceChildren(emptyState(t('noResults'), error.message)); await handleError(error); }
  }
  // แสดงรายละเอียดรายงานและปุ่มจัดการ
  function renderReportDetail(report, post) {
    // ค่าที่รับมา: report / post = ข้อมูลโพสต์

    // เรียก $() โดยส่ง “#report-detail” แล้วเก็บผลไว้ใน panel
    const panel = $('#report-detail'); panel.className = 'surface-panel report-detail-panel';
    // เรียก element() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน head
    const head = element('header', 'detail-heading');
    // เรียก element() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน title
    const title = element('div'); addText(title, 'p', 'eyebrow', `${t('reports')} · #${report.id}`); addText(title, 'h2', '', report.reason || '—');
    // เพิ่ม title, statusChip(report.status, t(report.status)) ลงใน head
    head.append(title, statusChip(report.status, t(report.status)));
    // เรียก element() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน reporter
    const reporter = element('div', 'reporter-card'); reporter.append(element('span', 'record-avatar', initials(report.reporter?.username)));
    // เรียก element() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน reporterCopy
    const reporterCopy = element('span'); addText(reporterCopy, 'strong', '', report.reporter?.username || '—'); addText(reporterCopy, 'small', '', `${t('reporter')} ID ${report.reporter?.id || '—'}`); reporter.append(reporterCopy);
    // เรียก element() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน postBox
    const postBox = element('div', 'post-reference');
    // เรียก element() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน postCopy
    const postCopy = element('span'); addText(postCopy, 'strong', '', `${t('reportedPost')} · #${report.postId}`); addText(postCopy, 'small', '', post ? `${t(post.deletedAt ? 'ownerDeleted' : post.moderationStatus)} · ${post.userId}` : t('noResultsHint'));
    // เรียก actionButton() เพื่อสร้างปุ่มพร้อมผูกการทำงานเมื่อกด แล้วเก็บผลไว้ใน open
    const open = actionButton('open-post', 'button button-outline button-small', t('openPost'), () => {
      // เก็บ null ไว้ใน state.selectedPost
      state.selectedPost = null; state.pendingPostId = report.postId;
      // ถ้า state.page เท่ากับ “posts” ให้ทำคำสั่งในเงื่อนไขนี้
      if (state.page === 'posts') { const id = state.pendingPostId; state.pendingPostId = null; loadPost(id); }
      else go('posts');
    });
    // เพิ่ม postCopy, open ลงใน postBox
    postBox.append(postCopy, open);
    // เรียก element() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน grid
    const grid = element('dl', 'detail-grid'); detailItem(grid, t('reportStatus'), t(report.status)); detailItem(grid, t('createdAt'), dateText(report.createdAt));
    // เรียก detailItem() เพื่อเพิ่มหัวข้อและค่าลงในส่วนรายละเอียด
    detailItem(grid, t('reviewedBy'), report.reviewedBy || '—'); detailItem(grid, t('reviewedAt'), dateText(report.reviewedAt));
    // เรียก element() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน actions
    const actions = element('div', 'detail-actions');
    // ถ้า report.status เท่ากับ “pending” ให้ทำคำสั่งในเงื่อนไขนี้
    if (report.status === 'pending') {
      // เพิ่ม actionButton('dismiss-report', 'button button-quiet button-small', t('dismissed'), () => openRe ลงใน actions
      actions.append(actionButton('dismiss-report', 'button button-quiet button-small', t('dismissed'), () => openReportAction(report, 'dismiss')));
      // ถ้า post?.moderationStatus เท่ากับ “hidden” ให้ทำคำสั่งในเงื่อนไขนี้
      if (post?.moderationStatus === 'hidden') actions.append(actionButton('action-taken', 'button button-primary button-small', t('markActionTaken'), () => openReportAction(report, 'action-taken')));
      else if (post && !post.deletedAt && post.moderationStatus === 'visible') actions.append(actionButton('hide-with-report', 'button button-danger button-small', t('openPostAndHide'), () => openPostAction(post, 'hide', report.id)));
      else actions.append(element('span', 'detail-note', t('ownerDeletedHint')));
    }
    // เพิ่ม head, reporter, postBox, grid ลงใน panel
    panel.append(head, reporter, postBox, grid);
    // ถ้า report.description เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (report.description) { const desc = element('div', 'detail-note'); addText(desc, 'strong', '', `${t('reportDescription')}: `); desc.append(document.createTextNode(report.description)); panel.append(desc); }
    // ถ้า report.adminNote เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (report.adminNote) { const note = element('div', 'detail-note'); addText(note, 'strong', '', `${t('adminOnlyNote')}: `); note.append(document.createTextNode(report.adminNote)); panel.append(note); }
    // ถ้า report.status เท่ากับ “pending” และ post?.moderationStatus เท่ากับ “hidden” ให้ทำคำสั่งในเงื่อนไขนี้
    if (report.status === 'pending' && post?.moderationStatus === 'hidden') panel.append(element('p', 'detail-note', t('hiddenActionHint')));
    // ถ้า report.status เท่ากับ “pending” และ post?.moderationStatus เท่ากับ “visible” ให้ทำคำสั่งในเงื่อนไขนี้
    if (report.status === 'pending' && post?.moderationStatus === 'visible') panel.append(element('p', 'detail-note', t('reportPendingAction')));
    // เพิ่ม actions ลงใน panel
    panel.append(actions);
  }

  // จัดเงื่อนไขค้นหาประวัติการทำงานของแอดมิน
  function auditQuery(cursor) {
    // ค่าที่รับมา: cursor = จุดเริ่มต้นของรายการหน้าถัดไป

    // เรียก $() โดยส่ง “#audit-filter” แล้วเก็บผลไว้ใน form
    const form = $('#audit-filter'); const data = new FormData(form); const query = { limit: 20, cursor };
    // อ่าน ['actorUserId', 'action', 'targetType', 'result'] ทีละรายการแล้วทำคำสั่งในลูป
    for (const key of ['actorUserId', 'action', 'targetType', 'result']) { const value = String(data.get(key) || '').trim(); if (value) query[key] = value; }
    // เรียก String() โดยส่ง data.get('startDate') || '' แล้วเก็บผลไว้ใน from
    const from = String(data.get('startDate') || ''); const to = String(data.get('endDate') || '');
    // ถ้า from เป็นจริงหรือมีค่า หรือ to เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (from || to) {
      // ถ้า from เป็นค่าว่างหรือ false หรือ to เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
      if (!from || !to) throw new Error(t('fromDateRequired'));
      // สร้างค่าวันเวลาจากข้อมูลที่รับมา แล้วเก็บไว้ใน fromDate
      const fromDate = new Date(`${from}T00:00:00.000Z`); const toDate = new Date(`${to}T23:59:59.000Z`);
      // ถ้า fromDate มากกว่า toDate ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
      if (fromDate > toDate) throw new Error(t('dateOrder'));
      // เก็บ new Date(`${to}T00:00:00.000Z`).getTime() + 86400000 ไว้ใน endExclusive
      const endExclusive = new Date(`${to}T00:00:00.000Z`).getTime() + 86400000;
      // ถ้า endExclusive - fromDate.getTime() มากกว่า 90 * 86400000 ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
      if (endExclusive - fromDate.getTime() > 90 * 86400000) throw new Error(t('dateRange'));
      // เรียก fromDate.toISOString() แล้วเก็บผลไว้ใน query.startDate
      query.startDate = fromDate.toISOString(); query.endDate = toDate.toISOString();
    }
    // ถ้า query.actorUserId เป็นจริงหรือมีค่า และ getId(query.actorUserId) เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (query.actorUserId && !getId(query.actorUserId)) throw new Error(t('invalidId'));
    // ส่งค่าใน query กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return query;
  }
  // โหลดประวัติการทำงานตามตัวกรอง
  async function loadAudit(append, cursor) {
    // ค่าที่รับมา: append / cursor = จุดเริ่มต้นของรายการหน้าถัดไป

    // เรียก $() โดยส่ง “#audit-list” แล้วเก็บผลไว้ใน list
    const list = $('#audit-list');
    // เตรียมตัวแปร query ไว้รับค่าภายหลัง
    let query;
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try { query = auditQuery(cursor); } catch (error) { showAlert(error.message, 'error'); return; }
    // ถ้า append เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!append) { state.auditLogs = []; state.auditCursor = null; list.replaceChildren(loadingState()); }
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
      // รอเรียก api() เพื่อส่งคำขอไปยัง API และอ่านผลตอบกลับ แล้วเก็บผลไว้ใน response
      const response = await api('/admin/audit-logs', { query });
      // เก็บ ค่า response.data.logs ถ้าเป็นค่าว่างหรือ false จึงใช้ รายการว่างสำหรับเก็บข้อมูล ไว้ใน rows
      const rows = response.data.logs || [];
      // เก็บ ค่าที่เลือกตามเงื่อนไข append เป็นจริงหรือมีค่า ไว้ใน state.auditLogs
      state.auditLogs = append ? [...state.auditLogs, ...rows] : rows;
      // เก็บ ค่า response.data.nextCursor ไว้ใน state.auditCursor
      state.auditCursor = response.data.nextCursor;
      // เรียก renderAudit() เพื่อแสดงตารางประวัติการทำงานของแอดมิน
      renderAudit();
      // เรียก setPagination() เพื่อตั้งค่าปุ่มโหลดหน้าถัดไปและจำนวนที่แสดง
      setPagination('audit-pagination', state.auditCursor, c => loadAudit(true, c), state.auditLogs.length);
    } catch (error) { if (!append) list.replaceChildren(emptyState(t('networkError'), error.message)); await handleError(error, () => loadAudit(false)); }
  }
  // แสดงตารางประวัติการทำงานของแอดมิน
  function renderAudit() {
    // เรียก $() โดยส่ง “#audit-list” แล้วเก็บผลไว้ใน list
    const list = $('#audit-list');
    // ถ้า state.auditLogs.length เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!state.auditLogs.length) { list.replaceChildren(emptyState()); return; }
    // แปลงแต่ละรายการใน state.auditLogs แล้วรวมเป็นรายการใหม่ แล้วเก็บไว้ใน rows
    const rows = state.auditLogs.map(log => {
      // เรียก element() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน row
      const row = element('button', 'record-row audit-record'); row.type = 'button'; row.append(element('span', 'record-avatar', initials(log.actor?.username)));
      // เรียก element() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน main
      const main = element('span', 'record-main'); addText(main, 'strong', '', log.action); addText(main, 'small', '', `${log.actor?.username || '—'} · ${log.targetType || '—'}`);
      // เพิ่ม main ลงใน row
      row.append(main);
      // เรียก element() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน trailing
      const trailing = element('span', 'record-trailing'); trailing.append(statusChip(log.result === 'success' ? 'active' : 'inactive', t(log.result === 'success' ? 'statusSuccess' : 'statusFailed')));
      // เรียก addText() เพื่อเพิ่มองค์ประกอบที่มีข้อความลงในตำแหน่งที่กำหนด
      addText(trailing, 'small', 'record-date', dateText(log.createdAt)); row.append(element('span', 'audit-target', `${log.targetType || '—'} #${log.targetId || '—'}`), trailing);
      // เมื่อกดที่ row ให้ทำคำสั่งในฟังก์ชันด้านใน
      row.addEventListener('click', () => loadAuditDetail(log.id)); return row;
    });
    // แทนเนื้อหาเดิมของ list ด้วย ...rows
    list.replaceChildren(...rows);
  }
  // โหลดรายละเอียดเหตุการณ์ที่เลือก
  async function loadAuditDetail(id) {
    // ค่าที่รับมา: id = รหัสรายการ

    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
      // รอเรียก api() เพื่อส่งคำขอไปยัง API และอ่านผลตอบกลับ แล้วเก็บผลไว้ใน response
      const response = await api(`/admin/audit-logs/${encodeURIComponent(id)}`);
      // เรียก renderAuditDetail() เพื่อแสดงรายละเอียดและข้อมูลประกอบของเหตุการณ์
      renderAuditDetail(response.data.log);
      // เปิด $('#audit-dialog') เป็นหน้าต่างที่อยู่เหนือหน้าปัจจุบัน
      $('#audit-dialog').showModal();
    } catch (error) { await handleError(error); }
  }
  // แสดงรายละเอียดและข้อมูลประกอบของเหตุการณ์
  function renderAuditDetail(log) {
    // ค่าที่รับมา: log

    // เรียก $() โดยส่ง “#audit-detail-content” แล้วเก็บผลไว้ใน body
    const body = $('#audit-detail-content'); body.replaceChildren();
    // เรียก element() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน grid
    const grid = element('div', 'audit-detail-grid');
    // เรียก detailItem() เพื่อเพิ่มหัวข้อและค่าลงในส่วนรายละเอียด
    detailItem(grid, t('auditActor'), `${log.actor?.username || '—'} · ${log.actor?.id || '—'}`);
    // เรียก detailItem() เพื่อเพิ่มหัวข้อและค่าลงในส่วนรายละเอียด
    detailItem(grid, t('action'), log.action); detailItem(grid, t('target'), log.targetType || '—'); detailItem(grid, t('targetId'), log.targetId || '—');
    // เรียก detailItem() เพื่อเพิ่มหัวข้อและค่าลงในส่วนรายละเอียด
    detailItem(grid, t('result'), log.result === 'success' ? t('statusSuccess') : t('statusFailed'));
    // เรียก detailItem() เพื่อเพิ่มหัวข้อและค่าลงในส่วนรายละเอียด
    detailItem(grid, t('createdAt'), dateText(log.createdAt));
    // เรียก detailItem() เพื่อเพิ่มหัวข้อและค่าลงในส่วนรายละเอียด
    detailItem(grid, t('requestId'), log.requestId || '—');
    // เรียก element() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน metaWrap
    const metaWrap = element('div', 'detail-item wide'); addText(metaWrap, 'dt', '', t('metadata'));
    // เก็บ ค่าที่เลือกตามเงื่อนไข log.metadata เป็นจริงหรือมีค่า และ Object.keys(log.metadata).length เป็นจริงหรือมีค่า ไว้ใน meta
    const meta = log.metadata && Object.keys(log.metadata).length ? log.metadata : null;
    // เรียก addText() เพื่อเพิ่มองค์ประกอบที่มีข้อความลงในตำแหน่งที่กำหนด
    addText(metaWrap, 'pre', 'audit-metadata', meta ? JSON.stringify(meta, null, 2) : t('noMetadata'));
    // เพิ่ม metaWrap ลงใน grid
    grid.append(metaWrap); body.append(grid);
  }

  // เตรียมหน้าต่างยืนยันก่อนทำรายการ
  function setDialog({ title, description, action, noteRequired = true, noteMax = 1000, reasonCodes = null, showReportLink = false, reasonLabel = t('reason') }) {
    // ค่าที่รับมา: แยกค่าจากออบเจ็กต์ title, description, action, noteRequired, noteMax, reasonCodes, showReportLink, reasonLabel

    // เก็บค่าจาก action ไว้ใน state.dialogAction
    state.dialogAction = action;
    // นำค่า title ไปแสดงเป็นข้อความใน $('#dialog-title')
    $('#dialog-title').textContent = title;
    // นำค่า description ถ้าเป็นค่าว่างหรือ false จึงใช้ “” ไปแสดงเป็นข้อความใน $('#dialog-description')
    $('#dialog-description').textContent = description || '';
    // ตั้ง $('#dialog-error').hidden เป็น true เพื่อซ่อนส่วนนี้
    $('#dialog-error').hidden = true;
    // ล้างข้อความที่แสดงใน $('#dialog-error')
    $('#dialog-error').textContent = '';
    // ล้างค่าที่กรอกในช่อง $('#admin-note')
    $('#admin-note').value = '';
    // เก็บค่าจาก noteMax ไว้ใน $('#admin-note').maxLength
    $('#admin-note').maxLength = noteMax;
    // ใส่ ค่าที่เลือกตามเงื่อนไข noteRequired เป็นจริงหรือมีค่า เป็นข้อความที่แสดงใน $('#note-label')
    $('#note-label').textContent = noteRequired ? t('noteRequired') : t('optionalNote');
    // ใส่ เรียก t('maxChars').replace() โดยส่ง “{count}”, String(noteMax) เป็นข้อความที่แสดงใน $('#note-help')
    $('#note-help').textContent = t('maxChars').replace('{count}', String(noteMax));
    // ถ้า reasonCodes มีค่าให้แสดง $('#reason-field') ถ้าค่าว่างหรือ false ให้ซ่อน
    $('#reason-field').hidden = !reasonCodes;
    // ถ้า showReportLink มีค่าให้แสดง $('#report-link-field') ถ้าค่าว่างหรือ false ให้ซ่อน
    $('#report-link-field').hidden = !showReportLink;
    // ล้างค่าที่กรอกในช่อง $('#linked-report-id')
    $('#linked-report-id').value = '';
    // ตั้ง $('#note-field').hidden เป็น false เพื่อแสดงส่วนนี้
    $('#note-field').hidden = false;
    // เรียก $() โดยส่ง “#reason-code” แล้วเก็บผลไว้ใน reasonSelect
    const reasonSelect = $('#reason-code');
    // ถ้า reasonCodes เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (reasonCodes) {
      // แปลงแต่ละรายการใน reasonCodes แล้วรวมเป็นรายการใหม่ แล้วเก็บไว้ใน options
      const options = reasonCodes.map(([value, label]) => { const option = element('option', '', label); option.value = value; return option; });
      // แทนเนื้อหาเดิมของ reasonSelect ด้วย ...options
      reasonSelect.replaceChildren(...options);
      // นำค่า reasonLabel ไปแสดงเป็นข้อความใน $('#reason-label')
      $('#reason-label').textContent = reasonLabel;
    } else reasonSelect.replaceChildren();
    // ตั้ง $('#dialog-submit').disabled เป็น false เพื่อให้กลับมาใช้งานได้
    $('#dialog-submit').disabled = false;
    // เปิด $('#action-dialog') เป็นหน้าต่างที่อยู่เหนือหน้าปัจจุบัน
    $('#action-dialog').showModal();
  }
  // เปิดหน้าต่างยืนยันการจัดการบัญชีผู้ใช้
  function openUserAction(user, reactivate) {
    // ค่าที่รับมา: user = ข้อมูลผู้ใช้ / reactivate

    // เก็บ ค่าที่เลือกตามเงื่อนไข reactivate เป็นจริงหรือมีค่า ไว้ใน reasonCodes
    const reasonCodes = reactivate
      ? [['review_cleared', t('reviewCleared')], ['appeal_approved', t('appealApproved')], ['other', t('other')]]
      : [['policy_violation', t('deactivateReasonPolicy')], ['spam_abuse', t('deactivateReasonSpam')], ['security_concern', t('deactivateReasonSecurity')], ['other', t('other')]];
    // เรียก setDialog() เพื่อเตรียมหน้าต่างยืนยันก่อนทำรายการ
    setDialog({ title: `${reactivate ? t('reactivateTitle') : t('deactivateTitle')} · ${user.username}`, description: reactivate ? t('reactivateDescription') : t('deactivateDescription'), reasonCodes, noteRequired: false, noteMax: 500, reasonLabel: reactivate ? t('reactivateReason') : t('deactivateReason'), action: async body => {
      // ค่าที่รับมา: body = ข้อมูลคำขอที่จะบันทึก

      // เรียก api() เพื่อส่งคำขอไปยัง API และอ่านผลตอบกลับ ก่อนทำคำสั่งถัดไป
      await api(`/admin/users/${encodeURIComponent(user.id)}/${reactivate ? 'reactivate' : 'deactivate'}`, { method: 'POST', body });
      // เก็บ ค่า user.id ไว้ใน state.selectedUserId
      state.selectedUserId = user.id;
      // รอชุดงานใน Promise ให้ทำงานครบก่อนทำต่อ ก่อนทำคำสั่งถัดไป
      await Promise.all([loadUsers(false), loadDashboard()]);
    } });
  }
  // เปิดหน้าต่างยืนยันการจัดการโพสต์
  function openPostAction(post, action, reportId = null) {
    // ค่าที่รับมา: post = ข้อมูลโพสต์ / action / reportId

    // ถ้า post.deletedAt เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (post.deletedAt) { showAlert(t('ownerDeletedHint')); return; }
    // เก็บ action === 'hide' ไว้ใน hide
    const hide = action === 'hide';
    // เรียก setDialog() เพื่อเตรียมหน้าต่างยืนยันก่อนทำรายการ
    setDialog({ title: `${hide ? t('hideTitle') : t('restoreTitle')} · #${post.id}`, description: hide ? t('hideDescription') : t('restoreDescription'), noteRequired: true, noteMax: 1000, showReportLink: hide && !reportId, action: async body => {
      // ค่าที่รับมา: body = ข้อมูลคำขอที่จะบันทึก

      // ถ้า hide เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (hide) {
        // เก็บค่าจาก reportId ถ้าเป็นค่าว่างหรือ false จึงใช้ ตัดช่องว่างหน้าและหลังข้อความใน $('#linked-report-id').value ไว้ใน linkedId
        const linkedId = reportId || $('#linked-report-id').value.trim();
        // ถ้า linkedId เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (linkedId) { if (!getId(linkedId)) throw new Error(t('invalidId')); body.reportId = linkedId; }
      }
      // เรียก api() เพื่อส่งคำขอไปยัง API และอ่านผลตอบกลับ ก่อนทำคำสั่งถัดไป
      await api(`/admin/posts/${encodeURIComponent(post.id)}/${hide ? 'hide' : 'restore'}`, { method: 'POST', body });
      // เรียก loadPost() เพื่อโหลดโพสต์ที่เลือกเพื่อตรวจสอบ ก่อนทำคำสั่งถัดไป
      await loadPost(post.id);
      // เรียก loadDashboard() เพื่อโหลดตัวเลขสรุปสำหรับหน้าแอดมิน ก่อนทำคำสั่งถัดไป
      await loadDashboard();
      // ถ้า reportId เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (reportId) {
        // ล้างค่าที่กรอกในช่อง $('#reports-status')
        $('#reports-status').value = '';
        // เก็บค่าจาก reportId ไว้ใน state.selectedReportId
        state.selectedReportId = reportId;
        // เรียก loadReports() เพื่อโหลดรายงานตามตัวกรองและหน้าที่เลือก ก่อนทำคำสั่งถัดไป
        await loadReports(false);
        // เรียก loadReportDetail() เพื่อโหลดรายงานพร้อมเนื้อหาที่ถูกรายงาน ก่อนทำคำสั่งถัดไป
        await loadReportDetail(reportId);
      } else if (state.selectedReportId) await loadReportDetail(state.selectedReportId);
    } });
  }
  // เปิดหน้าต่างยืนยันการจัดการรายงาน
  function openReportAction(report, action) {
    // ค่าที่รับมา: report / action

    // เก็บ action === 'dismiss' ไว้ใน dismiss
    const dismiss = action === 'dismiss';
    // เรียก setDialog() เพื่อเตรียมหน้าต่างยืนยันก่อนทำรายการ
    setDialog({ title: `${dismiss ? t('dismissTitle') : t('actionTakenTitle')} · #${report.id}`, description: dismiss ? t('dismissDescription') : t('actionTakenDescription'), noteRequired: true, noteMax: 1000, action: async body => {
      // ค่าที่รับมา: body = ข้อมูลคำขอที่จะบันทึก

      // เรียก api() เพื่อส่งคำขอไปยัง API และอ่านผลตอบกลับ ก่อนทำคำสั่งถัดไป
      await api(`/admin/reports/${encodeURIComponent(report.id)}/${dismiss ? 'dismiss' : 'action-taken'}`, { method: 'POST', body });
      // ล้างค่าที่กรอกในช่อง $('#reports-status')
      $('#reports-status').value = '';
      // เก็บ ค่า report.id ไว้ใน state.selectedReportId
      state.selectedReportId = report.id;
      // รอชุดงานใน Promise ให้ทำงานครบก่อนทำต่อ ก่อนทำคำสั่งถัดไป
      await Promise.all([loadReports(false), loadDashboard()]);
      // เรียก loadReportDetail() เพื่อโหลดรายงานพร้อมเนื้อหาที่ถูกรายงาน ก่อนทำคำสั่งถัดไป
      await loadReportDetail(report.id);
    } });
  }
  // ตรวจเหตุผลแล้วส่งรายการจัดการที่ยืนยัน
  async function submitAction(event) {
    // ค่าที่รับมา: event = ข้อมูลเหตุการณ์ที่ผู้ใช้ทำ

    // หยุดพฤติกรรมปกติของเบราว์เซอร์ เช่น ส่งฟอร์มแล้วโหลดหน้าใหม่
    event.preventDefault();
    // ถ้า state.dialogAction เป็นค่าว่างหรือ false หรือ state.busy เป็นจริงหรือมีค่า ให้จบฟังก์ชันตรงนี้
    if (!state.dialogAction || state.busy) return;
    // ตัดช่องว่างหน้าและหลังข้อความใน $('#admin-note').value แล้วเก็บไว้ใน note
    const note = $('#admin-note').value.trim();
    // เก็บ $('#note-label').textContent === t('noteRequired') ไว้ใน required
    const required = $('#note-label').textContent === t('noteRequired');
    // เก็บ ค่าที่เลือกตามเงื่อนไข $('#reason-field').hidden เป็นจริงหรือมีค่า ไว้ใน reason
    const reason = $('#reason-field').hidden ? null : $('#reason-code').value;
    // ถ้า required เป็นจริงหรือมีค่า และ note เป็นค่าว่างหรือ false ให้ส่ง setDialogError(t('noteRequiredError')) กลับไปทันที
    if (required && !note) return setDialogError(t('noteRequiredError'));
    // ถ้า reason ไม่เท่ากับ null และ reason เป็นค่าว่างหรือ false ให้ส่ง setDialogError(t('userReasonRequired')) กลับไปทันที
    if (reason !== null && !reason) return setDialogError(t('userReasonRequired'));
    // เก็บ ออบเจ็กต์ที่รวม ไว้ใน body
    const body = {};
    // ถ้า $('#reason-field').hidden เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!$('#reason-field').hidden) body.reasonCode = reason;
    // ถ้า note เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (note) body.adminNote = note;
    // เรียก $() โดยส่ง “#dialog-submit” แล้วเก็บผลไว้ใน submit
    const submit = $('#dialog-submit'); state.busy = true; submit.disabled = true;
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
    try {
      // เรียก state.dialogAction() โดยส่ง body และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
      await state.dialogAction(body);
      // ปิดหน้าต่างหรือการเชื่อมต่อ $('#action-dialog')
      $('#action-dialog').close(); showAlert(t('actionSuccess'), 'success');
    } catch (error) { setDialogError(`${error.status ? `HTTP ${error.status} · ` : ''}${error.message}`); await handleError(error, () => refreshCurrent()); }
    finally { state.busy = false; submit.disabled = false; }
  }
  // แสดงข้อผิดพลาดในหน้าต่างยืนยัน
  function setDialogError(message) { const box = $('#dialog-error'); box.textContent = message; box.hidden = false; }

  // โหลดข้อมูลของหน้าปัจจุบันใหม่
  async function refreshCurrent() {
    // ถ้า state.page เท่ากับ “dashboard” ให้ส่ง loadDashboard() กลับไปทันที
    if (state.page === 'dashboard') return loadDashboard();
    // ถ้า state.page เท่ากับ “users” ให้ส่ง loadUsers(false) กลับไปทันที
    if (state.page === 'users') return loadUsers(false);
    // ถ้า state.page เท่ากับ “posts” และ state.selectedPost เป็นจริงหรือมีค่า ให้ส่ง loadPost(state.selectedPost.id) กลับไปทันที
    if (state.page === 'posts' && state.selectedPost) return loadPost(state.selectedPost.id);
    // ถ้า state.page เท่ากับ “reports” ให้ส่ง loadReports(false) กลับไปทันที
    if (state.page === 'reports') return loadReports(false);
    // ถ้า state.page เท่ากับ “audit” ให้ส่ง loadAudit(false) กลับไปทันที
    if (state.page === 'audit') return loadAudit(false);
  }
  // ปิดเมนูสำหรับหน้าจอมือถือ
  function closeMobileNav() {
    // นำออกคลาส “is-open” ของ $('#admin-sidebar') เพื่ออัปเดตหน้าตาหรือสถานะ
    $('#admin-sidebar').classList.remove('is-open'); $('#sidebar-scrim').hidden = true;
    // กำหนดคุณสมบัติ “aria-expanded” ของ $('#sidebar-toggle') เป็น “false”
    $('#sidebar-toggle').setAttribute('aria-expanded', 'false');
  }
  // ผูกปุ่มและฟอร์มเข้ากับการทำงานของหน้า
  function wireEvents() {
    // เมื่อเกิดเหตุการณ์ hashchangeที่ window ให้ทำคำสั่งในฟังก์ชันด้านใน
    window.addEventListener('hashchange', () => navigate(window.location.hash.slice(1) || 'dashboard'));
    // ทำคำสั่งด้านในทีละรายการของ $$('[data-page]')
    $$('[data-page]').forEach(link => link.addEventListener('click', event => { event.preventDefault(); go(link.dataset.page); }));
    // ทำคำสั่งด้านในทีละรายการของ $$('[data-refresh]')
    $$('[data-refresh]').forEach(button => button.addEventListener('click', () => refreshCurrent()));
    // เมื่อส่งฟอร์มที่ $('#users-filter') ให้ทำคำสั่งในฟังก์ชันด้านใน
    $('#users-filter').addEventListener('submit', event => { event.preventDefault(); state.selectedUserId = null; loadUsers(false); });
    // เมื่อกดที่ $('#users-clear') ให้ทำคำสั่งในฟังก์ชันด้านใน
    $('#users-clear').addEventListener('click', () => { $('#users-filter').reset(); state.selectedUserId = null; loadUsers(false); });
    // เมื่อเปลี่ยนค่าที่ $('#reports-status') ให้ทำคำสั่งในฟังก์ชันด้านใน
    $('#reports-status').addEventListener('change', () => { state.selectedReportId = null; state.selectedReport = null; loadReports(false); });
    // เมื่อส่งฟอร์มที่ $('#post-lookup') ให้ทำคำสั่งในฟังก์ชันด้านใน
    $('#post-lookup').addEventListener('submit', event => { event.preventDefault(); const id = $('#post-id-input').value.trim(); if (!getId(id)) return showAlert(t('invalidId')); state.selectedPost = null; loadPost(id); });
    // เมื่อส่งฟอร์มที่ $('#audit-filter') ให้ทำคำสั่งในฟังก์ชันด้านใน
    $('#audit-filter').addEventListener('submit', event => { event.preventDefault(); loadAudit(false); });
    // เมื่อกดที่ $('#audit-clear') ให้ทำคำสั่งในฟังก์ชันด้านใน
    $('#audit-clear').addEventListener('click', () => { $('#audit-filter').reset(); loadAudit(false); });
    // เมื่อส่งฟอร์มที่ $('#action-form') ให้เรียก submitAction() ต่อ
    $('#action-form').addEventListener('submit', submitAction);
    // ทำคำสั่งด้านในทีละรายการของ $$('[data-dialog-close]')
    $$('[data-dialog-close]').forEach(button => button.addEventListener('click', () => $('#action-dialog').close()));
    // ทำคำสั่งด้านในทีละรายการของ $$('[data-audit-close]')
    $$('[data-audit-close]').forEach(button => button.addEventListener('click', () => $('#audit-dialog').close()));
    // เมื่อกดที่ $('#theme-toggle') ให้ทำคำสั่งในฟังก์ชันด้านใน
    $('#theme-toggle').addEventListener('click', () => setTheme(state.theme === 'dark' ? 'light' : 'dark'));
    // ทำคำสั่งด้านในทีละรายการของ $$('[data-language]')
    $$('[data-language]').forEach(button => button.addEventListener('click', () => setLanguage(button.dataset.language)));
    // เมื่อกดที่ $('#sidebar-toggle') ให้ทำคำสั่งในฟังก์ชันด้านใน
    $('#sidebar-toggle').addEventListener('click', () => {
      // เก็บ ค่าตรงข้ามของ $('#admin-sidebar').classList.contains('is-open') ไว้ใน open
      const open = !$('#admin-sidebar').classList.contains('is-open');
      // สลับคลาส “is-open” ของ $('#admin-sidebar') เพื่ออัปเดตหน้าตาหรือสถานะ
      $('#admin-sidebar').classList.toggle('is-open', open); $('#sidebar-scrim').hidden = !open;
      // กำหนดคุณสมบัติ “aria-expanded” ของ $('#sidebar-toggle') เป็น String(open)
      $('#sidebar-toggle').setAttribute('aria-expanded', String(open));
    });
    // เมื่อกดที่ $('#sidebar-scrim') ให้เรียก closeMobileNav() ต่อ
    $('#sidebar-scrim').addEventListener('click', closeMobileNav);
    // เมื่อกดแป้นพิมพ์ที่ $('#global-admin-search') ให้ทำคำสั่งในฟังก์ชันด้านใน
    $('#global-admin-search').addEventListener('keydown', event => {
      // ถ้า event.key เท่ากับ “Enter” ให้ทำคำสั่งในเงื่อนไขนี้
      if (event.key === 'Enter') { event.preventDefault(); $('#users-query').value = event.currentTarget.value.trim(); if (state.page === 'users') loadUsers(false); else go('users'); }
    });
    // เมื่อกดแป้นพิมพ์ที่ document ให้ทำคำสั่งในฟังก์ชันด้านใน
    document.addEventListener('keydown', event => {
      // ถ้า event.metaKey เป็นจริงหรือมีค่า หรือ event.ctrlKey เป็นจริงหรือมีค่า และ event.key.toLowerCase() เท่ากับ “k” ให้ทำคำสั่งในเงื่อนไขนี้
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); $('#global-admin-search').focus(); }
    });
    // เมื่อกดที่ $('#logout-button') ให้ทำคำสั่งในฟังก์ชันด้านใน
    $('#logout-button').addEventListener('click', async event => {
      // เก็บ ค่า event.currentTarget ไว้ใน button
      const button = event.currentTarget; button.disabled = true;
      // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
      try { await api('/auth/logout', { method: 'POST', body: {} }); window.location.assign('index.html'); }
      catch (error) { await handleError(error); button.disabled = false; }
    });
  }
  // ใช้ค่าภาษาและธีมกับองค์ประกอบบนหน้า
  function applyLanguageAndTheme() {
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try { const savedTheme = localStorage.getItem('unigo-admin-theme'); setTheme(savedTheme === 'dark' ? 'dark' : 'light'); }
    catch { setTheme('light'); }
    // เรียก setLanguage() เพื่อเปลี่ยนภาษาที่ใช้แสดงข้อความ
    setLanguage('th', false);
  }
  // เตรียมข้อมูลและปุ่มก่อนเริ่มใช้งานหน้า
  async function init() {
    // เรียก upgradeStaticIcons() เพื่อเปลี่ยนตำแหน่งไอคอนที่เตรียมไว้ให้เป็นไอคอนจริง
    upgradeStaticIcons();
    // เรียก wireEvents() เพื่อผูกปุ่มและฟอร์มเข้ากับการทำงานของหน้า
    wireEvents(); applyLanguageAndTheme();
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
      // รอเรียก api() เพื่อส่งคำขอไปยัง API และอ่านผลตอบกลับ แล้วเก็บผลไว้ใน response
      const response = await api('/auth/me');
      // เก็บ response?.data?.user ไว้ใน user
      const user = response?.data?.user;
      // ถ้า user?.id เป็นค่าว่างหรือ false หรือ user.role ไม่เท่ากับ “admin” ให้ทำคำสั่งในเงื่อนไขนี้
      if (!user?.id || user.role !== 'admin') { showGate(t('accessDenied')); return; }
      // เก็บค่าจาก user ไว้ใน state.user
      state.user = user;
      // เก็บ user.profile?.displayName ถ้าเป็นค่าว่างหรือ false จึงใช้ ค่า user.username ถ้าเป็นค่าว่างหรือ false จึงใช้ “Admin” ไว้ใน displayName
      const displayName = user.profile?.displayName || user.username || 'Admin';
      // นำค่า displayName ไปแสดงเป็นข้อความใน $('#admin-name')
      $('#admin-name').textContent = displayName;
      // ใส่ เรียก initials() เพื่อใช้ตัวอักษรแรกของชื่อแทนรูปโปรไฟล์ เป็นข้อความที่แสดงใน $('#admin-avatar')
      $('#admin-avatar').textContent = initials(displayName);
      // ตั้ง $('#auth-gate').hidden เป็น true เพื่อซ่อนส่วนนี้
      $('#auth-gate').hidden = true; $('#admin-app').hidden = false;
      // เรียก navigate() เพื่อเปลี่ยนหน้าภายในส่วนแอดมินแล้วโหลดข้อมูลของหน้านั้น ก่อนทำคำสั่งถัดไป
      await navigate(window.location.hash.slice(1) || 'dashboard');
    } catch (error) {
      // ถ้า error.status เท่ากับ 401 ให้จบฟังก์ชันตรงนี้
      if (error.status === 401) return;
      // เรียก showGate() เพื่อแสดงหน้าสถานะเมื่อยังเข้าใช้งานส่วนแอดมินไม่ได้
      showGate(`${t('networkError')} ${error.message}`, true);
    }
  }

  // เรียก init() เพื่อเตรียมข้อมูลและปุ่มก่อนเริ่มใช้งานหน้า
  init();
})();
