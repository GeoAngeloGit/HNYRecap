import {
  loadConfigFromFile,
  normalizeConfig,
  serializeConfigForExport,
  getReferencedPhotoFiles,
} from './config.js';
import {
  initStorage,
  loadDraftConfig,
  saveDraftConfig,
  getUploadedPhotoNames,
  clearAllDrafts,
} from './storage.js';
import { AudioController } from './audio.js';
import { FlipbookEngine } from './flipbook.js';
import { ToolbarController } from './toolbar.js';
import { LayoutEditor } from './editor.js';

let config = null;
let isEditMode = false;
let saveTimer = null;

function showToast(message, durationMs = 3200) {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 0.25s ease';
    setTimeout(() => el.remove(), 260);
  }, durationMs);
}

async function bootstrap() {
  const isLocalHost = ['localhost', '127.0.0.1', ''].includes(window.location.hostname);
  const editParam = new URLSearchParams(window.location.search).get('edit') === '1';
  let canEdit = isLocalHost || editParam;

  if (canEdit) {
    await initStorage();
    const draft = await loadDraftConfig();
    config = draft ? normalizeConfig(draft) : await loadConfigFromFile();
  } else {
    config = await loadConfigFromFile();
  }

  if (config.meta?.readOnly) {
    canEdit = false;
  }

  if (!canEdit) {
    document.body.classList.add('view-only');
  }

  const audio = new AudioController(config.audio);

  const stageEl = document.getElementById('stage-wrapper');
  const mountEl = document.getElementById('flipbook-mount');
  const editorDrawerEl = document.getElementById('editor-drawer');

  let toolbar = null;
  let editor = null;

  const scheduleDraftSave = () => {
    clearTimeout(saveTimer);
    if (editor) editor.setDraftStatus('Saving draft...');
    saveTimer = setTimeout(async () => {
      await saveDraftConfig(config);
      if (editor) editor.setDraftStatus('Draft saved locally in browser');
    }, 280);
  };

  const flipbook = new FlipbookEngine(mountEl, stageEl, {
    onReady: (pageIdx, total) => {
      toolbar?.updatePageState(pageIdx, total);
      toolbar?.renderThumbnails(config.pages, pageIdx);
      const visible = flipbook.getVisiblePageIndices();
      editor?.setState({
        config,
        visiblePageIndices: visible,
        selectedPageIndex: visible[0] ?? pageIdx,
      });
    },
    onFlip: (pageIdx, total) => {
      audio.playFlip();
      toolbar?.updatePageState(pageIdx, total);
      const visible = flipbook.getVisiblePageIndices();
      editor?.setState({
        config,
        visiblePageIndices: visible,
        selectedPageIndex: visible.includes(editor.selectedPageIndex)
          ? editor.selectedPageIndex
          : visible[0] ?? pageIdx,
      });
      flipbook.setSelectedTarget(
        isEditMode
          ? { pageIndex: editor.selectedPageIndex, slotIndex: editor.selectedSlotIndex }
          : null
      );
    },
    onSlotSelect: (pageIndex, slotIndex) => {
      if (!isEditMode) return;
      editor?.selectSlot(pageIndex, slotIndex);
    },
    onPageSelect: (pageIndex) => {
      if (!isEditMode) return;
      editor?.selectPage(pageIndex);
    },
    onSlotFileDrop: async (pageIndex, slotIndex, file) => {
      if (!isEditMode) return;
      await editor?.assignUploadedFile(pageIndex, slotIndex, file);
    },
  });

  const setEditMode = (next) => {
    if (!canEdit) return;
    isEditMode = Boolean(next);
    document.body.classList.toggle('edit-mode', isEditMode);
    toolbar.setEditModeActive(isEditMode);
    flipbook.setEditMode(isEditMode);

    if (isEditMode) {
      toolbar.resetZoom();
      toolbar.setThumbDrawerOpen(false);
      toolbar.setAudioPopoverOpen(false);
      const visible = flipbook.getVisiblePageIndices();
      const targetPage = visible.includes(editor.selectedPageIndex)
        ? editor.selectedPageIndex
        : visible[0] ?? 0;
      editor.setState({ config, visiblePageIndices: visible, selectedPageIndex: targetPage });
      flipbook.setSelectedTarget({ pageIndex: targetPage, slotIndex: editor.selectedSlotIndex });
    } else {
      flipbook.setSelectedTarget(null);
    }
  };

  toolbar = new ToolbarController(
    {
      btnPrev: document.getElementById('tb-prev'),
      btnNext: document.getElementById('tb-next'),
      stagePrev: document.getElementById('stage-nav-prev'),
      stageNext: document.getElementById('stage-nav-next'),
      slider: document.getElementById('tb-slider'),
      pageCounter: document.getElementById('tb-page-counter'),
      btnThumbs: document.getElementById('tb-thumbs'),
      btnThumbsClose: document.getElementById('thumb-drawer-close'),
      thumbDrawer: document.getElementById('thumb-drawer'),
      thumbStrip: document.getElementById('thumb-strip'),
      btnZoomOut: document.getElementById('tb-zoom-out'),
      btnZoomIn: document.getElementById('tb-zoom-in'),
      btnZoomReset: document.getElementById('tb-zoom-reset'),
      zoomLabel: document.getElementById('tb-zoom-label'),
      zoomViewport: document.getElementById('zoom-viewport'),
      zoomLayer: document.getElementById('zoom-layer'),
      btnFullscreen: document.getElementById('tb-fullscreen'),
      btnAudio: document.getElementById('tb-audio'),
      audioPopover: document.getElementById('audio-popover'),
      toggleSfx: document.getElementById('audio-sfx-toggle'),
      btnMusicToggle: document.getElementById('audio-music-toggle'),
      musicVolume: document.getElementById('audio-music-volume'),
      audioStatus: document.getElementById('audio-status-note'),
      btnEdit: document.getElementById('tb-edit'),
    },
    {
      flipbook,
      audio,
      onToggleEdit: () => setEditMode(!isEditMode),
      onJumpToPage: (targetIdx) => {
        flipbook.turnToPage(targetIdx);
      },
    }
  );

  editor = new LayoutEditor(editorDrawerEl, {
    onClose: () => setEditMode(false),
    onSelectionChange: (target) => {
      if (isEditMode) {
        flipbook.setSelectedTarget(target);
      }
    },
    onPageContentChange: (pageIndex) => {
      flipbook.refreshPage(pageIndex);
      toolbar.renderThumbnails(config.pages, flipbook.getCurrentPageIndex());
      scheduleDraftSave();
    },
    onStructureChange: (targetPageIndex) => {
      flipbook.rebuildWithPages(config.pages, targetPageIndex);
      toolbar.renderThumbnails(config.pages, targetPageIndex);
      toolbar.updatePageState(targetPageIndex, config.pages.length);
      const visible = flipbook.getVisiblePageIndices();
      editor.setState({ config, visiblePageIndices: visible, selectedPageIndex: targetPageIndex });
      flipbook.setSelectedTarget(
        isEditMode ? { pageIndex: targetPageIndex, slotIndex: 0 } : null
      );
      scheduleDraftSave();
    },
    onJumpToPage: (pageIndex) => {
      flipbook.turnToPage(pageIndex);
    },
    onToast: (msg) => showToast(msg),
    onExport: () => {
      const jsonText = serializeConfigForExport(config);
      const blob = new Blob([jsonText], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'pages.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      const uploaded = getUploadedPhotoNames();
      const referenced = getReferencedPhotoFiles(config).filter((f) => uploaded.includes(f));
      if (referenced.length > 0) {
        showToast(
          `Exported pages.json! Copy ${referenced.length} uploaded photo(s) into assets/photos/ before publishing.`,
          4800
        );
      } else {
        showToast('Exported config/pages.json!');
      }
    },
    onReset: async () => {
      const confirmed = window.confirm(
        'Reset all local edits and uploaded draft photos back to config/pages.json?'
      );
      if (!confirmed) return;
      await clearAllDrafts();
      config = await loadConfigFromFile();
      flipbook.rebuildWithPages(config.pages, 0);
      const visible = flipbook.getVisiblePageIndices();
      editor.setState({ config, visiblePageIndices: visible, selectedPageIndex: 0, selectedSlotIndex: 0 });
      editor.setDraftStatus('Loaded from config/pages.json');
      showToast('Reset to config/pages.json');
    },
  });

  // Mount the flipbook
  flipbook.mount(config.pages, 0);

  // Keyboard navigation (disabled when typing in inputs/textareas)
  document.addEventListener('keydown', (e) => {
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    if (e.key === 'ArrowRight') {
      e.preventDefault();
      flipbook.flipNext();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      flipbook.flipPrev();
    } else if (e.key === 'Escape') {
      toolbar.setThumbDrawerOpen(false);
      toolbar.setAudioPopoverOpen(false);
      if (toolbar.zoom > 1) toolbar.resetZoom();
    }
  });
}

bootstrap().catch((err) => {
  console.error('Scrapbook initialization error:', err);
  showToast('Could not load config/pages.json. Serve this folder over HTTP.');
});
