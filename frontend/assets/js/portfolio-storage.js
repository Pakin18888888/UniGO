// เปิดฐานข้อมูลในเบราว์เซอร์และเก็บรายการกับไฟล์ภาพไว้ด้วยกันใน IndexedDB
(function () {
  const DB_NAME = 'unigo-portfolio-local';
  const DB_VERSION = 2;
  // ล้างพอร์ตเก่าตามคำขอของแจนครั้งเดียวตอนอัปเกรดฐานข้อมูล
  // กำหนดเวลาตายตัวเพื่อไม่ลบพอร์ตที่ผู้ใช้อัปใหม่หลังคำขอนี้
  const RESET_BEFORE = Date.parse('2026-12-05T20:55:39Z');
  let databasePromise;

  // เปิดฐานข้อมูลครั้งแรกและสร้างที่เก็บพอร์ตพร้อมดัชนีสำหรับเรียงและกรอง
  function openDatabase() {
    if (databasePromise) return databasePromise;
    databasePromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = (event) => {
        const db = request.result;
        if (!db.objectStoreNames.contains('portfolios')) {
          const store = db.createObjectStore('portfolios', { keyPath: 'id' });
          store.createIndex('createdAt', 'createdAt');
          store.createIndex('universityId', 'universityId');
        } else if (event.oldVersion < 2) {
          const cursorRequest = request.transaction.objectStore('portfolios').openCursor();
          cursorRequest.onsuccess = () => {
            const cursor = cursorRequest.result;
            if (!cursor) return;
            const portfolio = cursor.value;
            const isOldUpload = window.UniGoPortfolio.isOwnPortfolio(portfolio)
              && Date.parse(portfolio.createdAt) <= RESET_BEFORE;
            if (portfolio.demo || String(portfolio.id).startsWith('demo-') || isOldUpload) cursor.delete();
            cursor.continue();
          };
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        // ปิดฐานข้อมูลเก่าเมื่อแท็บอื่นต้องเปลี่ยนเวอร์ชัน
        db.onversionchange = () => { db.close(); databasePromise = null; };
        resolve(db);
      };
      request.onerror = () => reject(request.error || new Error('เปิดฐานข้อมูลไม่สำเร็จ'));
      request.onblocked = () => reject(new Error('ฐานข้อมูลถูกเปิดค้างในแท็บอื่น กรุณาปิดแท็บนั้นแล้วลองอีกครั้ง'));
    });
    // หากเปิดไม่สำเร็จ ครั้งถัดไปต้องลองเปิดใหม่ได้
    databasePromise = databasePromise.catch((error) => {
      databasePromise = null;
      throw error;
    });
    return databasePromise;
  }

  // อ่านพอร์ตทั้งหมดจากเครื่องนี้ โดยให้หน้าฟีดจัดลำดับตามเวลาที่แชร์
  async function getAll() {
    if (window.UniGoContentBackend?.portfolios) {
      const portfolios = await window.UniGoContentBackend.portfolios.getAll();
      if (!Array.isArray(portfolios)) throw new Error('รูปแบบข้อมูลพอร์ตไม่ถูกต้อง');
      return portfolios;
    }
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const request = db.transaction('portfolios', 'readonly').objectStore('portfolios').getAll();
      request.onsuccess = () => resolve((request.result || []).filter((portfolio) => !portfolio.demo && !String(portfolio.id).startsWith('demo-')));
      request.onerror = () => reject(request.error || new Error('อ่านข้อมูลพอร์ตไม่สำเร็จ'));
    });
  }

  // บันทึกข้อมูลพอร์ตและ Blob ของรูปทั้งหมดใน transaction เดียว
  async function save(portfolio) {
    if (window.UniGoContentBackend?.portfolios) return window.UniGoContentBackend.portfolios.save(portfolio);
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction('portfolios', 'readwrite');
      transaction.objectStore('portfolios').put(portfolio);
      transaction.oncomplete = () => resolve(portfolio);
      transaction.onerror = () => reject(transaction.error || new Error('บันทึกพอร์ตไม่สำเร็จ'));
      transaction.onabort = () => reject(transaction.error || new Error('บันทึกพอร์ตไม่สำเร็จ'));
    });
  }

  // ลบข้อมูลพอร์ตพร้อมไฟล์ภาพที่อยู่ใน record เดียวกัน
  async function remove(id) {
    if (window.UniGoContentBackend?.portfolios) return window.UniGoContentBackend.portfolios.remove(id);
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction('portfolios', 'readwrite');
      transaction.objectStore('portfolios').delete(id);
      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  }
  window.UniGoPortfolio.storage = { getAll, save, remove };
}());
