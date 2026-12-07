// Read-only adapter for the real Exam Library API.
(function () {
  'use strict';
  var uiFormat = window.UniGoPreferences?.format || ((parts, ...values) => parts.reduce((out, part, i) => out + (i ? values[i-1] : '') + part, ''));
  var uiText = window.UniGoPreferences?.t || (text => text);
  const api = window.UniGoApi;
  if (!api) throw new Error('UniGO API client is not loaded.');

  function queryPath(options = {}) {
    const query = new URLSearchParams();
    for (const key of ['category', 'subject', 'q', 'page', 'limit']) {
      const value = options[key];
      if (value !== undefined && value !== null && String(value).trim() !== '') query.set(key, String(value));
    }
    const suffix = query.toString();
    return `/api/v1/exams${suffix ? `?${suffix}` : ''}`;
  }

  function data(payload, label) {
    if (!payload || payload.success !== true || !payload.data) throw new Error(uiFormat`ข้อมูล${label}จากระบบไม่ถูกต้อง`);
    return payload.data;
  }

  async function request(path) {
    try { return await api.request(path); }
    catch (error) {
      if (error && typeof error === 'object') {
        error.method = 'GET';
        error.path = String(path).split('?')[0];
      }
      throw error;
    }
  }

  async function listExams(options = {}) {
    const result = data(await request(queryPath({ page: 1, limit: 10, ...options })), uiText('รายการข้อสอบ'));
    if (!Array.isArray(result.categories) || !Array.isArray(result.items) || !result.pagination) {
      throw new Error(uiText('รูปแบบรายการข้อสอบไม่ถูกต้อง'));
    }
    return {
      categories: result.categories.map((category) => ({ ...category, id: String(category.id) })),
      items: result.items.map((item) => ({ ...item, id: String(item.id), category_id: String(item.category_id) })),
      pagination: result.pagination,
    };
  }

  async function getExam(id) {
    const key = String(id);
    if (!/^\d+$/.test(key)) throw new TypeError(uiText('รหัสข้อสอบไม่ถูกต้อง'));
    const result = data(await request(`/api/v1/exams/${encodeURIComponent(key)}`), uiText('รายละเอียดข้อสอบ'));
    if (result.id === undefined || String(result.id) !== key) throw new Error(uiText('รูปแบบรายละเอียดข้อสอบไม่ถูกต้อง'));
    return { ...result, id: String(result.id), category_id: String(result.category_id) };
  }

  window.UniGoExamService = Object.freeze({ listExams, getExam });
}());
