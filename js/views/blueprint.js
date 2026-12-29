// Decorative study schematic. The ink and page fills follow the active palette.
export const blueprint = `
<svg class="study-blueprint" viewBox="0 0 420 220" fill="none" stroke="currentColor" stroke-linejoin="round" aria-hidden="true">
  <defs>
    <pattern id="dots" width="12" height="12" patternUnits="userSpaceOnUse">
      <circle cx="6" cy="6" r=".8" fill="currentColor" stroke="none"/>
    </pattern>
    <g id="leaf">
      <path d="M0 0Q48-30 107-17L118 74Q54 60 0 87Z" fill="var(--bg-card)"/>
      <path d="M109-12 122 78Q54 65 0 90M114-8 127 83Q58 70 0 94"/>
    </g>
    <path id="trace" d="M0 102H54L83 73H137L173 37H201M213 37H295L319 61H377L395 43H420"/>
  </defs>
  <path fill="url(#dots)" opacity=".17" stroke="none" d="M0 0h420v220H0z"/>
  <g opacity=".4">
    <circle cx="207" cy="111" r="98" stroke-dasharray="1 5" stroke-width="4"/>
    <circle cx="207" cy="111" r="92"/>
    <path d="M20 110H58L87 81H332L344 93H420M343 146H371L399 174H420M54 173H75L89 187H140M0 128H43"/>
    <use href="#trace"/>
  </g>
  <use href="#trace" class="signal" stroke-width="2"/>
  <g transform="translate(207 90)" stroke-width="1.35">
    <use href="#leaf"/><use href="#leaf" transform="scale(-1 1)"/>
    <path d="M-92 0Q-56-7-23 6M-90 10Q-59 4-21 16M-87 41Q-52 36-18 48M-86 51Q-50 46-31 53" opacity=".57"/>
    <path d="M20 57V0M14 30H100" opacity=".65"/>
    <path d="M20 30C35-38 46 98 61 30S87 98 101 30" stroke-width="2"/>
    <text x="-89" y="32" fill="currentColor" stroke="none" style="font: 20px var(--font-script)">∫ f(x) dx</text>
  </g>
  <g transform="translate(207 37)">
    <path d="M-9-12V-20M0-12V-20M9-12V-20M-9 12V20M0 12V20M9 12V20M-21-6H21M-21 0H21M-21 6H21"/>
    <rect x="-14" y="-14" width="28" height="28" rx="3" fill="var(--bg-card)"/>
    <rect x="-8" y="-8" width="16" height="16" rx="2" fill="var(--selected-surface)"/>
  </g>
  <g fill="currentColor"><circle cx="43" cy="128" r="2"/><circle cx="54" cy="173" r="2"/><circle cx="371" cy="146" r="2"/><circle cx="319" cy="61" r="2"/><circle cx="83" cy="73" r="2"/></g>
</svg>`;
