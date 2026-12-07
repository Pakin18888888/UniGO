var uiText = window.UniGoPreferences?.t || (text => text);
// These panels require aggregate discovery endpoints that do not exist in the API contract.
(function () {
  const tags = document.querySelector('#trending-tags');
  const tagsEmpty = document.querySelector('#tags-empty');
  const universities = document.querySelector('#social-university-list');
  const universitiesEmpty = document.querySelector('#universities-empty');
  if (tags) {
    tags.replaceChildren();
    if (tagsEmpty) {
      tagsEmpty.textContent = uiText('ยังไม่มี API สำหรับหัวข้อยอดนิยมหรือ Trending');
      tagsEmpty.hidden = false;
    }
  }
  if (universities) universities.replaceChildren();
  if (universitiesEmpty) {
    universitiesEmpty.textContent = uiText('ยังไม่มี API สำหรับจัดอันดับมหาวิทยาลัยตามพอร์ต');
    universitiesEmpty.hidden = false;
  }
}());
