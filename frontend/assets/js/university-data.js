// ข้อมูลชุดเล็กสำหรับสาธิตการค้นหา ไม่ใช่ฐานข้อมูลมหาวิทยาลัยหรือเกณฑ์ TCAS ครบถ้วน
(function () {
  const facultyGroups = [
    {
      id: 'engineering-group',
      name: 'วิศวกรรมศาสตร์',
      aliases: ['engineering', 'คณะวิศวกรรมศาสตร์'],
      isDemoGrouping: true,
    },
  ];

  const subjectGroups = [
    {
      id: 'computer-engineering-group',
      name: 'วิศวกรรมคอมพิวเตอร์',
      nameEn: 'Computer Engineering',
      facultyGroupId: 'engineering-group',
      isDemoGrouping: true,
    },
    {
      id: 'computer-engineering-digital-group',
      name: 'วิศวกรรมคอมพิวเตอร์และเทคโนโลยีดิจิทัล',
      nameEn: 'Computer Engineering and Digital Technology',
      facultyGroupId: 'engineering-group',
      isDemoGrouping: true,
    },
  ];

  const universities = [
    {
      id: 'chulalongkorn',
      name: 'จุฬาลงกรณ์มหาวิทยาลัย',
      nameEn: 'Chulalongkorn University',
      aliases: ['จุฬาฯ', 'CU'],
      province: 'กรุงเทพมหานคร',
      campuses: ['ปทุมวัน'],
      description: null,
      officialUrl: 'https://www.chula.ac.th/',
      updatedAt: null,
    },
    {
      id: 'thammasat',
      name: 'มหาวิทยาลัยธรรมศาสตร์',
      nameEn: 'Thammasat University',
      aliases: ['มธ.', 'TU'],
      province: 'กรุงเทพมหานคร / ปทุมธานี',
      campuses: ['ท่าพระจันทร์', 'ศูนย์รังสิต'],
      description: null,
      officialUrl: 'https://tu.ac.th/',
      updatedAt: null,
    },
    {
      id: 'kasetsart',
      name: 'มหาวิทยาลัยเกษตรศาสตร์',
      nameEn: 'Kasetsart University',
      aliases: ['มก.', 'KU'],
      province: 'กรุงเทพมหานคร',
      campuses: ['บางเขน'],
      description: null,
      officialUrl: 'https://www.ku.ac.th/',
      updatedAt: null,
    },
    {
      id: 'chiang-mai',
      name: 'มหาวิทยาลัยเชียงใหม่',
      nameEn: 'Chiang Mai University',
      aliases: ['มช.', 'CMU'],
      province: 'เชียงใหม่',
      campuses: null,
      description: null,
      officialUrl: 'https://www.cmu.ac.th/',
      updatedAt: null,
    },
  ];

  const faculties = [
    { id: 'chula-engineering', universityId: 'chulalongkorn', name: 'คณะวิศวกรรมศาสตร์', facultyGroupId: 'engineering-group' },
    { id: 'tu-engineering', universityId: 'thammasat', name: 'คณะวิศวกรรมศาสตร์', facultyGroupId: 'engineering-group' },
    { id: 'ku-engineering', universityId: 'kasetsart', name: 'คณะวิศวกรรมศาสตร์', facultyGroupId: 'engineering-group' },
    { id: 'cmu-engineering', universityId: 'chiang-mai', name: 'คณะวิศวกรรมศาสตร์', facultyGroupId: 'engineering-group' },
  ];

  const programs = [
    {
      id: 'chula-computer-engineering',
      facultyId: 'chula-engineering',
      subjectGroupId: 'computer-engineering-group',
      name: 'วิศวกรรมคอมพิวเตอร์',
      nameEn: 'Computer Engineering',
      degree: 'วิศวกรรมศาสตรบัณฑิต (วศ.บ.)',
      campus: 'ปทุมวัน',
      description: null,
      admissions: [],
      officialUrl: 'https://www.cp.eng.chula.ac.th/academic/undergrad/cp',
      updatedAt: null,
    },
    {
      id: 'chula-computer-engineering-digital',
      facultyId: 'chula-engineering',
      subjectGroupId: 'computer-engineering-digital-group',
      name: 'วิศวกรรมคอมพิวเตอร์และเทคโนโลยีดิจิทัล',
      nameEn: 'Computer Engineering and Digital Technology',
      degree: null,
      campus: null,
      description: null,
      admissions: [],
      officialUrl: 'https://www.eng.chula.ac.th/th/academics/bachelor',
      updatedAt: null,
    },
    {
      id: 'tu-computer-engineering',
      facultyId: 'tu-engineering',
      subjectGroupId: 'computer-engineering-group',
      name: 'วิศวกรรมคอมพิวเตอร์',
      nameEn: 'Computer Engineering',
      degree: 'วิศวกรรมศาสตรบัณฑิต',
      campus: 'ศูนย์รังสิต',
      description: null,
      admissions: [],
      officialUrl: 'https://engr.tu.ac.th/acrd/course_bachelor/department/service/programme',
      updatedAt: null,
    },
    {
      id: 'ku-computer-engineering',
      facultyId: 'ku-engineering',
      subjectGroupId: 'computer-engineering-group',
      name: 'วิศวกรรมคอมพิวเตอร์',
      nameEn: 'Computer Engineering',
      degree: null,
      campus: 'บางเขน',
      description: null,
      admissions: [],
      officialUrl: 'https://registrar.ku.ac.th/cur/all/eng',
      updatedAt: null,
    },
    {
      id: 'cmu-computer-engineering',
      facultyId: 'cmu-engineering',
      subjectGroupId: 'computer-engineering-group',
      name: 'วิศวกรรมคอมพิวเตอร์',
      nameEn: 'Computer Engineering',
      degree: 'วิศวกรรมศาสตรบัณฑิต (วิศวกรรมคอมพิวเตอร์)',
      campus: null,
      description: null,
      admissions: [],
      officialUrl: 'https://reg.eng.cmu.ac.th/reg_curriculum/uploads/2569/7.CPE-2568_2569.pdf',
      updatedAt: null,
    },
  ];

  window.UniGoUniversityData = {
    universities,
    facultyGroups,
    faculties,
    subjectGroups,
    programs,
    demoNotice: 'ข้อมูลนี้เป็นชุดตัวอย่างขนาดเล็ก ไม่ใช่ฐานข้อมูลครบทุกแห่ง กลุ่มคณะและสาขาจัดไว้เพื่อสาธิตการค้นหา ไม่ได้ยืนยันว่าหลักสูตรเทียบเท่ากัน ข้อมูลรับสมัครโปรดตรวจประกาศทางการ',
  };
}());
