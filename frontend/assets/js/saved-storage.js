// เก็บรายการที่กดบันทึกไว้ในเบราว์เซอร์เครื่องนี้ จนกว่าจะเชื่อมระบบบัญชี
(function () {
  let databasePromise;

  // เปิด IndexedDB และสร้างที่เก็บรายการบันทึกครั้งแรก
  function openDatabase() {
    if (databasePromise) return databasePromise;
    databasePromise = new Promise((resolve, reject) => {
      const request = indexedDB.open("unigo-saved-local", 1);
      request.onupgradeneeded = () => request.result.createObjectStore("items", { keyPath: "key" });
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    }).catch((error) => {
      databasePromise = null;
      throw error;
    });
    return databasePromise;
  }

  // อ่านรายการที่บันทึกทั้งหมด
  async function getAll() {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const request = db.transaction("items", "readonly").objectStore("items").getAll();
      request.onsuccess = () => resolve(request.result.filter((item) => !item.demo && !String(item.id).startsWith('demo-')).sort((a, b) => b.savedAt - a.savedAt));
      request.onerror = () => reject(request.error);
    });
  }

  // ตรวจว่ารายการนี้ถูกบันทึกอยู่หรือไม่
  async function has(type, id) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const request = db.transaction("items", "readonly").objectStore("items").get(`${type}:${id}`);
      request.onsuccess = () => resolve(Boolean(request.result && !request.result.demo && !String(request.result.id).startsWith('demo-')));
      request.onerror = () => reject(request.error);
    });
  }

  // เก็บข้อมูลที่บันทึก เพื่อเชื่อมกับรายการบันทึกในหน้าโปรไฟล์เมื่อรวมงาน
  async function save(item) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction("items", "readwrite");
      transaction.objectStore("items").put({ ...item, key: `${item.type}:${item.id}`, savedAt: Date.now() });
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
  }

  // ยกเลิกการบันทึกรายการตามประเภทและ id
  async function remove(type, id) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction("items", "readwrite");
      transaction.objectStore("items").delete(`${type}:${id}`);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
  }

  window.UniGoSaved = { getAll, has, save, remove };
}());
