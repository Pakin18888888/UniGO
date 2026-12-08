// โหลดป๊อปอัปตั้งค่าชุดเดียวกันบนหน้าปัจจุบันเมื่อเริ่มใช้งาน
(function () {
  // เก็บ ค่า document.currentScript.src ไว้ใน scriptUrl
  const scriptUrl = document.currentScript.src;
  // เก็บ null ไว้ใน loading
  let loading = null;

  // โหลดไฟล์สคริปต์แล้วรอให้พร้อมก่อนทำต่อ
  function loadScript(name) {
    // ค่าที่รับมา: name = ชื่อที่ใช้ระบุรายการ

    // ส่ง เริ่มงานที่ต้องรอผล แล้วแจ้งสำเร็จด้วย resolve หรือผิดพลาดด้วย reject กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return new Promise((resolve, reject) => {
      // สร้างแท็ก “script” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน script
      const script = document.createElement('script');
      // กำหนดลิงก์ของ script เป็น ค่า new URL(name, scriptUrl).href
      script.src = new URL(name, scriptUrl).href;
      // กำหนดฟังก์ชันที่จะทำเมื่อเกิดเหตุการณ์ onload ของ script
      script.onload = resolve;
      // ส่งข้อผิดพลาดกลับเมื่อทำรายการไม่สำเร็จ
      script.onerror = () => { script.remove(); reject(new Error('โหลดการตั้งค่าไม่สำเร็จ')); };
      // เพิ่ม script ลงใน document.head
      document.head.append(script);
    });
  }

  // โหลดรูปแบบหน้าตั้งค่าเมื่อหน้านี้ยังไม่มี
  function loadStyles() {
    // เก็บ ค่า new URL('../css/peak-pages.css', scriptUrl).href ไว้ใน href
    const href = new URL('../css/peak-pages.css', scriptUrl).href;
    // ถ้า [...document.styleSheets].some(sheet => sheet.href === href) เป็นจริงหรือมีค่า ให้ส่ง Promise.resolve() กลับไปทันที
    if ([...document.styleSheets].some(sheet => sheet.href === href)) return Promise.resolve();
    // ส่ง เริ่มงานที่ต้องรอผล แล้วแจ้งสำเร็จด้วย resolve หรือผิดพลาดด้วย reject กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return new Promise((resolve, reject) => {
      // สร้างแท็ก “link” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน link
      const link = document.createElement('link');
      // เก็บ “stylesheet” ไว้ใน link.rel
      link.rel = 'stylesheet';
      // กำหนดลิงก์ของ link เป็น ค่าใน href
      link.href = href;
      // กำหนดฟังก์ชันที่จะทำเมื่อเกิดเหตุการณ์ onload ของ link
      link.onload = resolve;
      // ส่งข้อผิดพลาดกลับเมื่อทำรายการไม่สำเร็จ
      link.onerror = () => { link.remove(); reject(new Error('โหลดหน้าตาการตั้งค่าไม่สำเร็จ')); };
      // หาส่วนของหน้าเว็บที่ตรงกับ “link[href$="user-theme.css"]” จาก document แล้วเก็บไว้ใน theme
      const theme = document.querySelector('link[href$="user-theme.css"]');
      // เรียก document.head.insertBefore() โดยส่ง link, theme
      document.head.insertBefore(link, theme);
    });
  }

  // โหลดหน้าตาและสคริปต์ตั้งค่าเพียงครั้งเดียวต่อหน้า
  async function load() {
    // ใช้ Promise ร่วมกันเมื่อกดเปิดติดกัน เพื่อไม่เพิ่มหน้าต่างหรือผูกเหตุการณ์ซ้ำ

    if (window.UniGoProfileSettings) return;
    // ถ้า loading เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!loading) {
      // เรียก (async () => { const [response] = await Promise.all([ fetch(new URL('../templates/account-dialo.catch() โดยส่ง error => { loading = null; throw error; } แล้วเก็บผลไว้ใน loading
      loading = (async () => {
        // รอรอชุดงานใน Promise ให้ทำงานครบก่อนทำต่อ แล้วเก็บผลไว้ใน [response]
        const [response] = await Promise.all([
          fetch(new URL('../templates/account-dialogs.html', scriptUrl)), loadStyles()
        ]);
        // ถ้า response.ok เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
        if (!response.ok) throw new Error('โหลดการตั้งค่าไม่สำเร็จ');
        // สร้างแท็ก “template” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน template
        const template = document.createElement('template');
        // ใส่โครงสร้าง HTML ที่เตรียมไว้ลงใน template
        template.innerHTML = await response.text();
        // เพิ่ม template.content ลงใน document.body
        document.body.append(template.content);
        // เรียก loadScript() เพื่อโหลดไฟล์สคริปต์แล้วรอให้พร้อมก่อนทำต่อ ก่อนทำคำสั่งถัดไป
        await loadScript('settings.js');
        // เรียก loadScript() เพื่อโหลดไฟล์สคริปต์แล้วรอให้พร้อมก่อนทำต่อ ก่อนทำคำสั่งถัดไป
        await loadScript('account-actions.js');
        // เรียก loadScript() เพื่อโหลดไฟล์สคริปต์แล้วรอให้พร้อมก่อนทำต่อ ก่อนทำคำสั่งถัดไป
        await loadScript('account-security.js');
      })().catch(error => { loading = null; throw error; });
    }
    // ค่าใน loading ก่อนทำคำสั่งถัดไป
    await loading;
  }

  // เก็บ ออบเจ็กต์ที่รวม load ไว้ใน window.UniGoSettingsShell
  window.UniGoSettingsShell = { load };
  // ถ้า new URL(window.location.href).searchParams.get('action') เท่ากับ “settings” ให้ทำคำสั่งในเงื่อนไขนี้
  if (new URL(window.location.href).searchParams.get('action') === 'settings') {
    // เมื่อหน้าเว็บโหลดโครงสร้างเสร็จที่ document ให้ทำคำสั่งในฟังก์ชันด้านใน
    document.addEventListener('DOMContentLoaded', () => load().catch(error => window.alert(error.message)), { once: true });
  }
}());
