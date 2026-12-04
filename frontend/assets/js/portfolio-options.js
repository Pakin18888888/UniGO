// เก็บตัวเลือกและเส้นทางตรากลาง เพื่อให้ตัวกรองกับฟอร์มใช้ข้อมูลชุดเดียวกัน
(function () {
  window.UniGoPortfolio = window.UniGoPortfolio || {};
  // เปลี่ยนเป็นข้อมูลผู้ใช้ที่เข้าสู่ระบบเมื่อเชื่อม Backend
  window.UniGoPortfolio.currentUser = { displayName: 'คุณ', role: '' };
  // เติมตัวเลือกจากข้อมูลกลางให้ dropdown ของทั้งฟีดและฟอร์มแชร์
  window.UniGoPortfolio.fillSelect = function (select, items, placeholder) {
    select.replaceChildren(new Option(placeholder, ''));
    items.forEach((item) => select.add(new Option(item.name, item.id)));
  };

  window.UniGoPortfolio.options = {
    universities: [
      { id: 'chulalongkorn', name: 'จุฬาลงกรณ์', logo: 'assets/images/universities/chulalongkorn.svg', initials: 'จฬ' },
      { id: 'mahidol', name: 'มหิดล', logo: 'assets/images/universities/mahidol.svg', initials: 'ม' },
      { id: 'chiang-mai', name: 'เชียงใหม่', logo: 'assets/images/universities/chiang-mai.svg', initials: 'ชม' },
      { id: 'thammasat', name: 'ธรรมศาสตร์', logo: 'assets/images/universities/thammasat.svg', initials: 'มธ' },
      { id: 'kasetsart', name: 'เกษตรศาสตร์', logo: 'assets/images/universities/kasetsart.svg', initials: 'มก' },
      { id: 'prince-of-songkla', name: 'สงขลานครินทร์', logo: 'assets/images/universities/prince-of-songkla.svg', initials: 'มอ' },
      { id: 'khon-kaen', name: 'ขอนแก่น', logo: 'assets/images/universities/khon-kaen.svg', initials: 'มข' },
      { id: 'kmutt', name: 'เทคโนโลยีพระจอมเกล้าธนบุรี', logo: 'assets/images/universities/kmutt.svg', initials: 'มจธ' },
      { id: 'kmitl', name: 'พระจอมเกล้าเจ้าคุณทหารลาดกระบัง', logo: 'assets/images/universities/kmitl.svg', initials: 'สจล' },
      { id: 'kmutnb', name: 'เทคโนโลยีพระจอมเกล้าพระนครเหนือ', logo: 'assets/images/universities/kmutnb.svg', initials: 'มจพ' }
    ],
    faculties: [
      { id: 'engineering', name: 'วิศวกรรมศาสตร์' },
      { id: 'architecture', name: 'สถาปัตยกรรมศาสตร์' },
      { id: 'medicine', name: 'แพทยศาสตร์' },
      { id: 'dentistry', name: 'ทันตแพทยศาสตร์' },
      { id: 'pharmacy', name: 'เภสัชศาสตร์' },
      { id: 'science', name: 'วิทยาศาสตร์' },
      { id: 'business', name: 'บริหารธุรกิจ' },
      { id: 'law', name: 'นิติศาสตร์' },
      { id: 'communication-arts', name: 'นิเทศศาสตร์' },
      { id: 'fine-arts', name: 'ศิลปกรรมศาสตร์' }
    ]
  };
}());
