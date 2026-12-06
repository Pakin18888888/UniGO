// มหาวิทยาลัยและคณะใช้ตัวเลือกเดียวกับหน้าแชร์พอร์ต สาขาอ้างอิงแหล่งทางการ
(function () {
  const portfolio = window.UniGoPortfolio;
  const universities = portfolio.options.universities.map((university) => ({
    ...university, ...window.UniGoUniversityMetadata[university.id], updatedAt: '2026-12-06',
  }));
  const facultyGroups = portfolio.options.faculties.map((faculty) => ({
    ...faculty, aliases: ['คณะ' + faculty.name],
  }));
  const faculties = universities.flatMap((university) => portfolio.getFaculties(university.id).map((faculty) => ({
    id: `${university.id}--${faculty.id.replace(/\s+/g, '-')}`,
    universityId: university.id, name: faculty.name, facultyGroupId: faculty.id,
  })));
  const subjectGroups = [];
  const programs = [];

  // ผูกสาขากับชื่อคณะและมหาวิทยาลัยให้ตรงกัน ไม่คัดลอกสาขาข้ามมหาวิทยาลัย
  const records = window.UniGoUniversityPrograms.flatMap(({ programs, ...source }) =>
    programs.map((name) => ({ ...source, name })));
  records.forEach((record) => {
    const faculty = faculties.find((item) => item.universityId === record.universityId && item.name === record.facultyName);
    if (!faculty) throw new Error(`ไม่พบคณะของสาขา ${record.name}: ${record.universityId} / ${record.facultyName}`);
    const subjectId = `${faculty.facultyGroupId}--${record.name.replace(/\s+/g, '-')}`;
    if (!subjectGroups.some((item) => item.id === subjectId)) {
      subjectGroups.push({ id: subjectId, name: record.name, nameEn: record.nameEn || '', facultyGroupId: faculty.facultyGroupId });
    }
    programs.push({
      ...record,
      id: `${faculty.id}--${record.name.replace(/\s+/g, '-')}`,
      facultyId: faculty.id, subjectGroupId: subjectId,
      nameEn: record.nameEn || '', degree: record.degree || null, campus: record.campus || null,
      description: null, admissions: [], updatedAt: record.checkedAt,
    });
  });
  window.UniGoUniversityData = { universities, facultyGroups, faculties, subjectGroups, programs };
}());
