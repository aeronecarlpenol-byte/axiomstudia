const paths = {
  file: '<path d="M6 2h8l5 5v15H5V2h1m8 0v6h5m-10 5h6m-6 4h4"/>',
  playlist: '<path d="M3 5h18M3 11h10M3 17h7m5-4 6 4-6 4z"/>',
  video: '<rect x="2" y="4" width="20" height="16" rx="3"/><path d="m10 8 6 4-6 4z"/>',
  link: '<path d="m10 14 4-4m-5 0-3 3a4 4 0 0 0 6 6l3-3m0-2 3-3a4 4 0 0 0-6-6L9 8"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M7 2v6m10-6v6"/>',
  chart: '<path d="M3 3v18h18M8 16v-4m5 4V6m5 10V9"/>',
  timer: '<circle cx="12" cy="14" r="8"/><path d="M9 2h6m-3 0v4m0 4v4m6-6 2-2"/>'
};

export function icon(name) {
  return `<svg data-icon="${name}" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`;
}
