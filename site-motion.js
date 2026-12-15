(() => {
  'use strict';
  if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const seen = new WeakSet();
  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      observer.unobserve(entry.target);
      entry.target.classList.add('motion-show');
    });
  }, { threshold: .06, rootMargin: '0px 0px -3% 0px' });

  function enter(el, delay = 0, x = 0, immediate = false) {
    if (!el || seen.has(el)) return;
    seen.add(el);
    el.style.setProperty('--motion-delay', delay + 'ms');
    el.style.setProperty('--motion-x', x + 'px');
    el.style.setProperty('--motion-y', x ? '0px' : '16px');
    el.classList.add('motion-enter');
    el.addEventListener('animationend', event => {
      if (event.target !== el || event.animationName !== 'site-motion-in') return;
      el.classList.remove('motion-enter', 'motion-show');
    }, { once: true });
    if (immediate) requestAnimationFrame(() => el.classList.add('motion-show'));
    else observer.observe(el);
  }
  document.querySelectorAll('.hero .hero-copy h1, .hero .hero-sub, .hero .searchbar, .hero-product')
    .forEach((el, index) => enter(el, [0, 60, 80, 100][index] || 0, 0, true));
  document.querySelectorAll('.featured-grid .featured-card')
    .forEach((el, index) => enter(el, Math.min(index, 3) * 80));
  const wide = matchMedia('(min-width: 761px)').matches;
  document.querySelectorAll('.about-strip').forEach(el => {
    enter(el.querySelector('.as-img'), 0, wide ? -18 : 0);
    enter(el.querySelector('.as-body'), 80, wide ? 18 : 0);
  });
  document.querySelectorAll('.cta-band').forEach(el => enter(el));
  document.querySelectorAll('.detail-layout .oe-media, .detail-layout .oe-info')
    .forEach((el, index) => enter(el, index * 60, 0, true));

  const countObserver = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      countObserver.unobserve(entry.target);
      count(entry.target, 0);
    });
  }, { threshold: .3 });
  function count(el, retries) {
    const final = el.textContent.trim();
    const match = final.match(/^([\d,]+)(.*)$/);
    if (!match) {
      if (retries < 20) setTimeout(() => count(el, retries + 1), 200);
      return;
    }
    const target = Number(match[1].replace(/,/g, ''));
    const suffix = match[2];
    const start = performance.now();
    function frame(now) {
      const progress = Math.min(1, (now - start) / 950);
      const value = Math.round(target * (1 - Math.pow(1 - progress, 3)));
      el.textContent = progress === 1 ? final : value.toLocaleString('en-US') + suffix;
      if (progress < 1) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }
  document.querySelectorAll('.stat-card b, .ab-stats .st b').forEach(el => {
    if (el.textContent.trim() !== '2013') countObserver.observe(el);
  });
  const results = document.getElementById('emptyState');
  if (results && 'MutationObserver' in window) {
    const showResults = () => results.querySelectorAll('.result-item')
      .forEach((el, index) => enter(el, Math.min(index, 4) * 45, 0, true));
    new MutationObserver(showResults).observe(results, { childList: true });
    showResults();
  }
})();
