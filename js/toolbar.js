import { renderThumbnailPreview } from './renderer.js';

export class ToolbarController {
  constructor(dom, { flipbook, audio, onToggleEdit, onJumpToPage }) {
    this.dom = dom;
    this.flipbook = flipbook;
    this.audio = audio;
    this.onToggleEdit = onToggleEdit;
    this.onJumpToPage = onJumpToPage;

    this.zoom = 1;
    this.panX = 0;
    this.panY = 0;
    this.isPanning = false;
    this.panStart = { x: 0, y: 0, panX: 0, panY: 0 };

    this.thumbOpen = false;
    this.audioOpen = false;
    this.pages = [];

    this._bindToolbar();
    this._bindZoomPan();
    this._bindAudioPopover();
    this._bindFullscreen();
  }

  _bindToolbar() {
    const d = this.dom;
    d.btnPrev.addEventListener('click', () => this.flipbook.flipPrev());
    d.btnNext.addEventListener('click', () => this.flipbook.flipNext());
    d.stagePrev.addEventListener('click', () => this.flipbook.flipPrev());
    d.stageNext.addEventListener('click', () => this.flipbook.flipNext());

    d.slider.addEventListener('input', () => {
      const idx = Number(d.slider.value);
      this.flipbook.turnToPage(idx);
    });

    d.btnThumbs.addEventListener('click', (e) => {
      e.stopPropagation();
      this.setThumbDrawerOpen(!this.thumbOpen);
    });

    d.btnThumbsClose.addEventListener('click', () => {
      this.setThumbDrawerOpen(false);
    });

    d.btnZoomOut.addEventListener('click', () => this.setZoom(this.zoom - 0.25));
    d.btnZoomIn.addEventListener('click', () => this.setZoom(this.zoom + 0.25));
    d.btnZoomReset.addEventListener('click', () => this.resetZoom());

    d.btnEdit.addEventListener('click', () => {
      if (this.onToggleEdit) this.onToggleEdit();
    });

    // Close popovers on outside click
    document.addEventListener('click', (e) => {
      if (this.audioOpen && !d.audioPopover.contains(e.target) && !d.btnAudio.contains(e.target)) {
        this.setAudioPopoverOpen(false);
      }
      if (this.thumbOpen && !d.thumbDrawer.contains(e.target) && !d.btnThumbs.contains(e.target)) {
        this.setThumbDrawerOpen(false);
      }
    });
  }

  _bindAudioPopover() {
    const d = this.dom;
    d.btnAudio.addEventListener('click', (e) => {
      e.stopPropagation();
      this.setAudioPopoverOpen(!this.audioOpen);
    });

    d.toggleSfx.checked = this.audio.sfxEnabled;
    d.toggleSfx.addEventListener('change', () => {
      this.audio.setSfxEnabled(d.toggleSfx.checked);
    });

    d.btnMusicToggle.addEventListener('click', async () => {
      const playing = await this.audio.toggleMusic();
      this._updateMusicButton(playing);
    });

    d.musicVolume.value = String(this.audio.musicVolume);
    d.musicVolume.addEventListener('input', () => {
      this.audio.setMusicVolume(Number(d.musicVolume.value));
    });

    this.audio.onStatusChange = (msg) => {
      d.audioStatus.textContent = msg;
    };
  }

  _updateMusicButton(playing) {
    this.dom.btnMusicToggle.textContent = playing ? 'Pause' : 'Play';
    this.dom.btnMusicToggle.classList.toggle('is-active', playing);
    this.dom.btnAudio.classList.toggle('is-active', playing);
  }

  _bindFullscreen() {
    const d = this.dom;
    d.btnFullscreen.addEventListener('click', () => {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen?.().catch(() => {});
      } else {
        document.exitFullscreen?.().catch(() => {});
      }
    });

    document.addEventListener('fullscreenchange', () => {
      const isFs = Boolean(document.fullscreenElement);
      d.btnFullscreen.classList.toggle('is-active', isFs);
    });
  }

  _bindZoomPan() {
    const viewport = this.dom.zoomViewport;

    viewport.addEventListener('pointerdown', (e) => {
      if (this.zoom <= 1) return;
      this.isPanning = true;
      viewport.classList.add('is-panning');
      viewport.setPointerCapture?.(e.pointerId);
      this.panStart = { x: e.clientX, y: e.clientY, panX: this.panX, panY: this.panY };
    });

    viewport.addEventListener('pointermove', (e) => {
      if (!this.isPanning) return;
      const dx = e.clientX - this.panStart.x;
      const dy = e.clientY - this.panStart.y;
      const maxPan = 280 * (this.zoom - 1);
      this.panX = Math.max(-maxPan, Math.min(maxPan, this.panStart.panX + dx));
      this.panY = Math.max(-maxPan, Math.min(maxPan, this.panStart.panY + dy));
      this._applyZoomTransform();
    });

    const endPan = () => {
      if (!this.isPanning) return;
      this.isPanning = false;
      viewport.classList.remove('is-panning');
    };

    viewport.addEventListener('pointerup', endPan);
    viewport.addEventListener('pointercancel', endPan);

    viewport.addEventListener('dblclick', () => {
      if (this.zoom > 1) {
        this.resetZoom();
      }
    });
  }

  setZoom(nextZoom) {
    const clamped = Math.max(1, Math.min(2.25, Math.round(nextZoom * 100) / 100));
    this.zoom = clamped;
    if (this.zoom <= 1) {
      this.panX = 0;
      this.panY = 0;
    }
    this._applyZoomTransform();
  }

  resetZoom() {
    this.zoom = 1;
    this.panX = 0;
    this.panY = 0;
    this._applyZoomTransform();
  }

  _applyZoomTransform() {
    const d = this.dom;
    const isZoomed = this.zoom > 1.01;
    d.zoomViewport.classList.toggle('is-zoomed', isZoomed);
    d.zoomLayer.style.transform = `translate3d(${this.panX}px, ${this.panY}px, 0) scale(${this.zoom})`;
    d.zoomLabel.textContent = `${Math.round(this.zoom * 100)}%`;
    d.btnZoomOut.disabled = this.zoom <= 1;
    d.btnZoomIn.disabled = this.zoom >= 2.25;
  }

  setThumbDrawerOpen(open) {
    this.thumbOpen = Boolean(open);
    if (this.thumbOpen) {
      this.setAudioPopoverOpen(false);
    }
    this.dom.thumbDrawer.classList.toggle('is-open', this.thumbOpen);
    this.dom.btnThumbs.classList.toggle('is-active', this.thumbOpen);
  }

  setAudioPopoverOpen(open) {
    this.audioOpen = Boolean(open);
    if (this.audioOpen) {
      this.setThumbDrawerOpen(false);
    }
    this.dom.audioPopover.classList.toggle('is-open', this.audioOpen);
  }

  setEditModeActive(active) {
    this.dom.btnEdit.classList.toggle('is-active', active);
    this.dom.btnEdit.setAttribute('aria-pressed', String(active));
  }

  updatePageState(currentIndex, totalPages) {
    const d = this.dom;
    const safeTotal = Math.max(1, totalPages);
    d.slider.max = String(safeTotal - 1);
    d.slider.value = String(currentIndex);

    d.pageCounter.textContent = `${currentIndex + 1} / ${safeTotal}`;

    const atStart = currentIndex <= 0;
    const atEnd = currentIndex >= safeTotal - 1;
    d.btnPrev.disabled = atStart;
    d.stagePrev.disabled = atStart;
    d.btnNext.disabled = atEnd;
    d.stageNext.disabled = atEnd;

    this._highlightActiveThumbnail(currentIndex);
  }

  renderThumbnails(pages, currentIndex) {
    this.pages = pages;
    const strip = this.dom.thumbStrip;
    strip.innerHTML = '';

    // Build spread groups: Cover [0], interior pairs [1,2], [3,4]..., Back Cover [last]
    const spreads = [];
    if (pages.length > 0) {
      spreads.push({ indices: [0], label: 'Cover' });
    }
    let i = 1;
    while (i < pages.length - 1) {
      if (i + 1 < pages.length - 1) {
        spreads.push({ indices: [i, i + 1], label: `${i + 1}–${i + 2}` });
        i += 2;
      } else {
        spreads.push({ indices: [i], label: `${i + 1}` });
        i += 1;
      }
    }
    if (pages.length > 1) {
      spreads.push({ indices: [pages.length - 1], label: 'Back' });
    }

    for (const spread of spreads) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'thumb-spread-btn';
      btn.dataset.startIndex = String(spread.indices[0]);
      btn.dataset.indices = spread.indices.join(',');

      const pagesHtml = spread.indices
        .map((idx) => {
          const p = pages[idx];
          const coverCls = p.template === 'cover' || p.template === 'back-cover' ? ' is-cover' : '';
          return `<div class="thumb-page-box${coverCls}">${renderThumbnailPreview(p)}</div>`;
        })
        .join('');

      btn.innerHTML = `
        <div class="thumb-spread-pages">${pagesHtml}</div>
        <span class="thumb-spread-label">${spread.label}</span>
      `;

      btn.addEventListener('click', () => {
        const target = spread.indices[0];
        if (this.onJumpToPage) {
          this.onJumpToPage(target);
        } else {
          this.flipbook.turnToPage(target);
        }
      });

      strip.appendChild(btn);
    }

    this._highlightActiveThumbnail(currentIndex);
  }

  _highlightActiveThumbnail(currentIndex) {
    const btns = this.dom.thumbStrip.querySelectorAll('.thumb-spread-btn');
    btns.forEach((btn) => {
      const indices = (btn.dataset.indices || '').split(',').map(Number);
      btn.classList.toggle('is-current', indices.includes(currentIndex));
    });
  }
}
