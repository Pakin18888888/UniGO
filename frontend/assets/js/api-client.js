// สารบัญฟังก์ชันในไฟล์นี้
// ตรวจข้อมูลและสิทธิ์
//   validatePath, isFormData, isPlainObject
// อ่านข้อมูลและเรียก API
//   request

// ส่งคำขอ API และจัดการรูปแบบข้อผิดพลาดที่ใช้ร่วมกัน
(function () {
  'use strict';
  // ใช้ตัวช่วยแปลข้อความของเว็บ ถ้ายังไม่มีให้แสดงข้อความเดิม
  var uiText = window.UniGoPreferences?.t || (text => text);

  // เก็บ “/api/v1” ไว้ใน API_PREFIX
  const API_PREFIX = '/api/v1';
  // สร้าง Set สำหรับเก็บค่าโดยไม่ซ้ำ แล้วเก็บไว้ใน UNSAFE_METHODS
  const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

  class ApiError extends Error {
    constructor(status, payload, fallbackMessage) {
      // เก็บ ค่าที่เลือกตามเงื่อนไข typeof payload?.message เท่ากับ “string” และ payload.message.trim() เป็นจริงหรือมีค่า ไว้ใน message
      const message = typeof payload?.message === 'string' && payload.message.trim()
        ? payload.message
        : fallbackMessage;
      // เก็บ payload?.error?.code ถ้าเป็นค่าว่างหรือ false จึงใช้ payload?.code ไว้ใน code
      const code = payload?.error?.code || payload?.code;
      // เรียก super() โดยส่ง window.UniGoPreferences?.locale === 'en-GB' ? window.UniGoEnglish?.[message] || window.UniGoPre
      super(window.UniGoPreferences?.locale === 'en-GB'
        ? window.UniGoEnglish?.[message] || window.UniGoPreferences.error({ code, status })
        : message);
      // เก็บ “ApiError” ไว้ใน ออบเจ็กต์นี้.name
      this.name = 'ApiError';
      // เก็บค่าจาก status ไว้ใน ออบเจ็กต์นี้.status
      this.status = status;
      // เก็บ payload?.error?.code ถ้าเป็นค่าว่างหรือ false จึงใช้ payload?.code ถ้าเป็นค่าว่างหรือ false จึงใช้ null ไว้ใน ออบเจ็กต์นี้.code
      this.code = payload?.error?.code || payload?.code || null;
      // เก็บค่าจาก payload ไว้ใน ออบเจ็กต์นี้.payload
      this.payload = payload;
    }
  }

  // ตรวจเส้นทางก่อนส่งคำขอไปยังระบบ
  function validatePath(path) {
    // ค่าที่รับมา: path = เส้นทางที่จะเรียก

    // ถ้า typeof path !== 'string' หรือ !path.startsWith('/') หรือ path.startsWith('//') เป็นจริงหรือมีค่า หรือ path.includes('\\') เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//') || path.includes('\\')) {
      // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
      throw new TypeError('API path must be a same-origin absolute path.');
    }

    // แยกที่อยู่เว็บออกเป็นส่วนต่าง ๆ เช่น พาธและคำค้น แล้วเก็บไว้ใน url
    const url = new URL(path, window.location.origin);
    // ถ้า url.origin ไม่เท่ากับ window.location.origin หรือ url.pathname === API_PREFIX || url.pathname.startsWith(`${API_PREFIX}/`) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (url.origin !== window.location.origin || !(url.pathname === API_PREFIX || url.pathname.startsWith(`${API_PREFIX}/`))) {
      // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
      throw new TypeError('API requests must stay under /api/v1 on the current origin.');
    }
    // ส่ง ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...} กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return `${url.pathname}${url.search}`;
  }

  // เช็กว่าข้อมูลเป็นฟอร์มสำหรับส่งไฟล์หรือไม่
  function isFormData(value) {
    // ค่าที่รับมา: value = ค่าที่ต้องการตรวจหรือใช้งาน

    // ส่ง ผลตรวจเงื่อนไข typeof FormData ไม่เท่ากับ “undefined” และ value เป็นข้อมูลชนิด FormData กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return typeof FormData !== 'undefined' && value instanceof FormData;
  }

  // เช็กว่าเป็นออบเจ็กต์ข้อมูลทั่วไป
  function isPlainObject(value) {
    // ค่าที่รับมา: value = ค่าที่ต้องการตรวจหรือใช้งาน

    // ถ้า value เป็นค่าว่างหรือ false หรือ Object.prototype.toString.call(value) ไม่เท่ากับ “[object Object]” ให้ส่ง false กลับไปทันที
    if (!value || Object.prototype.toString.call(value) !== '[object Object]') return false;
    // เรียก Object.getPrototypeOf() โดยส่ง value แล้วเก็บผลไว้ใน prototype
    const prototype = Object.getPrototypeOf(value);
    // ส่ง prototype === Object.prototype ถ้าเป็นค่าว่างหรือ false จึงใช้ prototype === null กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return prototype === Object.prototype || prototype === null;
  }

  // ส่งคำขอไปยัง API และส่งต่อข้อผิดพลาดให้ส่วนที่เรียกใช้
  async function request(path, options = {}) {
    // ค่าที่รับมา: path = เส้นทางที่จะเรียก / options = ตัวเลือกเพิ่มเติมของการทำงาน

    // เรียก String(options.method || 'GET').toUpperCase() แล้วเก็บผลไว้ใน method
    const method = String(options.method || 'GET').toUpperCase();
    // เก็บ ออบเจ็กต์ที่รวม Accept ไว้ใน headers
    const headers = { Accept: 'application/json', ...(options.headers || {}) };
    // เก็บ ออบเจ็กต์ที่รวม method, headers, credentials, cache ไว้ใน init
    const init = {
      method,
      headers,
      credentials: 'same-origin',
      cache: 'no-store',
    };

    // ถ้า UNSAFE_METHODS.has(method) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (UNSAFE_METHODS.has(method)) headers['X-UniGO-CSRF'] = '1';

    // เก็บ ผลตรวจเงื่อนไข method ไม่เท่ากับ “GET” และ method ไม่เท่ากับ “HEAD” ไว้ใน supportsBody
    const supportsBody = method !== 'GET' && method !== 'HEAD';
    // ถ้า supportsBody เป็นจริงหรือมีค่า และ Object.prototype.hasOwnProperty.call(options, 'json') เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (supportsBody && Object.prototype.hasOwnProperty.call(options, 'json')) {
      // ถ้า options.json ไม่เท่ากับ undefined และ options.json ไม่เท่ากับ null ให้ทำคำสั่งในเงื่อนไขนี้
      if (options.json !== undefined && options.json !== null) {
        // เก็บ “application/json” ไว้ใน headers['Content-Type']
        headers['Content-Type'] = 'application/json';
        // แปลงข้อมูลเป็นข้อความ JSON เพื่อเก็บหรือส่งต่อ แล้วเก็บไว้ใน init.body
        init.body = JSON.stringify(options.json);
      }
    } else if (supportsBody && Object.prototype.hasOwnProperty.call(options, 'body')) {
      // เก็บ ค่า options.body ไว้ใน body
      const body = options.body;
      // ถ้า body ไม่เท่ากับ undefined และ body ไม่เท่ากับ null ให้ทำคำสั่งในเงื่อนไขนี้
      if (body !== undefined && body !== null) {
        // ถ้า isFormData(body) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (isFormData(body)) {
          // ทำคำสั่งด้านในทีละรายการของ Object.keys(headers)
          Object.keys(headers).forEach((key) => {
            // ถ้า key.toLowerCase() เท่ากับ “content-type” ให้ทำคำสั่งในเงื่อนไขนี้
            if (key.toLowerCase() === 'content-type') delete headers[key];
          });
          // เก็บค่าจาก body ไว้ใน init.body
          init.body = body;
        } else if (isPlainObject(body) || Array.isArray(body)) {
          // เก็บ “application/json” ไว้ใน headers['Content-Type']
          headers['Content-Type'] = 'application/json';
          // แปลงข้อมูลเป็นข้อความ JSON เพื่อเก็บหรือส่งต่อ แล้วเก็บไว้ใน init.body
          init.body = JSON.stringify(body);
        } else {
          // เก็บค่าจาก body ไว้ใน init.body
          init.body = body;
        }
      }
    }

    // รอส่งคำขอไป validatePath(path) แล้วรอผลตอบกลับ แล้วเก็บผลไว้ใน response
    const response = await fetch(validatePath(path), init);
    // เก็บ null ไว้ใน payload
    let payload = null;
    // ถ้า response.status ไม่เท่ากับ 204 ให้ทำคำสั่งในเงื่อนไขนี้
    if (response.status !== 204) {
      // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
      try {
        // เก็บ ผลจาก แปลงผลตอบกลับเป็นข้อมูล JavaScript ไว้ใน payload
        payload = await response.json();
      } catch {
        // เก็บ null ไว้ใน payload
        payload = null;
      }
    }

    // ถ้า response.ok เป็นค่าว่างหรือ false หรือ payload?.success เท่ากับ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!response.ok || payload?.success === false) {
      // เก็บ ค่าที่เลือกตามเงื่อนไข response.status ไม่น้อยกว่า 500 ไว้ใน fallback
      const fallback = response.status >= 500
        ? uiText('ระบบขัดข้องชั่วคราว กรุณาลองใหม่')
        : response.status === 401
          ? uiText('กรุณาเข้าสู่ระบบใหม่')
          : uiText('คำขอไม่สำเร็จ กรุณาตรวจสอบข้อมูลแล้วลองใหม่');
      // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
      throw new ApiError(response.status, payload, fallback);
    }

    // ส่งค่าใน payload กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return payload;
  }

  // เรียก Object.freeze() โดยส่ง { request, ApiError } แล้วเก็บผลไว้ใน window.UniGoApi
  window.UniGoApi = Object.freeze({ request, ApiError });
}());
