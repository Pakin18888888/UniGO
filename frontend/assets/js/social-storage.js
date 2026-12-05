// เก็บโพสต์ที่กดเผยแพร่ในเบราว์เซอร์ เพื่อเปิดจากผลค้นหาข้ามหน้าได้
window.UniGoPostStorage = (function () {
  let database;
  function open() {
    if (!database) database = new Promise((resolve, reject) => {
      const request = indexedDB.open('unigo-posts-local', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('posts', { keyPath: 'id' });
      request.onsuccess = () => resolve(request.result.filter((post) => !post.demo && !String(post.id).startsWith('demo-')));
      request.onerror = () => reject(request.error);
    });
    return database;
  }
  async function getAll() {
    const db = await open();
    return new Promise((resolve, reject) => {
      const request = db.transaction('posts').objectStore('posts').getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }
  async function save(post) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction('posts', 'readwrite');
      transaction.objectStore('posts').put(post);
      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  }
  // ลบโพสต์จาก IndexedDB ให้เสร็จก่อนนำการ์ดออกจากหน้า
  async function remove(id) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction('posts', 'readwrite');
      transaction.objectStore('posts').delete(id);
      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  }
  return { getAll, save, remove };
}());
