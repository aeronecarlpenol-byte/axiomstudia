/**
 * Axiom Studia — Single Page Application Hash Router
 */

import { profileComplete } from './studentProfile.js';
import { renderWelcome } from './views/welcomeView.js';

export class Router {
  constructor(routes, contentContainer) {
    this.routes = routes;
    this.contentContainer = contentContainer;
    this.currentRoute = null;
    this.views = new Map();

    window.addEventListener('hashchange', () => this.handleRoute());
  }

  init() {
    if (!window.location.hash) {
      window.location.hash = '#dashboard';
    } else {
      this.handleRoute();
    }
  }

  handleRoute() {
    if (this.ready === false) return;
    const needsSetup = !profileComplete();
    document.body.classList.toggle('setup-required', needsSetup);
    document.querySelectorAll('.sidebar, .topbar, .mobile-utility-bar, .mobile-nav').forEach(el => { el.inert = needsSetup; });
    if (needsSetup) {
      // Guard every route, including direct URLs, history and admin shortcuts.
      if (location.hash !== '#welcome') history.replaceState(null, '', '#welcome');
      if (this.currentRoute === 'welcome') return;
      this.currentCleanup?.();
      this.currentCleanup = null;
      this.sectionObserver?.disconnect();
      document.querySelectorAll('dialog[open]').forEach(dialog => dialog.close());
      this.currentRoute = 'welcome';
      this.contentContainer.setAttribute('data-route', 'welcome');
      renderWelcome(this.contentContainer);
      this.contentContainer.querySelector('input:invalid')?.focus();
      return;
    }
    const requested = window.location.hash.slice(1).split('?')[0] || 'dashboard';
    // Keep bookmarks and older exam links on the single Calendar route.
    if (requested === 'exams') {
      const params = new URLSearchParams(window.location.hash.split('?')[1] || '');
      params.set('view', 'exams');
      history.replaceState(null, '', `#calendar?${params}`);
      this.handleRoute();
      return;
    }
    const hash = this.routes[requested] ? requested : 'dashboard';
    if (hash !== requested) {
      window.location.replace('#dashboard');
      return;
    }
    const routeHandler = this.routes[hash];
    const routeChanged = this.currentRoute !== hash;
    if (this.currentKey) this.views.get(this.currentKey).scroll = this.contentContainer.scrollTop;
    if (!history.state?.axiomEntry) {
      history.replaceState({
        ...history.state, axiomEntry: true,
        from: this.currentRoute && this.currentRoute !== 'welcome' ? this.currentRoute : null,
      }, '');
    }
    this.currentKey = location.hash;
    if (!this.views.has(this.currentKey)) this.views.set(this.currentKey, {});
    const view = this.views.get(this.currentKey);
    document.querySelector('#mobile-more-dialog[open]')?.close();
    this.navigationAnimation?.cancel();
    this.currentRoute = hash;
    this.sectionObserver?.disconnect();

    // Clean up previous route resources/listeners if provided
    if (this.currentCleanup && typeof this.currentCleanup === 'function') {
      try {
        this.currentCleanup();
      } catch (e) {
        console.error('Route cleanup error:', e);
      }
      this.currentCleanup = null;
    }

    // Update active nav items
    document.querySelectorAll('.nav-item, .mobile-nav-item').forEach(el => {
      const target = el.getAttribute('href')?.replace('#', '');
      if (target === (hash === 'grade-planner' ? 'grades' : hash)) {
        el.setAttribute('aria-current', 'page');
        el.classList.add('active');
      } else {
        el.removeAttribute('aria-current');
        el.classList.remove('active');
      }
    });

    const more = document.getElementById('mobile-nav-more-trigger');
    const secondary = !document.querySelector('.mobile-nav a.active');
    more.classList.toggle('active', secondary);
    const currentLabel = document.querySelector('#desktop-navigation a.active')?.title;
    more.setAttribute('aria-label', secondary && currentLabel ? 'More, ' + currentLabel : 'More');

    if (routeHandler) {
      this.contentContainer.setAttribute('data-route', hash);
      this.contentContainer.innerHTML = '';
      const cleanup = routeHandler(this.contentContainer, view);
      if (typeof cleanup === 'function') {
        this.currentCleanup = cleanup;
      }
      this.activateSections();
      this.contentContainer.scrollTop = view.scroll || 0;
      if (routeChanged && !window.matchMedia('(prefers-reduced-motion: reduce)').matches && this.contentContainer.animate) {
        this.navigationAnimation = this.contentContainer.animate(
          [{ opacity: 0.25 }, { opacity: 1 }],
          { duration: 130, easing: 'cubic-bezier(.2,.7,.2,1)' }
        );
      }
      requestAnimationFrame(() => {
        const pageHeading = this.contentContainer.querySelector('h1, h2');
        if (pageHeading) {
          pageHeading.setAttribute('tabindex', '-1');
          pageHeading.focus({ preventScroll: true });
        }
      });
    }
  }

  activateSections() {
    const sections = this.contentContainer.querySelectorAll(
      '.dash-continue-card, .dash-panel-priorities, .dash-panel-deadlines, .dash-panel-quote, .ws-header, .resource-card, .task-card'
    );
    if (!('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      sections.forEach(section => section.classList.add('aib-in-view'));
      return;
    }
    this.sectionObserver = new IntersectionObserver((entries, observer) => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('aib-in-view');
        observer.unobserve(entry.target);
      });
    }, { root: this.contentContainer, threshold: 0.12 });
    sections.forEach(section => this.sectionObserver.observe(section));
  }
}
