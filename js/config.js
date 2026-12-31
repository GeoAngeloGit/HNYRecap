export const TEMPLATES = {
  cover: {
    id: 'cover',
    label: 'Front Cover',
    category: 'cover',
    slots: 1,
    density: 'hard',
    textFields: ['title', 'subtitle', 'date'],
    slotLabels: ['Cover Photo (Optional)'],
  },
  'inside-title': {
    id: 'inside-title',
    label: 'Inside Title Page',
    category: 'title',
    slots: 0,
    density: 'soft',
    textFields: ['title', 'note', 'date'],
    slotLabels: [],
  },
  'split-2-h': {
    id: 'split-2-h',
    label: '2-Photo Split (Left / Right)',
    category: 'collage',
    slots: 2,
    density: 'soft',
    textFields: ['caption', 'date'],
    slotLabels: ['Left Photo', 'Right Photo'],
  },
  'split-2-v': {
    id: 'split-2-v',
    label: '2-Photo Split (Top / Bottom)',
    category: 'collage',
    slots: 2,
    density: 'soft',
    textFields: ['caption', 'date'],
    slotLabels: ['Top Photo', 'Bottom Photo'],
  },
  'triptych-3': {
    id: 'triptych-3',
    label: '3-Photo Vertical Strip',
    category: 'collage',
    slots: 3,
    density: 'soft',
    textFields: ['caption', 'date'],
    slotLabels: ['Strip 1', 'Strip 2', 'Strip 3'],
  },
  'grid-2x2': {
    id: 'grid-2x2',
    label: '2×2 Grid',
    category: 'collage',
    slots: 4,
    density: 'soft',
    textFields: ['caption', 'date'],
    slotLabels: ['Top Left', 'Top Right', 'Bottom Left', 'Bottom Right'],
  },
  'asym-left': {
    id: 'asym-left',
    label: 'Asymmetric (Tall Left)',
    category: 'collage',
    slots: 3,
    density: 'soft',
    textFields: ['caption', 'date'],
    slotLabels: ['Tall Left', 'Top Right', 'Bottom Right'],
  },
  'asym-right': {
    id: 'asym-right',
    label: 'Asymmetric (Tall Right)',
    category: 'collage',
    slots: 3,
    density: 'soft',
    textFields: ['caption', 'date'],
    slotLabels: ['Top Left', 'Bottom Left', 'Tall Right'],
  },
  'closing-photo': {
    id: 'closing-photo',
    label: 'Featured Photo (Closing Left)',
    category: 'closing',
    slots: 1,
    density: 'soft',
    textFields: ['caption', 'date'],
    slotLabels: ['Featured Photo'],
  },
  'closing-letter': {
    id: 'closing-letter',
    label: 'Dedication Letter (Closing Right)',
    category: 'closing',
    slots: 0,
    density: 'soft',
    textFields: ['heading', 'body', 'signoff'],
    slotLabels: [],
  },
  'back-cover': {
    id: 'back-cover',
    label: 'Back Cover',
    category: 'cover',
    slots: 0,
    density: 'hard',
    textFields: ['note'],
    slotLabels: [],
  },
};

export const SWITCHABLE_TEMPLATES = [
  'inside-title',
  'split-2-h',
  'split-2-v',
  'triptych-3',
  'grid-2x2',
  'asym-left',
  'asym-right',
  'closing-photo',
  'closing-letter',
];

export const TEXT_HINTS = {
  title: 'Write title...',
  subtitle: 'Add subtitle...',
  date: 'Add date or year...',
  note: 'Add a short note...',
  caption: 'Add caption...',
  heading: 'Letter heading...',
  body: 'Write your letter here...',
  signoff: 'Sign-off...',
};

export function createDefaultPhoto(overrides = {}) {
  return {
    src: '',
    posX: 50,
    posY: 50,
    zoom: 1,
    tilt: 0,
    frame: 'clean',
    tape: 'none',
    note: '',
    ...overrides,
  };
}

export function createDefaultPage(templateId = 'split-2-h') {
  const tpl = TEMPLATES[templateId] || TEMPLATES['split-2-h'];
  const texts = {};
  for (const field of tpl.textFields) {
    texts[field] = '';
  }
  const photos = Array.from({ length: tpl.slots }, () => createDefaultPhoto());
  const page = {
    id: `page-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    template: tpl.id,
    style: 'clean',
    texts,
    photos,
  };
  if (tpl.id === 'closing-letter') {
    page.stationery = 'lined';
  }
  return page;
}

export function normalizePage(rawPage) {
  const tpl = TEMPLATES[rawPage?.template] || TEMPLATES['split-2-h'];
  const texts = {};
  for (const field of tpl.textFields) {
    texts[field] = typeof rawPage?.texts?.[field] === 'string' ? rawPage.texts[field] : '';
  }

  const rawPhotos = Array.isArray(rawPage?.photos) ? rawPage.photos : [];
  const photos = Array.from({ length: tpl.slots }, (_, idx) => {
    const p = rawPhotos[idx] || {};
    return createDefaultPhoto({
      src: typeof p.src === 'string' ? p.src : '',
      posX: Number.isFinite(Number(p.posX)) ? clamp(Number(p.posX), 0, 100) : 50,
      posY: Number.isFinite(Number(p.posY)) ? clamp(Number(p.posY), 0, 100) : 50,
      zoom: Number.isFinite(Number(p.zoom)) ? clamp(Number(p.zoom), 1, 2.5) : 1,
      tilt: Number.isFinite(Number(p.tilt)) ? clamp(Number(p.tilt), -2.5, 2.5) : 0,
      frame: p.frame === 'polaroid' ? 'polaroid' : 'clean',
      tape: ['none', 'top', 'corners', 'sides'].includes(p.tape) ? p.tape : 'none',
      note: typeof p.note === 'string' ? p.note : '',
    });
  });

  const normalized = {
    id: rawPage?.id || `page-${Math.random().toString(36).slice(2, 8)}`,
    template: tpl.id,
    style: rawPage?.style === 'tactile' ? 'tactile' : 'clean',
    texts,
    photos,
  };

  if (tpl.id === 'closing-letter') {
    normalized.stationery = rawPage?.stationery === 'clean' ? 'clean' : 'lined';
  }

  return normalized;
}

export function normalizeConfig(raw) {
  const pages = Array.isArray(raw?.pages) && raw.pages.length > 0
    ? raw.pages.map(normalizePage)
    : [createDefaultPage('cover'), createDefaultPage('inside-title'), createDefaultPage('split-2-h'), createDefaultPage('back-cover')];

  return {
    version: 1,
    meta: {
      albumTitle: typeof raw?.meta?.albumTitle === 'string' ? raw.meta.albumTitle : '',
      theme: 'warm-linen',
    },
    audio: {
      flipSfxPath: raw?.audio?.flipSfxPath || 'assets/audio/page-flip.mp3',
      backgroundMusicPath: raw?.audio?.backgroundMusicPath || 'assets/audio/background.mp3',
      useCustomFlipSfx: Boolean(raw?.audio?.useCustomFlipSfx),
    },
    pages,
  };
}

export function switchPageTemplate(page, newTemplateId) {
  const tpl = TEMPLATES[newTemplateId];
  if (!tpl) return page;

  // Preserve existing assigned photos where slots overlap
  const existingPhotos = Array.isArray(page.photos) ? page.photos : [];
  const nextPhotos = Array.from({ length: tpl.slots }, (_, idx) => {
    if (existingPhotos[idx]) {
      return { ...createDefaultPhoto(), ...existingPhotos[idx] };
    }
    return createDefaultPhoto();
  });

  // Preserve overlapping text fields
  const nextTexts = {};
  for (const field of tpl.textFields) {
    nextTexts[field] = typeof page.texts?.[field] === 'string' ? page.texts[field] : '';
  }

  const updated = {
    ...page,
    template: tpl.id,
    texts: nextTexts,
    photos: nextPhotos,
  };

  if (tpl.id === 'closing-letter') {
    updated.stationery = page.stationery || 'lined';
  } else {
    delete updated.stationery;
  }

  return updated;
}

export async function loadConfigFromFile() {
  const res = await fetch(`./config/pages.json?t=${Date.now()}`, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`Failed to load config/pages.json (${res.status})`);
  }
  const raw = await res.json();
  return normalizeConfig(raw);
}

export function serializeConfigForExport(config) {
  const clean = normalizeConfig(config);
  return JSON.stringify(clean, null, 2);
}

export function getReferencedPhotoFiles(config) {
  const files = new Set();
  for (const page of config.pages || []) {
    for (const photo of page.photos || []) {
      if (photo.src && !photo.src.startsWith('http') && !photo.src.startsWith('data:')) {
        files.add(photo.src);
      }
    }
  }
  return Array.from(files);
}

export function clamp(val, min, max) {
  return Math.min(max, Math.max(min, val));
}
