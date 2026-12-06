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
      request.onsuccess = () => resolve(window.UniGoProfileStore.getSavedItems().map((entry) => {
        const snapshot = request.result.find((item) => item.id === entry.itemId && item.type === entry.type && item.userId === entry.userId);
        return { ...snapshot, id: entry.itemId, type: entry.type, savedAt: Date.parse(entry.savedAt) };
      }));
      request.onerror = () => reject(request.error);
    });
  }

  // ตรวจว่ารายการนี้ถูกบันทึกอยู่หรือไม่
  async function has(type, id) {
    return window.UniGoProfileStore.hasSavedItem(type, id);
  }

  // เก็บข้อมูลที่บันทึก เพื่อเชื่อมกับรายการบันทึกในหน้าโปรไฟล์เมื่อรวมงาน
  async function save(item) {
    const ownerId = window.UniGoProfileStore.currentUserId;
    if (!ownerId) throw new Error('กรุณายืนยันบัญชีก่อนบันทึกรายการ');
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction("items", "readwrite");
      transaction.objectStore("items").put({ ...item, userId: ownerId, key: `${ownerId}:${item.type}:${item.id}`, savedAt: Date.now() });
      transaction.oncomplete = () => {
        try {
          if (!window.UniGoProfileStore.hasSavedItem(item.type, item.id)) window.UniGoProfileStore.toggleSavedItem(item.type, item.id);
          resolve();
        } catch (error) { reject(error); }
      };
      transaction.onerror = () => reject(transaction.error);
    });
  }

  // ยกเลิกการบันทึกรายการตามประเภทและ id
  async function remove(type, id) {
    const ownerId = window.UniGoProfileStore.currentUserId;
    if (!ownerId) throw new Error('กรุณายืนยันบัญชีก่อนแก้ไขรายการที่บันทึก');
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction("items", "readwrite");
      transaction.objectStore("items").delete(`${ownerId}:${type}:${id}`);
      transaction.oncomplete = () => {
        try { window.UniGoProfileStore.removeSavedItem(type, id); resolve(); }
        catch (error) { reject(error); }
      };
      transaction.onerror = () => reject(transaction.error);
    });
  }

  window.UniGoSaved = { getAll, has, save, remove };
}());
