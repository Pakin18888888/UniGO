(function () {
  'use strict';
  var uiText = window.UniGoPreferences?.t || (text => text);

  const API_PREFIX = '/api/v1';
  const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

  class ApiError extends Error {
    constructor(status, payload, fallbackMessage) {
      const message = typeof payload?.message === 'string' && payload.message.trim()
        ? payload.message
        : fallbackMessage;
      const code = payload?.error?.code || payload?.code;
      super(window.UniGoPreferences?.locale === 'en-GB'
        ? window.UniGoEnglish?.[message] || window.UniGoPreferences.error({ code, status })
        : message);
      this.name = 'ApiError';
      this.status = status;
      this.code = payload?.error?.code || payload?.code || null;
      this.payload = payload;
    }
  }

  function validatePath(path) {
    if (typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//') || path.includes('\\')) {
      throw new TypeError('API path must be a same-origin absolute path.');
    }

    const url = new URL(path, window.location.origin);
    if (url.origin !== window.location.origin || !(url.pathname === API_PREFIX || url.pathname.startsWith(`${API_PREFIX}/`))) {
      throw new TypeError('API requests must stay under /api/v1 on the current origin.');
    }
    return `${url.pathname}${url.search}`;
  }

  function isFormData(value) {
    return typeof FormData !== 'undefined' && value instanceof FormData;
  }

  function isPlainObject(value) {
    if (!value || Object.prototype.toString.call(value) !== '[object Object]') return false;
    const prototype = Object.getPrototypeOf(value);
    return prototype === Object.prototype || prototype === null;
  }

  async function request(path, options = {}) {
    const method = String(options.method || 'GET').toUpperCase();
    const headers = { Accept: 'application/json', ...(options.headers || {}) };
    const init = {
      method,
      headers,
      credentials: 'same-origin',
      cache: 'no-store',
    };

    if (UNSAFE_METHODS.has(method)) headers['X-UniGO-CSRF'] = '1';

    const supportsBody = method !== 'GET' && method !== 'HEAD';
    if (supportsBody && Object.prototype.hasOwnProperty.call(options, 'json')) {
      if (options.json !== undefined && options.json !== null) {
        headers['Content-Type'] = 'application/json';
        init.body = JSON.stringify(options.json);
      }
    } else if (supportsBody && Object.prototype.hasOwnProperty.call(options, 'body')) {
      const body = options.body;
      if (body !== undefined && body !== null) {
        if (isFormData(body)) {
          Object.keys(headers).forEach((key) => {
            if (key.toLowerCase() === 'content-type') delete headers[key];
          });
          init.body = body;
        } else if (isPlainObject(body) || Array.isArray(body)) {
          headers['Content-Type'] = 'application/json';
          init.body = JSON.stringify(body);
        } else {
          init.body = body;
        }
      }
    }

    const response = await fetch(validatePath(path), init);
    let payload = null;
    if (response.status !== 204) {
      try {
        payload = await response.json();
      } catch {
        payload = null;
      }
    }

    if (!response.ok || payload?.success === false) {
      const fallback = response.status >= 500
        ? uiText('ระบบขัดข้องชั่วคราว กรุณาลองใหม่')
        : response.status === 401
          ? uiText('กรุณาเข้าสู่ระบบใหม่')
          : uiText('คำขอไม่สำเร็จ กรุณาตรวจสอบข้อมูลแล้วลองใหม่');
      throw new ApiError(response.status, payload, fallback);
    }

    return payload;
  }

  window.UniGoApi = Object.freeze({ request, ApiError });
}());
