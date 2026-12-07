/**
 * SVG primitives that scenes can use without an image file. They are drawn with
 * `currentColor` so the player's theme controls the palette. Labels live in the
 * scene, not in the drawing, so every primitive is decorative here.
 */
const BUILTIN_ASSETS: Record<string, string> = {
  document: `<svg viewBox="0 0 160 120" aria-hidden="true" focusable="false">
    <path d="M42 12h52l24 24v72a6 6 0 0 1-6 6H42a6 6 0 0 1-6-6V18a6 6 0 0 1 6-6Z" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/>
    <path d="M94 12v24h24" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/>
    <path d="M54 60h52M54 74h52M54 88h34" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
  </svg>`,
  person: `<svg viewBox="0 0 160 120" aria-hidden="true" focusable="false">
    <circle cx="80" cy="42" r="18" fill="none" stroke="currentColor" stroke-width="3"/>
    <path d="M48 104c0-18 14-30 32-30s32 12 32 30" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>
    <path d="M64 98h32" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
  </svg>`,
  counter: `<svg viewBox="0 0 160 120" aria-hidden="true" focusable="false">
    <path d="M18 52h124v12H18z" fill="currentColor" opacity="0.18"/>
    <path d="M18 52h124M26 64v38M134 64v38" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>
    <path d="M54 46h52v18H54z" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/>
  </svg>`,
  tray: `<svg viewBox="0 0 160 120" aria-hidden="true" focusable="false">
    <path d="M28 58h104l-10 34H38Z" fill="currentColor" opacity="0.16"/>
    <path d="M28 58h104l-10 34H38Z" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/>
    <path d="M46 58v-12h68v12" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/>
  </svg>`,
  box: `<svg viewBox="0 0 160 120" aria-hidden="true" focusable="false">
    <path d="M28 46h104v52H28z" fill="currentColor" opacity="0.14"/>
    <path d="M28 46h104v52H28zM24 34h112v12H24z" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/>
    <path d="M68 76h24" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
  </svg>`,
  tab: `<svg viewBox="0 0 160 120" aria-hidden="true" focusable="false">
    <path d="M24 70V44a6 6 0 0 1 6-6h42l10 12h48a6 6 0 0 1 6 6v14Z" fill="currentColor" opacity="0.16"/>
    <path d="M24 70V44a6 6 0 0 1 6-6h42l10 12h48a6 6 0 0 1 6 6v14Z" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/>
    <path d="M24 70h112v22H24z" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/>
  </svg>`,
  marker: `<svg viewBox="0 0 160 120" aria-hidden="true" focusable="false">
    <path d="M80 16c17 0 30 13 30 30 0 23-30 58-30 58S50 69 50 46c0-17 13-30 30-30Z" fill="currentColor" opacity="0.16"/>
    <path d="M80 16c17 0 30 13 30 30 0 23-30 58-30 58S50 69 50 46c0-17 13-30 30-30Z" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/>
    <circle cx="80" cy="46" r="10" fill="none" stroke="currentColor" stroke-width="3"/>
  </svg>`,
  sticker: `<svg viewBox="0 0 160 120" aria-hidden="true" focusable="false">
    <circle cx="80" cy="60" r="38" fill="currentColor" opacity="0.14"/>
    <circle cx="80" cy="60" r="38" fill="none" stroke="currentColor" stroke-width="3"/>
    <path d="m80 34 7 15 16 2-12 11 3 16-14-8-14 8 3-16-12-11 16-2Z" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/>
  </svg>`,
  arrow: `<svg viewBox="0 0 160 120" aria-hidden="true" focusable="false">
    <path d="M22 60h108" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
    <path d="m112 42 22 18-22 18" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,
};

export function builtinAssetSvg(id: string): string | undefined {
  return BUILTIN_ASSETS[id];
}

export function isBuiltinAsset(id: string): boolean {
  return Object.prototype.hasOwnProperty.call(BUILTIN_ASSETS, id);
}
