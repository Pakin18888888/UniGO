var uiText = window.UniGoPreferences?.t || (text => text);
// Portfolio likes have no backend endpoint. Keep the shared card contract without fake local persistence.
(function () {
  function createButton(portfolio) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'portfolio-card-like';
    button.disabled = true;
    button.title = uiText('Portfolio Like API ยังไม่รองรับ');
    button.setAttribute('aria-label', uiText('ถูกใจพอร์ต — API ยังไม่รองรับ'));
    button.dataset.portfolioLike = String(portfolio.id);
    const icon = document.createElement('img');
    icon.src = 'assets/icons/heart.svg';
    icon.alt = '';
    const count = document.createElement('span');
    count.textContent = '—';
    button.append(icon, count);
    return button;
  }
  window.UniGoPortfolio.likes = Object.freeze({ createButton });
}());
