// สารบัญฟังก์ชันในไฟล์นี้
// เหตุการณ์และการเปิดปิดหน้าต่าง
//   openDatabase
// อ่านข้อมูลและเรียก API
//   getAll
// ตรวจข้อมูลและสิทธิ์
//   has
// บันทึกและเปลี่ยนข้อมูล
//   save, remove

// เก็บรายการที่กดบันทึกไว้ในเบราว์เซอร์เครื่องนี้ จนกว่าจะเชื่อมระบบบัญชี
(function () {
  // เตรียมตัวแปร databasePromise ไว้รับค่าภายหลัง
  let databasePromise;

  // เปิด IndexedDB และสร้างที่เก็บรายการบันทึกครั้งแรก
  function openDatabase() {
    // ถ้า databasePromise เป็นจริงหรือมีค่า ให้ส่ง databasePromise กลับไปทันที
    if (databasePromise) return databasePromise;
    // เรียก new Promise((resolve, reject) => { const request = indexedDB.open("unigo-saved-local", 1); // ส.catch() โดยส่ง (error) => { databasePromise = null; throw error; } แล้วเก็บผลไว้ใน databasePromise
    databasePromise = new Promise((resolve, reject) => {
      // เรียก indexedDB.open() โดยส่ง “unigo-saved-local”, 1 แล้วเก็บผลไว้ใน request
      const request = indexedDB.open("unigo-saved-local", 1);
      // สร้างตารางในเบราว์เซอร์เมื่อเปิดใช้หรืออัปเกรดฐานข้อมูล
      request.onupgradeneeded = () => request.result.createObjectStore("items", { keyPath: "key" });
      // ส่งผลลัพธ์ต่อเมื่ออ่านหรือเปิดฐานข้อมูลสำเร็จ
      request.onsuccess = () => resolve(request.result);
      // ส่งข้อผิดพลาดกลับเมื่อทำรายการไม่สำเร็จ
      request.onerror = () => reject(request.error);
    }).catch((error) => {
      // เก็บ null ไว้ใน databasePromise
      databasePromise = null;
      // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
      throw error;
    });
    // ส่งค่าใน databasePromise กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return databasePromise;
  }

  // อ่านรายการที่บันทึกทั้งหมด
  async function getAll() {
    // รอเรียก openDatabase() เพื่อเปิด IndexedDB และสร้างที่เก็บรายการบันทึกครั้งแรก แล้วเก็บผลไว้ใน db
    const db = await openDatabase();
    // ส่ง เริ่มงานที่ต้องรอผล แล้วแจ้งสำเร็จด้วย resolve หรือผิดพลาดด้วย reject กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return new Promise((resolve, reject) => {
      // เรียก db.transaction("items", "readonly").objectStore("items").getAll() เพื่ออ่านรายการที่บันทึกทั้งหมด แล้วเก็บผลไว้ใน request
      const request = db.transaction("items", "readonly").objectStore("items").getAll();
      // ส่งผลลัพธ์ต่อเมื่ออ่านหรือเปิดฐานข้อมูลสำเร็จ
      request.onsuccess = () => resolve(window.UniGoProfileStore.getSavedItems().map((entry) => {
        // หาตัวแรกใน request.result ที่ตรงกับเงื่อนไข แล้วเก็บไว้ใน snapshot
        const snapshot = request.result.find((item) => item.id === entry.itemId && item.type === entry.type && item.userId === entry.userId);
        // ส่ง ออบเจ็กต์ที่รวม id, type, savedAt กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return { ...snapshot, id: entry.itemId, type: entry.type, savedAt: Date.parse(entry.savedAt) };
      }));
      // ส่งข้อผิดพลาดกลับเมื่อทำรายการไม่สำเร็จ
      request.onerror = () => reject(request.error);
    });
  }

  // ตรวจว่ารายการนี้ถูกบันทึกอยู่หรือไม่
  async function has(type, id) {
    // ค่าที่รับมา: type = ชนิดของรายการ / id = รหัสรายการ

    // ส่ง เรียก window.UniGoProfileStore.hasSavedItem() โดยส่ง type, id กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return window.UniGoProfileStore.hasSavedItem(type, id);
  }

  // เก็บข้อมูลที่บันทึก เพื่อเชื่อมกับรายการบันทึกในหน้าโปรไฟล์เมื่อรวมงาน
  async function save(item) {
    // ค่าที่รับมา: item

    // เก็บ ค่า window.UniGoProfileStore.currentUserId ไว้ใน ownerId
    const ownerId = window.UniGoProfileStore.currentUserId;
    // ถ้า ownerId เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (!ownerId) throw new Error('กรุณายืนยันบัญชีก่อนบันทึกรายการ');
    // รอเรียก openDatabase() เพื่อเปิด IndexedDB และสร้างที่เก็บรายการบันทึกครั้งแรก แล้วเก็บผลไว้ใน db
    const db = await openDatabase();
    // ส่ง เริ่มงานที่ต้องรอผล แล้วแจ้งสำเร็จด้วย resolve หรือผิดพลาดด้วย reject กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return new Promise((resolve, reject) => {
      // เรียก db.transaction() โดยส่ง “items”, “readwrite” แล้วเก็บผลไว้ใน transaction
      const transaction = db.transaction("items", "readwrite");
      // เรียก transaction.objectStore("items").put() โดยส่ง { ...item, userId: ownerId, key: `${ownerId}:${item.type}:${item.id}`, savedAt: Date.now() }
      transaction.objectStore("items").put({ ...item, userId: ownerId, key: `${ownerId}:${item.type}:${item.id}`, savedAt: Date.now() });
      // ส่งผลสำเร็จเมื่อบันทึกข้อมูลครบแล้ว
      transaction.oncomplete = () => {
        // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
        try {
          // ถ้า window.UniGoProfileStore.hasSavedItem(item.type, item.id) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
          if (!window.UniGoProfileStore.hasSavedItem(item.type, item.id)) window.UniGoProfileStore.toggleSavedItem(item.type, item.id);
          // เรียก resolve()
          resolve();
        } catch (error) { reject(error); }
      };
      // ส่งข้อผิดพลาดกลับเมื่อทำรายการไม่สำเร็จ
      transaction.onerror = () => reject(transaction.error);
    });
  }

  // ยกเลิกการบันทึกรายการตามประเภทและ id
  async function remove(type, id) {
    // ค่าที่รับมา: type = ชนิดของรายการ / id = รหัสรายการ

    // เก็บ ค่า window.UniGoProfileStore.currentUserId ไว้ใน ownerId
    const ownerId = window.UniGoProfileStore.currentUserId;
    // ถ้า ownerId เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (!ownerId) throw new Error('กรุณายืนยันบัญชีก่อนแก้ไขรายการที่บันทึก');
    // รอเรียก openDatabase() เพื่อเปิด IndexedDB และสร้างที่เก็บรายการบันทึกครั้งแรก แล้วเก็บผลไว้ใน db
    const db = await openDatabase();
    // ส่ง เริ่มงานที่ต้องรอผล แล้วแจ้งสำเร็จด้วย resolve หรือผิดพลาดด้วย reject กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return new Promise((resolve, reject) => {
      // เรียก db.transaction() โดยส่ง “items”, “readwrite” แล้วเก็บผลไว้ใน transaction
      const transaction = db.transaction("items", "readwrite");
      // เรียก transaction.objectStore("items").delete() โดยส่ง `${ownerId}:${type}:${id}`
      transaction.objectStore("items").delete(`${ownerId}:${type}:${id}`);
      // ส่งผลสำเร็จเมื่อบันทึกข้อมูลครบแล้ว
      transaction.oncomplete = () => {
        // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
        try { window.UniGoProfileStore.removeSavedItem(type, id); resolve(); }
        catch (error) { reject(error); }
      };
      // ส่งข้อผิดพลาดกลับเมื่อทำรายการไม่สำเร็จ
      transaction.onerror = () => reject(transaction.error);
    });
  }

  // เก็บ ออบเจ็กต์ที่รวม getAll, has, save, remove ไว้ใน window.UniGoSaved
  window.UniGoSaved = { getAll, has, save, remove };
}());
