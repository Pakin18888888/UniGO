// เปิดฐานข้อมูลในเบราว์เซอร์และเก็บรายการกับไฟล์ภาพไว้ด้วยกันใน IndexedDB
(function () {
  const DB_NAME = 'unigo-portfolio-local';
  const DB_VERSION = 1;
  let databasePromise;

  // เปิดฐานข้อมูลครั้งแรกและสร้างที่เก็บพอร์ตพร้อมดัชนีสำหรับเรียงและกรอง
  function openDatabase() {
    if (databasePromise) return databasePromise;
    databasePromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains('portfolios')) {
          const store = db.createObjectStore('portfolios', { keyPath: 'id' });
          store.createIndex('createdAt', 'createdAt');
          store.createIndex('universityId', 'universityId');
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
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const request = db.transaction('portfolios', 'readonly').objectStore('portfolios').getAll();
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error || new Error('อ่านข้อมูลพอร์ตไม่สำเร็จ'));
    });
  }

  // บันทึกข้อมูลพอร์ตและ Blob ของรูปทั้งหมดใน transaction เดียว
  async function save(portfolio) {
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
