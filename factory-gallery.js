(() => {
  'use strict';
  if (!('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('scene-visible');
      observer.unobserve(entry.target);
    });
  }, { threshold: 0.08, rootMargin: '0px 0px -4% 0px' });
  document.querySelectorAll('[data-scene-gallery]').forEach(group => {
    const items = group.matches('[data-scene-item]') ? [group] : group.querySelectorAll('[data-scene-item]');
    items.forEach((item, index) => {
      item.style.setProperty('--scene-delay', `${Math.min(index, 4) * 75}ms`);
      item.classList.add('scene-waiting');
      observer.observe(item);
    });
  });
})();
