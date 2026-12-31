import { TEMPLATES, TEXT_HINTS } from './config.js';
import { resolvePhotoUrl } from './storage.js';

const PHOTO_ICON_SVG = `
<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <rect x="3" y="4" width="18" height="16" rx="2"></rect>
  <circle cx="8.5" cy="9.5" r="1.5"></circle>
  <path d="M21 15l-5-5L5 20"></path>
</svg>`;

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderTextField(tag, className, value, hintKey) {
  const trimmed = (value || '').trim();
  const isEmpty = trimmed.length === 0;
  const display = isEmpty ? (TEXT_HINTS[hintKey] || '') : value;
  const emptyCls = isEmpty ? ' is-empty-field' : '';
  return `<${tag} class="${className}${emptyCls}" data-text-field="${hintKey}">${escapeHtml(display)}</${tag}>`;
}

function renderTapeMarkup(tape) {
  if (tape === 'top') {
    return `<span class="washi-tape washi-tape-top" aria-hidden="true"></span>`;
  }
  if (tape === 'corners') {
    return `
      <span class="washi-tape washi-tape-corner-tl" aria-hidden="true"></span>
      <span class="washi-tape washi-tape-corner-br" aria-hidden="true"></span>
    `;
  }
  if (tape === 'sides') {
    return `
      <span class="washi-tape washi-tape-side-l" aria-hidden="true"></span>
      <span class="washi-tape washi-tape-side-r" aria-hidden="true"></span>
    `;
  }
  return '';
}

function renderPhotoSlot(photo, slotIndex, slotLabel, pageIndex, selectedTarget) {
  const url = resolvePhotoUrl(photo.src);
  const frameCls = photo.frame === 'polaroid' ? 'frame-polaroid' : 'frame-clean';
  const isSelected =
    selectedTarget &&
    selectedTarget.pageIndex === pageIndex &&
    selectedTarget.slotIndex === slotIndex;
  const selectedCls = isSelected ? ' is-selected-slot' : '';
  const tilt = Number(photo.tilt || 0);
  const posX = Number(photo.posX ?? 50);
  const posY = Number(photo.posY ?? 50);
  const zoom = Number(photo.zoom ?? 1);

  const mediaHtml = url
    ? `<img class="photo-img" src="${escapeHtml(url)}" alt="${escapeHtml(photo.note || slotLabel || 'Photo')}" draggable="false" style="--pos-x:${posX}%;--pos-y:${posY}%;--photo-zoom:${zoom};" />`
    : `<div class="photo-placeholder">
         ${PHOTO_ICON_SVG}
         <span class="photo-placeholder-label">${escapeHtml(slotLabel || `Photo ${slotIndex + 1}`)}</span>
       </div>`;

  const noteTrimmed = (photo.note || '').trim();
  const noteEmptyCls = noteTrimmed ? '' : ' is-empty-field';
  const noteDisplay = noteTrimmed || 'Add note...';
  const noteHtml = `<div class="photo-micro-note${noteEmptyCls}">${escapeHtml(noteDisplay)}</div>`;

  return `
    <div
      class="photo-slot ${frameCls}${selectedCls}"
      data-page-index="${pageIndex}"
      data-slot-index="${slotIndex}"
      style="--photo-tilt:${tilt}deg;"
    >
      ${renderTapeMarkup(photo.tape)}
      <div class="photo-frame">
        <div class="photo-media-box">
          ${mediaHtml}
        </div>
        ${noteHtml}
      </div>
    </div>
  `;
}

function renderCaptionStrip(texts) {
  const hasCaption = (texts?.caption || '').trim().length > 0;
  const hasDate = (texts?.date || '').trim().length > 0;
  const stripEmptyCls = !hasCaption && !hasDate ? ' is-strip-empty' : '';

  return `
    <div class="page-caption-strip${stripEmptyCls}">
      ${renderTextField('span', 'page-caption-text', texts?.caption, 'caption')}
      ${renderTextField('span', 'page-date-text', texts?.date, 'date')}
    </div>
  `;
}

export function renderPageInnerHTML(page, pageIndex, selectedTarget = null) {
  const tpl = TEMPLATES[page.template] || TEMPLATES['split-2-h'];
  const texts = page.texts || {};
  const photos = page.photos || [];

  switch (tpl.id) {
    case 'cover': {
      const coverPhoto = photos[0];
      const hasCoverPhoto = Boolean(coverPhoto && coverPhoto.src);
      const coverPhotoWrapCls = hasCoverPhoto ? '' : ' is-empty-field';
      const coverPhotoHtml = coverPhoto
        ? `<div class="cover-photo-wrap${coverPhotoWrapCls}">
             ${renderPhotoSlot(coverPhoto, 0, tpl.slotLabels[0], pageIndex, selectedTarget)}
           </div>`
        : '';

      return `
        <div class="page-inner">
          <div class="cover-frame">
            ${coverPhotoHtml}
            <div class="cover-text-block">
              ${renderTextField('h1', 'cover-title', texts.title, 'title')}
              ${renderTextField('p', 'cover-subtitle', texts.subtitle, 'subtitle')}
              ${renderTextField('p', 'cover-date', texts.date, 'date')}
            </div>
          </div>
        </div>
      `;
    }

    case 'inside-title':
      return `
        <div class="page-inner">
          <div class="inside-title-block">
            <div class="inside-ornament" aria-hidden="true"></div>
            ${renderTextField('h2', 'inside-title-heading', texts.title, 'title')}
            ${renderTextField('p', 'inside-title-note', texts.note, 'note')}
            ${renderTextField('p', 'inside-title-date', texts.date, 'date')}
            <div class="inside-ornament" aria-hidden="true"></div>
          </div>
        </div>
      `;

    case 'closing-letter': {
      const linedCls = page.stationery === 'clean' ? 'is-clean' : 'is-lined';
      return `
        <div class="page-inner">
          <div class="letter-sheet ${linedCls}">
            ${renderTextField('h3', 'letter-heading', texts.heading, 'heading')}
            ${renderTextField('div', 'letter-body', texts.body, 'body')}
            ${renderTextField('p', 'letter-signoff', texts.signoff, 'signoff')}
          </div>
        </div>
      `;
    }

    case 'back-cover':
      return `
        <div class="page-inner">
          <div class="back-cover-frame">
            ${renderTextField('p', 'back-cover-note', texts.note, 'note')}
          </div>
        </div>
      `;

    default: {
      // Collage pages & closing-photo
      const slotsHtml = photos
        .map((photo, idx) => renderPhotoSlot(photo, idx, tpl.slotLabels[idx], pageIndex, selectedTarget))
        .join('');

      return `
        <div class="page-inner">
          <div class="collage-grid">
            ${slotsHtml}
          </div>
          ${renderCaptionStrip(texts)}
        </div>
      `;
    }
  }
}

export function createPageElement(page, pageIndex, selectedTarget = null) {
  const tpl = TEMPLATES[page.template] || TEMPLATES['split-2-h'];
  const el = document.createElement('div');
  applyPageElementClasses(el, page, pageIndex, tpl, selectedTarget);
  el.dataset.pageId = page.id;
  el.dataset.pageIndex = String(pageIndex);
  el.dataset.density = tpl.density === 'hard' ? 'hard' : 'soft';
  el.innerHTML = renderPageInnerHTML(page, pageIndex, selectedTarget);
  attachImageErrorFallback(el);
  return el;
}

export function updatePageElement(el, page, pageIndex, selectedTarget = null) {
  const tpl = TEMPLATES[page.template] || TEMPLATES['split-2-h'];
  // Preserve StPageFlip positional classes (--left, --right, --hard, --simple, etc.)
  const stfClasses = Array.from(el.classList).filter((c) => c.startsWith('--') || c.startsWith('stf'));
  el.className = '';
  for (const c of stfClasses) el.classList.add(c);
  applyPageElementClasses(el, page, pageIndex, tpl, selectedTarget);
  el.dataset.pageId = page.id;
  el.dataset.pageIndex = String(pageIndex);
  el.dataset.density = tpl.density === 'hard' ? 'hard' : 'soft';
  el.innerHTML = renderPageInnerHTML(page, pageIndex, selectedTarget);
  attachImageErrorFallback(el);
}

function applyPageElementClasses(el, page, pageIndex, tpl, selectedTarget) {
  el.classList.add('scrapbook-page', `tpl-${tpl.id}`, `style-${page.style || 'clean'}`);
  if (tpl.density === 'hard') {
    el.classList.add('is-hard-cover');
  }
  if (selectedTarget && selectedTarget.pageIndex === pageIndex) {
    el.classList.add('is-selected-page');
  }
}

function attachImageErrorFallback(rootEl) {
  rootEl.querySelectorAll('img.photo-img').forEach((img) => {
    img.addEventListener('error', () => {
      const box = img.parentElement;
      if (!box) return;
      const label = img.getAttribute('alt') || 'Missing photo';
      box.innerHTML = `
        <div class="photo-placeholder">
          ${PHOTO_ICON_SVG}
          <span class="photo-placeholder-label">${escapeHtml(label)}</span>
        </div>
      `;
    });
  });
}

/**
 * Lightweight mini-preview HTML for the Thumbnail Strip Drawer
 */
export function renderThumbnailPreview(page) {
  const tpl = TEMPLATES[page.template] || TEMPLATES['split-2-h'];
  const photos = page.photos || [];

  if (tpl.id === 'inside-title' || tpl.id === 'back-cover') {
    return `
      <div class="thumb-mini thumb-mini-text">
        <span class="thumb-line thumb-line-lg"></span>
        <span class="thumb-line thumb-line-sm"></span>
      </div>
    `;
  }

  if (tpl.id === 'closing-letter') {
    return `
      <div class="thumb-mini thumb-mini-letter">
        <span class="thumb-line"></span>
        <span class="thumb-line"></span>
        <span class="thumb-line"></span>
        <span class="thumb-line thumb-line-sm"></span>
      </div>
    `;
  }

  const cells = photos
    .map((p) => {
      const url = resolvePhotoUrl(p.src);
      if (url) {
        return `<div class="thumb-cell has-img" style="background-image:url('${escapeHtml(url)}');background-position:${p.posX ?? 50}% ${p.posY ?? 50}%;"></div>`;
      }
      return `<div class="thumb-cell"></div>`;
    })
    .join('');

  return `<div class="thumb-mini thumb-grid-${tpl.id}">${cells}</div>`;
}
