// สารบัญฟังก์ชันในไฟล์นี้
// สถานะ ตัวกรอง และข้อมูลประกอบ
//   queryPath, payloadData, programs, normalizeUniversity
//   normalizeFaculty
// อ่านข้อมูลและเรียก API
//   request, list, get, loadCatalog

// อ่านมหาวิทยาลัย คณะ และหลักสูตรจาก API
(function () {
  'use strict';
  // ใช้ตัวช่วยประกอบข้อความที่มีค่าตัวแปรแทรกอยู่ ตามภาษาที่เลือก
  var uiFormat = window.UniGoPreferences?.format || ((parts, ...values) => parts.reduce((out, part, i) => out + (i ? values[i-1] : '') + part, ''));
  // ใช้ตัวช่วยแปลข้อความของเว็บ ถ้ายังไม่มีให้แสดงข้อความเดิม
  var uiText = window.UniGoPreferences?.t || (text => text);

  // เก็บ ค่า window.UniGoApi ไว้ใน api
  const api = window.UniGoApi;
  // ถ้า api เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
  if (!api) throw new Error('UniGO API client is not loaded.');
  // สร้าง Map สำหรับจับคู่คีย์กับข้อมูล แล้วเก็บไว้ใน catalogPromiseByKey
  const catalogPromiseByKey = new Map();

  // ประกอบ URL พร้อมเงื่อนไขค้นหาและแบ่งหน้า
  function queryPath(base, values) {
    // ค่าที่รับมา: base / values = ชุดค่าที่รับเข้ามา

    // อ่านค่าหลังเครื่องหมาย ? ใน URL แล้วเก็บไว้ใน query
    const query = new URLSearchParams();
    // ทำคำสั่งด้านในทีละรายการของ Object.entries(values)
    Object.entries(values).forEach(([key, value]) => {
      // ถ้า value ไม่เท่ากับ undefined และ value ไม่เท่ากับ null และ String(value).trim() ไม่เท่ากับ “” ให้ทำคำสั่งในเงื่อนไขนี้
      if (value !== undefined && value !== null && String(value).trim() !== '') query.set(key, String(value));
    });
    // เรียก query.toString() แล้วเก็บผลไว้ใน suffix
    const suffix = query.toString();
    // ส่ง ค่าที่เลือกตามเงื่อนไข suffix เป็นจริงหรือมีค่า กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return suffix ? `${base}?${suffix}` : base;
  }

  // ตรวจผลตอบกลับแล้วอ่านข้อมูลที่ต้องใช้
  function payloadData(payload, label) {
    // ค่าที่รับมา: payload = ข้อมูลผลตอบกลับ / label = ข้อความหัวข้อ

    // ถ้า payload เป็นค่าว่างหรือ false หรือ payload.success ไม่เท่ากับ true หรือ payload.data เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (!payload || payload.success !== true || !payload.data) throw new Error(uiFormat`ข้อมูล${label}จากระบบไม่ถูกต้อง`);
    // ส่ง ค่า payload.data กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return payload.data;
  }

  // ส่งคำขอไปยัง API และส่งต่อข้อผิดพลาดให้ส่วนที่เรียกใช้
  async function request(path) {
    // ค่าที่รับมา: path = เส้นทางที่จะเรียก

    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try { return await api.request(path); }
    catch (error) {
      // ถ้า error เป็นจริงหรือมีค่า และ typeof error เท่ากับ “object” ให้ทำคำสั่งในเงื่อนไขนี้
      if (error && typeof error === 'object') {
        // เก็บ “GET” ไว้ใน error.method
        error.method = 'GET';
        // เก็บ ค่า String(path).split('?')[0] ไว้ใน error.path
        error.path = String(path).split('?')[0];
      }
      // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
      throw error;
    }
  }

  // โหลดรายชื่อมหาวิทยาลัยตามคำค้นและตัวกรอง
  async function list(options = {}) {
    // ค่าที่รับมา: options = ตัวเลือกเพิ่มเติมของการทำงาน

    // เก็บ ออบเจ็กต์ที่รวม q, type, province, page, limit ไว้ใน params
    const params = {
      q: String(options.q || '').trim(),
      type: options.type || '',
      province: String(options.province || '').trim(),
      page: options.page || 1,
      limit: options.limit || 10,
    };
    // เรียก payloadData() เพื่อตรวจผลตอบกลับแล้วอ่านข้อมูลที่ต้องใช้ แล้วเก็บผลไว้ใน data
    const data = payloadData(await request(queryPath('/api/v1/universities', params)), uiText('รายการมหาวิทยาลัย'));
    // ถ้า Array.isArray(data.items) เป็นค่าว่างหรือ false หรือ data.pagination เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (!Array.isArray(data.items) || !data.pagination) throw new Error(uiText('รูปแบบรายการมหาวิทยาลัยไม่ถูกต้อง'));
    // ส่ง ออบเจ็กต์ที่รวม items, pagination กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return { items: data.items.map(normalizeUniversity), pagination: data.pagination };
  }

  // โหลดรายละเอียดมหาวิทยาลัยตามรหัส
  async function get(id) {
    // ค่าที่รับมา: id = รหัสรายการ

    // เรียก String() โดยส่ง id แล้วเก็บผลไว้ใน key
    const key = String(id);
    // ถ้า /^\d+$/.test(key) เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (!/^\d+$/.test(key)) throw new TypeError(uiText('รหัสมหาวิทยาลัยไม่ถูกต้อง'));
    // ส่ง เรียก normalizeUniversity() เพื่อจัดข้อมูลมหาวิทยาลัยให้ใช้แสดงบนหน้าได้ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return normalizeUniversity(payloadData(await request(`/api/v1/universities/${encodeURIComponent(key)}`), uiText('รายละเอียดมหาวิทยาลัย')));
  }

  // โหลดคณะและหลักสูตรของมหาวิทยาลัย
  async function programs(id, options = {}) {
    // ค่าที่รับมา: id = รหัสรายการ / options = ตัวเลือกเพิ่มเติมของการทำงาน

    // เรียก String() โดยส่ง id แล้วเก็บผลไว้ใน key
    const key = String(id);
    // ถ้า /^\d+$/.test(key) เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (!/^\d+$/.test(key)) throw new TypeError(uiText('รหัสมหาวิทยาลัยไม่ถูกต้อง'));
    // เรียก queryPath() เพื่อประกอบ URL พร้อมเงื่อนไขค้นหาและแบ่งหน้า แล้วเก็บผลไว้ใน path
    const path = queryPath(`/api/v1/universities/${encodeURIComponent(key)}/programs`, {
      faculty_id: options.facultyId,
      q: options.q,
      includePrograms: options.includePrograms === false ? 'false' : undefined,
    });
    // เรียก payloadData() เพื่อตรวจผลตอบกลับแล้วอ่านข้อมูลที่ต้องใช้ แล้วเก็บผลไว้ใน data
    const data = payloadData(await request(path), uiText('คณะและหลักสูตร'));
    // ถ้า Array.isArray(data.faculties) เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (!Array.isArray(data.faculties)) throw new Error(uiText('รูปแบบคณะและหลักสูตรไม่ถูกต้อง'));
    // ส่ง ออบเจ็กต์ที่รวม university, faculties กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return { university: data.university ? normalizeUniversity(data.university) : null, faculties: data.faculties.map(normalizeFaculty) };
  }

  // จัดข้อมูลมหาวิทยาลัยให้ใช้แสดงบนหน้าได้
  function normalizeUniversity(row) {
    // ค่าที่รับมา: row

    // ถ้า row เป็นค่าว่างหรือ false หรือ row.id เท่ากับ undefined หรือ row.id เท่ากับ null ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (!row || row.id === undefined || row.id === null) throw new Error(uiText('ข้อมูลมหาวิทยาลัยไม่มีรหัส'));
    // ส่ง ออบเจ็กต์ที่รวม id, name, nameEn, shortName, type, province และข้อมูลอื่นในวงเล็บปีกกา กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return {
      id: String(row.id), name: row.name_th || row.name_en || '', nameEn: row.name_en || '',
      shortName: row.short_name || '', type: row.type || '', province: row.province || '',
      description: row.description || '', logoUrl: row.logo_url || '', coverUrl: row.cover_url || '',
      websiteUrl: row.website_url || '', facultyCount: Number(row.faculty_count || 0),
      programCount: Number(row.program_count || 0), updatedAt: row.updated_at || '',
    };
  }

  // จัดข้อมูลคณะ สาขา และการรับสมัครให้เป็นรูปแบบเดียวกัน
  function normalizeFaculty(row) {
    // ค่าที่รับมา: row

    // เก็บ ออบเจ็กต์ที่รวม id, universityId, name, nameEn, description, programs ไว้ใน faculty
    const faculty = {
      id: String(row.id), universityId: String(row.university_id), name: row.name_th || row.name_en || '',
      nameEn: row.name_en || '', description: row.description || '', programs: [],
    };
    // แปลงแต่ละรายการใน Array.isArray(row.programs) ? row.programs : [] แล้วรวมเป็นรายการใหม่ แล้วเก็บไว้ใน faculty.programs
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
    // ส่งค่าใน faculty กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return faculty;
  }

  // โหลดรายชื่อมหาวิทยาลัยและคณะมาใช้ค้นหาหรือเลือก
  async function loadCatalog() {
    // เก็บ “all” ไว้ใน key
    const key = 'all';
    // ถ้า catalogPromiseByKey.has(key) เป็นจริงหรือมีค่า ให้ส่ง catalogPromiseByKey.get(key) กลับไปทันที
    if (catalogPromiseByKey.has(key)) return catalogPromiseByKey.get(key);
    // เรียก async () => { const first = await list({ page: 1, limit: 50 }); const universities = first.item() แล้วเก็บผลไว้ใน promise
    const promise = (async () => {
      // รอเรียก list() เพื่อโหลดรายชื่อมหาวิทยาลัยตามคำค้นและตัวกรอง แล้วเก็บผลไว้ใน first
      const first = await list({ page: 1, limit: 50 });
      // เก็บ คัดลอกข้อมูลบางช่วงจาก first.items โดยไม่ลบต้นฉบับ ไว้ใน universities
      const universities = first.items.slice();
      // ทำขั้นตอนในลูปซ้ำขณะที่ page ไม่เกิน Number(first.pagination.totalPages || 1)
      for (let page = 2; page <= Number(first.pagination.totalPages || 1); page += 1) {
        // รอเรียก list() เพื่อโหลดรายชื่อมหาวิทยาลัยตามคำค้นและตัวกรอง แล้วเก็บผลไว้ใน next
        const next = await list({ page, limit: 50 });
        // เพิ่ม ...next.items ต่อท้ายรายการ universities
        universities.push(...next.items);
      }
      // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน faculties
      const faculties = [];
      // เก็บ 0 ไว้ใน cursor
      let cursor = 0;
      // เรียก Array.from() โดยส่ง { length: Math.min(4, universities.length) }, async () => { while (cursor < universities.length) { const university = universities[cursor++]; แล้วเก็บผลไว้ใน workers
      const workers = Array.from({ length: Math.min(4, universities.length) }, async () => {
        // ทำขั้นตอนในลูปซ้ำขณะที่ cursor น้อยกว่า universities.length
        while (cursor < universities.length) {
          // เก็บ ค่า universities[cursor++] ไว้ใน university
          const university = universities[cursor++];
          // รอเรียก programs() เพื่อโหลดคณะและหลักสูตรของมหาวิทยาลัย แล้วเก็บผลไว้ใน result
          const result = await programs(university.id, { includePrograms: false });
          // ทำคำสั่งด้านในทีละรายการของ result.faculties
          result.faculties.forEach((faculty) => faculties.push({ ...faculty, university }));
        }
      });
      // รอชุดงานใน Promise ให้ทำงานครบก่อนทำต่อ ก่อนทำคำสั่งถัดไป
      await Promise.all(workers);
      // ส่ง ออบเจ็กต์ที่รวม universities, faculties กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return { universities, faculties };
    })();
    // เรียก catalogPromiseByKey.set() โดยส่ง key, promise
    catalogPromiseByKey.set(key, promise);
    // รับกรณีงานก่อนหน้าผิดพลาดแล้วจัดการตามคำสั่งด้านใน
    promise.catch(() => catalogPromiseByKey.delete(key));
    // ส่งค่าใน promise กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return promise;
  }

  // เรียก Object.freeze() โดยส่ง { list, get, programs, loadCatalog } แล้วเก็บผลไว้ใน window.UniGoUniversityApi
  window.UniGoUniversityApi = Object.freeze({ list, get, programs, loadCatalog });
}());
