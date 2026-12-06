// เก็บโพสต์ที่กดเผยแพร่ในเบราว์เซอร์ เพื่อเปิดจากผลค้นหาข้ามหน้าได้
window.UniGoPostStorage = (function () {
  let database;
  function open() {
    if (!database) database = new Promise((resolve, reject) => {
      const request = indexedDB.open('unigo-posts-local', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('posts', { keyPath: 'id' });
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => { database = null; reject(request.error); };
    });
    return database;
  }
  async function getAll() {
    if (window.UniGoContentBackend?.posts) {
      const posts = await window.UniGoContentBackend.posts.getAll();
      if (!Array.isArray(posts)) throw new Error('รูปแบบข้อมูลโพสต์ไม่ถูกต้อง');
      return posts;
    }
    const db = await open();
    return new Promise((resolve, reject) => {
      const request = db.transaction('posts').objectStore('posts').getAll();
      request.onsuccess = () => resolve(request.result.filter((post) => !post.demo && !post.isDemo && !String(post.id).startsWith('demo-')));
      request.onerror = () => reject(request.error);
    });
  }
  async function save(post) {
    if (window.UniGoContentBackend?.posts) return window.UniGoContentBackend.posts.save(post);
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
    if (window.UniGoContentBackend?.posts) return window.UniGoContentBackend.posts.remove(id);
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
