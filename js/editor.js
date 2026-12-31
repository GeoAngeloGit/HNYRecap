import {
  TEMPLATES,
  SWITCHABLE_TEMPLATES,
  TEXT_HINTS,
  createDefaultPage,
  switchPageTemplate,
  clamp,
} from './config.js';
import { savePhotoBlob, resolvePhotoUrl } from './storage.js';

const FIELD_LABELS = {
  title: 'Title',
  subtitle: 'Subtitle',
  date: 'Date / Year',
  note: 'Note',
  caption: 'Page Caption',
  heading: 'Letter Heading',
  body: 'Letter Body',
  signoff: 'Sign-Off',
};

export class LayoutEditor {
  constructor(rootEl, callbacks = {}) {
    this.rootEl = rootEl;
    this.callbacks = callbacks;

    this.config = null;
    this.selectedPageIndex = 0;
    this.selectedSlotIndex = 0;
    this.activeTab = 'page'; // 'page' | 'photos' | 'pages'
    this.visiblePageIndices = [0];
    this.dragSourceIndex = null;

    this.pageSwitcherEl = rootEl.querySelector('#editor-page-switcher');
    this.tabsEl = rootEl.querySelector('#editor-tabs');
    this.bodyEl = rootEl.querySelector('#editor-body');
    this.draftStatusEl = rootEl.querySelector('#editor-draft-status');

    this._bindChrome();
  }

  _bindChrome() {
    this.rootEl.querySelector('#editor-close-btn').addEventListener('click', () => {
      this.callbacks.onClose?.();
    });

    this.tabsEl.querySelectorAll('.editor-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeTab = btn.dataset.tab;
        this._syncTabButtons();
        this.renderBody();
      });
    });

    this.rootEl.querySelector('#btn-export-json').addEventListener('click', () => {
      this.callbacks.onExport?.();
    });

    this.rootEl.querySelector('#btn-reset-draft').addEventListener('click', () => {
      this.callbacks.onReset?.();
    });
  }

  setState({ config, visiblePageIndices, selectedPageIndex, selectedSlotIndex }) {
    this.config = config;
    if (Array.isArray(visiblePageIndices) && visiblePageIndices.length) {
      this.visiblePageIndices = visiblePageIndices;
    }
    if (typeof selectedPageIndex === 'number') {
      this.selectedPageIndex = clamp(selectedPageIndex, 0, Math.max(0, config.pages.length - 1));
    }
    if (typeof selectedSlotIndex === 'number') {
      this.selectedSlotIndex = Math.max(0, selectedSlotIndex);
    }

    const page = this.config.pages[this.selectedPageIndex];
    if (page && this.selectedSlotIndex >= page.photos.length) {
      this.selectedSlotIndex = 0;
    }

    this._syncTabButtons();
    this.renderPageSwitcher();
    this.renderBody();
  }

  selectSlot(pageIndex, slotIndex) {
    this.selectedPageIndex = pageIndex;
    this.selectedSlotIndex = slotIndex;
    this.activeTab = 'photos';
    this._syncTabButtons();
    this.renderPageSwitcher();
    this.renderBody();
    this._notifySelection();
  }

  selectPage(pageIndex) {
    this.selectedPageIndex = pageIndex;
    this.selectedSlotIndex = 0;
    this.renderPageSwitcher();
    this.renderBody();
    this._notifySelection();
  }

  setDraftStatus(text) {
    if (this.draftStatusEl) {
      this.draftStatusEl.textContent = text;
    }
  }

  _syncTabButtons() {
    this.tabsEl.querySelectorAll('.editor-tab').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.tab === this.activeTab);
    });
  }

  _notifySelection() {
    this.callbacks.onSelectionChange?.({
      pageIndex: this.selectedPageIndex,
      slotIndex: this.selectedSlotIndex,
    });
  }

  renderPageSwitcher() {
    if (!this.config) return;
    this.pageSwitcherEl.innerHTML = '';

    const indices = this.visiblePageIndices.length
      ? this.visiblePageIndices
      : [this.selectedPageIndex];

    indices.forEach((idx, pos) => {
      const page = this.config.pages[idx];
      if (!page) return;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'editor-page-pill';
      if (idx === this.selectedPageIndex) btn.classList.add('is-active');

      let label = `Page ${idx + 1}`;
      if (idx === 0) label = 'Front Cover';
      else if (idx === this.config.pages.length - 1) label = 'Back Cover';
      else if (indices.length === 2) label = pos === 0 ? `Left · P.${idx + 1}` : `Right · P.${idx + 1}`;

      btn.textContent = label;
      btn.addEventListener('click', () => {
        this.selectPage(idx);
      });
      this.pageSwitcherEl.appendChild(btn);
    });
  }

  renderBody() {
    if (!this.config) return;
    this.bodyEl.innerHTML = '';

    if (this.activeTab === 'page') {
      this._renderPageTab();
    } else if (this.activeTab === 'photos') {
      this._renderPhotosTab();
    } else {
      this._renderAllPagesTab();
    }
  }

  _renderPageTab() {
    const page = this.config.pages[this.selectedPageIndex];
    if (!page) return;
    const tpl = TEMPLATES[page.template] || TEMPLATES['split-2-h'];

    // 1. Template Switcher (for interior pages)
    if (tpl.category !== 'cover') {
      const sec = document.createElement('div');
      sec.className = 'ed-section';
      sec.innerHTML = `<label class="ed-label" for="ed-template-select">Page Template</label>`;

      const select = document.createElement('select');
      select.id = 'ed-template-select';
      select.className = 'ed-select';

      SWITCHABLE_TEMPLATES.forEach((tplId) => {
        const opt = document.createElement('option');
        opt.value = tplId;
        opt.textContent = `${TEMPLATES[tplId].label} (${TEMPLATES[tplId].slots} photo${TEMPLATES[tplId].slots === 1 ? '' : 's'})`;
        opt.selected = tplId === page.template;
        select.appendChild(opt);
      });

      select.addEventListener('change', () => {
        this.config.pages[this.selectedPageIndex] = switchPageTemplate(page, select.value);
        this.selectedSlotIndex = 0;
        this.callbacks.onPageContentChange?.(this.selectedPageIndex);
        this.renderBody();
      });

      sec.appendChild(select);
      this.bodyEl.appendChild(sec);
    }

    // 2. Scrapbook Style ("Clean" vs "Tactile")
    const styleSec = document.createElement('div');
    styleSec.className = 'ed-section';
    styleSec.innerHTML = `
      <span class="ed-label">Scrapbook Style</span>
      <div class="ed-segmented">
        <button type="button" class="ed-seg-btn ${page.style === 'clean' ? 'is-active' : ''}" data-val="clean">Clean Editorial</button>
        <button type="button" class="ed-seg-btn ${page.style === 'tactile' ? 'is-active' : ''}" data-val="tactile">Tactile Scrapbook</button>
      </div>
    `;
    styleSec.querySelectorAll('.ed-seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        page.style = btn.dataset.val;
        this.callbacks.onPageContentChange?.(this.selectedPageIndex);
        this.renderBody();
      });
    });
    this.bodyEl.appendChild(styleSec);

    // 3. Closing Letter Stationery Option
    if (page.template === 'closing-letter') {
      const statSec = document.createElement('div');
      statSec.className = 'ed-section';
      statSec.innerHTML = `
        <span class="ed-label">Stationery Paper</span>
        <div class="ed-segmented">
          <button type="button" class="ed-seg-btn ${page.stationery !== 'clean' ? 'is-active' : ''}" data-val="lined">Softly Lined</button>
          <button type="button" class="ed-seg-btn ${page.stationery === 'clean' ? 'is-active' : ''}" data-val="clean">Clean Paper</button>
        </div>
      `;
      statSec.querySelectorAll('.ed-seg-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          page.stationery = btn.dataset.val;
          this.callbacks.onPageContentChange?.(this.selectedPageIndex);
          this.renderBody();
        });
      });
      this.bodyEl.appendChild(statSec);
    }

    // 4. Editable Text Fields (live preview)
    tpl.textFields.forEach((fieldKey) => {
      const sec = document.createElement('div');
      sec.className = 'ed-section';
      const labelText = FIELD_LABELS[fieldKey] || fieldKey;
      const hint = TEXT_HINTS[fieldKey] || '';
      const isMultiline = fieldKey === 'body' || fieldKey === 'note';

      const lbl = document.createElement('label');
      lbl.className = 'ed-label';
      lbl.textContent = labelText;
      sec.appendChild(lbl);

      const input = document.createElement(isMultiline ? 'textarea' : 'input');
      input.className = isMultiline ? 'ed-textarea' : 'ed-input';
      if (!isMultiline) input.type = 'text';
      input.placeholder = hint;
      input.value = page.texts[fieldKey] || '';

      input.addEventListener('input', () => {
        page.texts[fieldKey] = input.value;
        this.callbacks.onPageContentChange?.(this.selectedPageIndex);
      });

      sec.appendChild(input);
      this.bodyEl.appendChild(sec);
    });
  }

  _renderPhotosTab() {
    const page = this.config.pages[this.selectedPageIndex];
    if (!page) return;
    const tpl = TEMPLATES[page.template] || TEMPLATES['split-2-h'];

    if (!page.photos || page.photos.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'ed-empty-state';
      empty.textContent = `The "${tpl.label}" template has no photo slots. Switch to another template in the Page & Text tab to add photos.`;
      this.bodyEl.appendChild(empty);
      return;
    }

    const slotIdx = clamp(this.selectedSlotIndex, 0, page.photos.length - 1);
    this.selectedSlotIndex = slotIdx;
    const photo = page.photos[slotIdx];

    // 1. Slot Selector Pills
    const slotSec = document.createElement('div');
    slotSec.className = 'ed-section';
    slotSec.innerHTML = `<span class="ed-label">Photo Slot</span>`;
    const pills = document.createElement('div');
    pills.className = 'ed-slot-pills';

    page.photos.forEach((p, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `ed-slot-pill ${idx === slotIdx ? 'is-active' : ''}`;
      btn.textContent = tpl.slotLabels[idx] || `Slot ${idx + 1}`;
      btn.addEventListener('click', () => {
        this.selectedSlotIndex = idx;
        this._notifySelection();
        this.renderBody();
      });
      pills.appendChild(btn);
    });
    slotSec.appendChild(pills);
    this.bodyEl.appendChild(slotSec);

    // 2. Upload Dropzone + File Picker
    const uploadSec = document.createElement('div');
    uploadSec.className = 'ed-section';

    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = 'image/*';
    fileInput.style.display = 'none';
    fileInput.addEventListener('change', async () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      await this.assignUploadedFile(this.selectedPageIndex, slotIdx, file);
    });

    const dropzone = document.createElement('div');
    dropzone.className = 'ed-dropzone';
    dropzone.innerHTML = `
      <div class="ed-dropzone-title">Click to choose photo or drag & drop</div>
      <div class="ed-dropzone-hint">${photo.src ? `Current: ${photo.src}` : 'Saved automatically in browser draft'}</div>
    `;
    dropzone.addEventListener('click', () => fileInput.click());
    dropzone.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropzone.classList.add('is-drag-over');
    });
    dropzone.addEventListener('dragleave', () => dropzone.classList.remove('is-drag-over'));
    dropzone.addEventListener('drop', async (e) => {
      e.preventDefault();
      dropzone.classList.remove('is-drag-over');
      const file = e.dataTransfer?.files?.[0];
      if (file && file.type.startsWith('image/')) {
        await this.assignUploadedFile(this.selectedPageIndex, slotIdx, file);
      }
    });

    uploadSec.appendChild(fileInput);
    uploadSec.appendChild(dropzone);

    // Direct filename input for assets/photos/
    const pathRow = document.createElement('div');
    pathRow.className = 'ed-range-row';
    const pathInput = document.createElement('input');
    pathInput.type = 'text';
    pathInput.className = 'ed-input';
    pathInput.placeholder = 'Or filename in assets/photos/ (e.g. photo.jpg)';
    pathInput.value = photo.src || '';
    pathInput.addEventListener('change', () => {
      photo.src = pathInput.value.trim();
      this.callbacks.onPageContentChange?.(this.selectedPageIndex);
      this.renderBody();
    });

    const clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.className = 'ed-mini-btn is-danger';
    clearBtn.textContent = 'Clear';
    clearBtn.disabled = !photo.src;
    clearBtn.addEventListener('click', () => {
      photo.src = '';
      this.callbacks.onPageContentChange?.(this.selectedPageIndex);
      this.renderBody();
    });

    pathRow.appendChild(pathInput);
    pathRow.appendChild(clearBtn);
    uploadSec.appendChild(pathRow);
    this.bodyEl.appendChild(uploadSec);

    // 3. Interactive Focal Crop Pad (when photo assigned)
    const previewUrl = resolvePhotoUrl(photo.src);
    if (previewUrl) {
      const cropSec = document.createElement('div');
      cropSec.className = 'ed-section';
      cropSec.innerHTML = `<span class="ed-label">Focal Crop & Zoom <button type="button" class="ed-mini-btn" id="ed-crop-reset">Center</button></span>`;

      const pad = document.createElement('div');
      pad.className = 'ed-crop-pad';
      const img = document.createElement('img');
      img.src = previewUrl;
      img.style.objectPosition = `${photo.posX}% ${photo.posY}%`;
      img.style.transform = `scale(${photo.zoom})`;
      img.style.transformOrigin = `${photo.posX}% ${photo.posY}%`;

      const crosshair = document.createElement('div');
      crosshair.className = 'ed-crop-crosshair';
      crosshair.style.left = `${photo.posX}%`;
      crosshair.style.top = `${photo.posY}%`;

      pad.appendChild(img);
      pad.appendChild(crosshair);

      let dragging = false;
      const updateFromPointer = (e) => {
        const rect = pad.getBoundingClientRect();
        const x = clamp(Math.round(((e.clientX - rect.left) / rect.width) * 100), 0, 100);
        const y = clamp(Math.round(((e.clientY - rect.top) / rect.height) * 100), 0, 100);
        photo.posX = x;
        photo.posY = y;
        img.style.objectPosition = `${x}% ${y}%`;
        img.style.transformOrigin = `${x}% ${y}%`;
        crosshair.style.left = `${x}%`;
        crosshair.style.top = `${y}%`;
        this.callbacks.onPageContentChange?.(this.selectedPageIndex);
      };

      pad.addEventListener('pointerdown', (e) => {
        dragging = true;
        pad.setPointerCapture?.(e.pointerId);
        updateFromPointer(e);
      });
      pad.addEventListener('pointermove', (e) => {
        if (dragging) updateFromPointer(e);
      });
      pad.addEventListener('pointerup', () => { dragging = false; });
      pad.addEventListener('pointercancel', () => { dragging = false; });

      cropSec.appendChild(pad);

      const hint = document.createElement('div');
      hint.className = 'ed-crop-hint';
      hint.textContent = 'Drag on preview to reposition focal point';
      cropSec.appendChild(hint);

      // Zoom slider
      const zoomRow = document.createElement('div');
      zoomRow.className = 'ed-range-row';
      const zoomSlider = document.createElement('input');
      zoomSlider.type = 'range';
      zoomSlider.min = '1';
      zoomSlider.max = '2.5';
      zoomSlider.step = '0.05';
      zoomSlider.value = String(photo.zoom);
      const zoomVal = document.createElement('span');
      zoomVal.className = 'ed-range-val';
      zoomVal.textContent = `${Number(photo.zoom).toFixed(2)}×`;

      zoomSlider.addEventListener('input', () => {
        photo.zoom = Number(zoomSlider.value);
        zoomVal.textContent = `${photo.zoom.toFixed(2)}×`;
        img.style.transform = `scale(${photo.zoom})`;
        this.callbacks.onPageContentChange?.(this.selectedPageIndex);
      });

      zoomRow.appendChild(zoomSlider);
      zoomRow.appendChild(zoomVal);
      cropSec.appendChild(zoomRow);

      cropSec.querySelector('#ed-crop-reset').addEventListener('click', () => {
        photo.posX = 50;
        photo.posY = 50;
        photo.zoom = 1;
        this.callbacks.onPageContentChange?.(this.selectedPageIndex);
        this.renderBody();
      });

      this.bodyEl.appendChild(cropSec);
    }

    // 4. Frame Style (Clean vs Polaroid)
    const frameSec = document.createElement('div');
    frameSec.className = 'ed-section';
    frameSec.innerHTML = `
      <span class="ed-label">Photo Frame</span>
      <div class="ed-segmented">
        <button type="button" class="ed-seg-btn ${photo.frame === 'clean' ? 'is-active' : ''}" data-val="clean">Clean</button>
        <button type="button" class="ed-seg-btn ${photo.frame === 'polaroid' ? 'is-active' : ''}" data-val="polaroid">Polaroid</button>
      </div>
    `;
    frameSec.querySelectorAll('.ed-seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        photo.frame = btn.dataset.val;
        this.callbacks.onPageContentChange?.(this.selectedPageIndex);
        this.renderBody();
      });
    });
    this.bodyEl.appendChild(frameSec);

    // 5. Gentle Tilt Angle (-2.5° to +2.5°)
    const tiltSec = document.createElement('div');
    tiltSec.className = 'ed-section';
    tiltSec.innerHTML = `<span class="ed-label">Gentle Tilt (Tactile Style) <button type="button" class="ed-mini-btn" id="ed-tilt-reset">0°</button></span>`;
    const tiltRow = document.createElement('div');
    tiltRow.className = 'ed-range-row';
    const tiltSlider = document.createElement('input');
    tiltSlider.type = 'range';
    tiltSlider.min = '-2.5';
    tiltSlider.max = '2.5';
    tiltSlider.step = '0.1';
    tiltSlider.value = String(photo.tilt || 0);
    const tiltVal = document.createElement('span');
    tiltVal.className = 'ed-range-val';
    tiltVal.textContent = `${Number(photo.tilt || 0).toFixed(1)}°`;

    tiltSlider.addEventListener('input', () => {
      photo.tilt = Number(tiltSlider.value);
      tiltVal.textContent = `${photo.tilt.toFixed(1)}°`;
      if (page.style === 'clean' && photo.tilt !== 0) {
        page.style = 'tactile';
      }
      this.callbacks.onPageContentChange?.(this.selectedPageIndex);
    });

    tiltRow.appendChild(tiltSlider);
    tiltRow.appendChild(tiltVal);
    tiltSec.appendChild(tiltRow);
    tiltSec.querySelector('#ed-tilt-reset').addEventListener('click', () => {
      photo.tilt = 0;
      this.callbacks.onPageContentChange?.(this.selectedPageIndex);
      this.renderBody();
    });
    this.bodyEl.appendChild(tiltSec);

    // 6. Washi Tape Accent
    const tapeSec = document.createElement('div');
    tapeSec.className = 'ed-section';
    tapeSec.innerHTML = `
      <span class="ed-label">Washi Tape Accent</span>
      <div class="ed-segmented">
        <button type="button" class="ed-seg-btn ${photo.tape === 'none' ? 'is-active' : ''}" data-val="none">None</button>
        <button type="button" class="ed-seg-btn ${photo.tape === 'top' ? 'is-active' : ''}" data-val="top">Top</button>
        <button type="button" class="ed-seg-btn ${photo.tape === 'corners' ? 'is-active' : ''}" data-val="corners">Corners</button>
        <button type="button" class="ed-seg-btn ${photo.tape === 'sides' ? 'is-active' : ''}" data-val="sides">Sides</button>
      </div>
    `;
    tapeSec.querySelectorAll('.ed-seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        photo.tape = btn.dataset.val;
        if (photo.tape !== 'none' && page.style === 'clean') {
          page.style = 'tactile';
        }
        this.callbacks.onPageContentChange?.(this.selectedPageIndex);
        this.renderBody();
      });
    });
    this.bodyEl.appendChild(tapeSec);

    // 7. Individual Photo Micro-Note
    const noteSec = document.createElement('div');
    noteSec.className = 'ed-section';
    noteSec.innerHTML = `<label class="ed-label" for="ed-photo-note">Photo Micro-Note (Optional)</label>`;
    const noteInput = document.createElement('input');
    noteInput.id = 'ed-photo-note';
    noteInput.type = 'text';
    noteInput.className = 'ed-input';
    noteInput.placeholder = 'Short handwritten note...';
    noteInput.value = photo.note || '';
    noteInput.addEventListener('input', () => {
      photo.note = noteInput.value;
      this.callbacks.onPageContentChange?.(this.selectedPageIndex);
    });
    noteSec.appendChild(noteInput);
    this.bodyEl.appendChild(noteSec);
  }

  _renderAllPagesTab() {
    const pages = this.config.pages;

    // Add Page row
    const addSec = document.createElement('div');
    addSec.className = 'ed-section';
    addSec.innerHTML = `<span class="ed-label">Add New Page</span>`;
    const addRow = document.createElement('div');
    addRow.className = 'ed-add-page-row';

    const addSelect = document.createElement('select');
    addSelect.className = 'ed-select';
    SWITCHABLE_TEMPLATES.forEach((tplId) => {
      const opt = document.createElement('option');
      opt.value = tplId;
      opt.textContent = TEMPLATES[tplId].label;
      addSelect.appendChild(opt);
    });

    const addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'ed-btn-primary';
    addBtn.style.flex = '0 0 auto';
    addBtn.textContent = '+ Add';
    addBtn.addEventListener('click', () => {
      const newPage = createDefaultPage(addSelect.value);
      // Insert right before Back Cover (or at end)
      const insertAt = Math.max(1, pages.length - 1);
      pages.splice(insertAt, 0, newPage);
      this.selectedPageIndex = insertAt;
      this.selectedSlotIndex = 0;
      this.callbacks.onStructureChange?.(insertAt);
      this.renderBody();
    });

    addRow.appendChild(addSelect);
    addRow.appendChild(addBtn);
    addSec.appendChild(addRow);
    this.bodyEl.appendChild(addSec);

    // Drag-to-reorder page list
    const listSec = document.createElement('div');
    listSec.className = 'ed-section';
    listSec.innerHTML = `<span class="ed-label">Pages (${pages.length}) · Drag to Reorder</span>`;

    const listEl = document.createElement('div');
    listEl.className = 'ed-page-list';

    pages.forEach((page, idx) => {
      const isCover = idx === 0 && page.template === 'cover';
      const isBack = idx === pages.length - 1 && page.template === 'back-cover';
      const locked = isCover || isBack;
      const tpl = TEMPLATES[page.template] || TEMPLATES['split-2-h'];

      let badge = idx % 2 === 1 ? `L · ${idx + 1}` : `R · ${idx + 1}`;
      if (isCover) badge = 'Cover';
      else if (isBack) badge = 'Back';

      const filledPhotos = (page.photos || []).filter((p) => p.src).length;
      const photoMeta = tpl.slots > 0 ? `${filledPhotos}/${tpl.slots} photos` : 'Text page';

      const item = document.createElement('div');
      item.className = `ed-page-item ${idx === this.selectedPageIndex ? 'is-active' : ''}`;
      item.draggable = !locked;
      item.dataset.index = String(idx);

      item.innerHTML = `
        <span class="ed-drag-handle" title="${locked ? 'Cover stays pinned' : 'Drag to reorder'}">${locked ? '·' : '⋮⋮'}</span>
        <span class="ed-page-badge">${badge}</span>
        <div class="ed-page-info">
          <div class="ed-page-name">${tpl.label}</div>
          <div class="ed-page-meta">${photoMeta} · ${page.style}</div>
        </div>
        <div class="ed-page-actions">
          ${!locked ? `<button type="button" class="ed-mini-btn" data-act="dup" title="Duplicate">Dup</button>` : ''}
          ${!locked && pages.length > 4 ? `<button type="button" class="ed-mini-btn is-danger" data-act="del" title="Delete">×</button>` : ''}
        </div>
      `;

      item.addEventListener('click', (e) => {
        if (e.target.closest('button')) return;
        this.selectedPageIndex = idx;
        this.selectedSlotIndex = 0;
        this.callbacks.onJumpToPage?.(idx);
        this.renderPageSwitcher();
        this.renderBody();
      });

      item.querySelector('[data-act="dup"]')?.addEventListener('click', (e) => {
        e.stopPropagation();
        const clone = structuredClone(page);
        clone.id = `page-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
        pages.splice(idx + 1, 0, clone);
        this.selectedPageIndex = idx + 1;
        this.callbacks.onStructureChange?.(idx + 1);
        this.renderBody();
      });

      item.querySelector('[data-act="del"]')?.addEventListener('click', (e) => {
        e.stopPropagation();
        pages.splice(idx, 1);
        const nextIdx = clamp(idx, 0, pages.length - 1);
        this.selectedPageIndex = nextIdx;
        this.callbacks.onStructureChange?.(nextIdx);
        this.renderBody();
      });

      if (!locked) {
        item.addEventListener('dragstart', (e) => {
          this.dragSourceIndex = idx;
          item.classList.add('is-dragging');
          e.dataTransfer.effectAllowed = 'move';
        });
        item.addEventListener('dragend', () => {
          this.dragSourceIndex = null;
          item.classList.remove('is-dragging');
          listEl.querySelectorAll('.is-drop-target').forEach((n) => n.classList.remove('is-drop-target'));
        });
        item.addEventListener('dragover', (e) => {
          if (this.dragSourceIndex === null || this.dragSourceIndex === idx) return;
          e.preventDefault();
          item.classList.add('is-drop-target');
        });
        item.addEventListener('dragleave', () => {
          item.classList.remove('is-drop-target');
        });
        item.addEventListener('drop', (e) => {
          e.preventDefault();
          item.classList.remove('is-drop-target');
          if (this.dragSourceIndex === null || this.dragSourceIndex === idx) return;
          const [moved] = pages.splice(this.dragSourceIndex, 1);
          pages.splice(idx, 0, moved);
          this.selectedPageIndex = idx;
          this.callbacks.onStructureChange?.(idx);
          this.renderBody();
        });
      }

      listEl.appendChild(item);
    });

    listSec.appendChild(listEl);
    this.bodyEl.appendChild(listSec);
  }

  async assignUploadedFile(pageIndex, slotIndex, file) {
    const page = this.config.pages[pageIndex];
    if (!page || !page.photos[slotIndex]) return;

    const { filename } = await savePhotoBlob(file);
    page.photos[slotIndex].src = filename;
    this.selectedPageIndex = pageIndex;
    this.selectedSlotIndex = slotIndex;
    this.callbacks.onPageContentChange?.(pageIndex);
    this.callbacks.onToast?.(`Photo "${filename}" added to draft`);
    this.renderBody();
  }
}
