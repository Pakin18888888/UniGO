(function () {
  'use strict';
  var uiFormat = window.UniGoPreferences?.format || ((parts, ...values) => parts.reduce((out, part, i) => out + (i ? values[i-1] : '') + part, ''));
  var uiText = window.UniGoPreferences?.t || (text => text);

  const api = window.UniGoApi;
  if (!api) throw new Error('UniGO API client is not loaded.');
  const catalogPromiseByKey = new Map();

  function queryPath(base, values) {
    const query = new URLSearchParams();
    Object.entries(values).forEach(([key, value]) => {
      if (value !== undefined && value !== null && String(value).trim() !== '') query.set(key, String(value));
    });
    const suffix = query.toString();
    return suffix ? `${base}?${suffix}` : base;
  }

  function payloadData(payload, label) {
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

  async function list(options = {}) {
    const params = {
      q: String(options.q || '').trim(),
      type: options.type || '',
      province: String(options.province || '').trim(),
      page: options.page || 1,
      limit: options.limit || 10,
    };
    const data = payloadData(await request(queryPath('/api/v1/universities', params)), uiText('รายการมหาวิทยาลัย'));
    if (!Array.isArray(data.items) || !data.pagination) throw new Error(uiText('รูปแบบรายการมหาวิทยาลัยไม่ถูกต้อง'));
    return { items: data.items.map(normalizeUniversity), pagination: data.pagination };
  }

  async function get(id) {
    const key = String(id);
    if (!/^\d+$/.test(key)) throw new TypeError(uiText('รหัสมหาวิทยาลัยไม่ถูกต้อง'));
    return normalizeUniversity(payloadData(await request(`/api/v1/universities/${encodeURIComponent(key)}`), uiText('รายละเอียดมหาวิทยาลัย')));
  }

  async function programs(id, options = {}) {
    const key = String(id);
    if (!/^\d+$/.test(key)) throw new TypeError(uiText('รหัสมหาวิทยาลัยไม่ถูกต้อง'));
    const path = queryPath(`/api/v1/universities/${encodeURIComponent(key)}/programs`, {
      faculty_id: options.facultyId,
      q: options.q,
      includePrograms: options.includePrograms === false ? 'false' : undefined,
    });
    const data = payloadData(await request(path), uiText('คณะและหลักสูตร'));
    if (!Array.isArray(data.faculties)) throw new Error(uiText('รูปแบบคณะและหลักสูตรไม่ถูกต้อง'));
    return { university: data.university ? normalizeUniversity(data.university) : null, faculties: data.faculties.map(normalizeFaculty) };
  }

  function normalizeUniversity(row) {
    if (!row || row.id === undefined || row.id === null) throw new Error(uiText('ข้อมูลมหาวิทยาลัยไม่มีรหัส'));
    return {
      id: String(row.id), name: row.name_th || row.name_en || '', nameEn: row.name_en || '',
      shortName: row.short_name || '', type: row.type || '', province: row.province || '',
      description: row.description || '', logoUrl: row.logo_url || '', coverUrl: row.cover_url || '',
      websiteUrl: row.website_url || '', facultyCount: Number(row.faculty_count || 0),
      programCount: Number(row.program_count || 0), updatedAt: row.updated_at || '',
    };
  }

  function normalizeFaculty(row) {
    const faculty = {
      id: String(row.id), universityId: String(row.university_id), name: row.name_th || row.name_en || '',
      nameEn: row.name_en || '', description: row.description || '', programs: [],
    };
    faculty.programs = (Array.isArray(row.programs) ? row.programs : []).map((program) => ({
      id: String(program.id), facultyId: String(program.faculty_id), name: program.name_th || program.name_en || '',
      nameEn: program.name_en || '', degreeLevel: program.degree_level || '', studyType: program.study_type || '',
      tuitionFee: program.tuition_fee, durationYears: program.duration_years, description: program.description || '',
      admissions: (Array.isArray(program.admissions) ? program.admissions : []).map((item) => ({
        id: item.id === undefined ? '' : String(item.id), academicYear: item.academic_year,
        tcasRound: item.tcas_round, roundName: item.round_name || '', quotaSeats: item.quota_seats,
        minGpax: item.min_gpax, requiredExams: item.required_exams || '',
        criteriaSummary: item.criteria_summary || '', applicationUrl: item.application_url || '',
      })),
    }));
    return faculty;
  }

  async function loadCatalog() {
    const key = 'all';
    if (catalogPromiseByKey.has(key)) return catalogPromiseByKey.get(key);
    const promise = (async () => {
      const first = await list({ page: 1, limit: 50 });
      const universities = first.items.slice();
      for (let page = 2; page <= Number(first.pagination.totalPages || 1); page += 1) {
        const next = await list({ page, limit: 50 });
        universities.push(...next.items);
      }
      const faculties = [];
      let cursor = 0;
      const workers = Array.from({ length: Math.min(4, universities.length) }, async () => {
        while (cursor < universities.length) {
          const university = universities[cursor++];
          const result = await programs(university.id, { includePrograms: false });
          result.faculties.forEach((faculty) => faculties.push({ ...faculty, university }));
        }
      });
      await Promise.all(workers);
      return { universities, faculties };
    })();
    catalogPromiseByKey.set(key, promise);
    promise.catch(() => catalogPromiseByKey.delete(key));
    return promise;
  }

  window.UniGoUniversityApi = Object.freeze({ list, get, programs, loadCatalog });
}());
