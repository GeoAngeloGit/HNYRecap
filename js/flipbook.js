import { PageFlip } from '../vendor/page-flip.module.js';
import { createPageElement, updatePageElement } from './renderer.js';

export class FlipbookEngine {
  constructor(mountEl, stageEl, callbacks = {}) {
    this.mountEl = mountEl;
    this.stageEl = stageEl;
    this.callbacks = callbacks;

    this.pageFlip = null;
    this.pageElements = [];
    this.pages = [];
    this.currentPageIndex = 0;
    this.isPortrait = false;
    this.pageSize = 480;
    this.selectedTarget = null;
    this.isEditMode = false;

    this._resizeTimer = null;
    this._onResize = this._handleResize.bind(this);
    window.addEventListener('resize', this._onResize);
  }

  mount(pages, startPageIndex = 0) {
    this.pages = pages;
    this.currentPageIndex = Math.max(0, Math.min(startPageIndex, pages.length - 1));
    this._rebuild(this.currentPageIndex);
  }

  setEditMode(enabled) {
    this.isEditMode = Boolean(enabled);
    // Refit stage after sidebar transition completes
    clearTimeout(this._resizeTimer);
    this._resizeTimer = setTimeout(() => this._handleResize(), 300);
  }

  setSelectedTarget(target) {
    const prevPage = this.selectedTarget?.pageIndex;
    this.selectedTarget = target;
    if (typeof prevPage === 'number' && this.pages[prevPage] && this.pageElements[prevPage]) {
      this.refreshPage(prevPage);
    }
    if (target && typeof target.pageIndex === 'number' && this.pages[target.pageIndex]) {
      this.refreshPage(target.pageIndex);
    }
  }

  refreshPage(pageIndex) {
    const el = this.pageElements[pageIndex];
    const page = this.pages[pageIndex];
    if (!el || !page) return;
    updatePageElement(el, page, pageIndex, this.selectedTarget);
    this._bindPageInteractions(el, pageIndex);
  }

  rebuildWithPages(pages, targetPageIndex = this.currentPageIndex) {
    this.pages = pages;
    const safeIdx = Math.max(0, Math.min(targetPageIndex, pages.length - 1));
    this._rebuild(safeIdx);
  }

  _computeMetrics() {
    const rect = this.stageEl.getBoundingClientRect();
    const style = window.getComputedStyle(this.stageEl);
    const padX = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
    const padY = (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0);
    const availW = Math.max(240, rect.width - padX - 16);
    const availH = Math.max(240, rect.height - padY - 12);
    const isPortrait = window.innerWidth < 768 || availW < 540;

    let size;
    if (isPortrait) {
      size = Math.floor(Math.min(availW - 8, availH - 8));
    } else {
      size = Math.floor(Math.min((availW - 88) / 2, availH - 12));
    }

    size = Math.max(220, Math.min(560, size));
    return { size, isPortrait };
  }

  _rebuild(startPage) {
    if (this.pageFlip) {
      try {
        this.pageFlip.destroy();
      } catch {
        // Ignore cleanup errors
      }
      this.pageFlip = null;
    }

    this.mountEl.innerHTML = '';
    const bookRoot = document.createElement('div');
    bookRoot.className = 'flipbook-root';
    this.mountEl.appendChild(bookRoot);

    const { size, isPortrait } = this._computeMetrics();
    this.pageSize = size;
    this.isPortrait = isPortrait;

    this.pageElements = this.pages.map((page, idx) => {
      const el = createPageElement(page, idx, this.selectedTarget);
      this._bindPageInteractions(el, idx);
      bookRoot.appendChild(el);
      return el;
    });

    this.pageFlip = new PageFlip(bookRoot, {
      width: size,
      height: size,
      size: 'fixed',
      minWidth: 220,
      maxWidth: 600,
      minHeight: 220,
      maxHeight: 600,
      showCover: true,
      usePortrait: isPortrait,
      startPage,
      drawShadow: true,
      maxShadowOpacity: 0.36,
      flippingTime: 720,
      useMouseEvents: true,
      swipeDistance: 24,
      showPageCorners: true,
      mobileScrollSupport: false,
      clickEventForward: false,
      disableFlipByClick: false,
    });

    this.pageFlip.loadFromHTML(this.pageElements);

    this.pageFlip.on('flip', (e) => {
      this.currentPageIndex = e.data;
      if (this.callbacks.onFlip) {
        this.callbacks.onFlip(e.data, this.getTotalPages());
      }
    });

    this.pageFlip.on('changeState', (e) => {
      if (this.callbacks.onStateChange) {
        this.callbacks.onStateChange(e.data);
      }
    });

    this.currentPageIndex = startPage;
    if (this.callbacks.onReady) {
      this.callbacks.onReady(startPage, this.getTotalPages(), isPortrait);
    }
  }

  _bindPageInteractions(pageEl, pageIndex) {
    // Prevent flip when interacting with slots in Edit Mode & allow drag-drop photo upload
    const slots = pageEl.querySelectorAll('.photo-slot');
    slots.forEach((slotEl) => {
      const slotIndex = Number(slotEl.dataset.slotIndex);

      const stopInEdit = (e) => {
        if (!this.isEditMode) return;
        e.stopPropagation();
      };

      slotEl.addEventListener('mousedown', stopInEdit);
      slotEl.addEventListener('touchstart', stopInEdit, { passive: true });
      slotEl.addEventListener('click', (e) => {
        if (!this.isEditMode) return;
        e.stopPropagation();
        if (this.callbacks.onSlotSelect) {
          this.callbacks.onSlotSelect(pageIndex, slotIndex);
        }
      });

      slotEl.addEventListener('dragover', (e) => {
        if (!this.isEditMode) return;
        e.preventDefault();
        e.stopPropagation();
        slotEl.classList.add('is-drag-over');
      });

      slotEl.addEventListener('dragleave', () => {
        slotEl.classList.remove('is-drag-over');
      });

      slotEl.addEventListener('drop', (e) => {
        if (!this.isEditMode) return;
        e.preventDefault();
        e.stopPropagation();
        slotEl.classList.remove('is-drag-over');
        const file = e.dataTransfer?.files?.[0];
        if (file && file.type.startsWith('image/') && this.callbacks.onSlotFileDrop) {
          this.callbacks.onSlotFileDrop(pageIndex, slotIndex, file);
        }
      });
    });

    pageEl.addEventListener('click', (e) => {
      if (!this.isEditMode) return;
      if (e.target.closest('.photo-slot')) return;
      if (this.callbacks.onPageSelect) {
        this.callbacks.onPageSelect(pageIndex);
      }
    });
  }

  _handleResize() {
    clearTimeout(this._resizeTimer);
    this._resizeTimer = setTimeout(() => {
      if (!this.pages.length) return;
      const { size, isPortrait } = this._computeMetrics();
      if (Math.abs(size - this.pageSize) >= 16 || isPortrait !== this.isPortrait) {
        this._rebuild(this.currentPageIndex);
      }
    }, 180);
  }

  flipNext() {
    if (!this.pageFlip) return;
    this.pageFlip.flipNext('bottom');
  }

  flipPrev() {
    if (!this.pageFlip) return;
    this.pageFlip.flipPrev('bottom');
  }

  turnToPage(pageIndex) {
    if (!this.pageFlip) return;
    const clamped = Math.max(0, Math.min(pageIndex, this.pages.length - 1));
    this.pageFlip.turnToPage(clamped);
    this.currentPageIndex = clamped;
    if (this.callbacks.onFlip) {
      this.callbacks.onFlip(clamped, this.getTotalPages());
    }
  }

  flipToPage(pageIndex) {
    if (!this.pageFlip) return;
    const clamped = Math.max(0, Math.min(pageIndex, this.pages.length - 1));
    if (clamped === this.currentPageIndex) return;
    try {
      this.pageFlip.flip(clamped, 'bottom');
    } catch {
      this.turnToPage(clamped);
    }
  }

  getCurrentPageIndex() {
    return this.currentPageIndex;
  }

  getTotalPages() {
    return this.pages.length;
  }

  getVisiblePageIndices() {
    const idx = this.currentPageIndex;
    const total = this.pages.length;
    if (this.isPortrait || idx === 0 || idx === total - 1) {
      return [idx];
    }
    // In 2-page mode with showCover: true, spreads are (1,2), (3,4), (5,6)...
    const left = idx % 2 === 1 ? idx : idx - 1;
    const right = left + 1;
    return right < total - 1 ? [left, right] : [left];
  }

  destroy() {
    window.removeEventListener('resize', this._onResize);
    if (this.pageFlip) {
      this.pageFlip.destroy();
    }
  }
}
