// Entry point: mounts the workspace app. The retired local mockup lives on only in the v0.1.0-mockup tag.
import {mountWorkspace} from './workspace.mjs';
const app = document.querySelector('#app');
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ICONS = {
  image:'<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/>',
  back:'<path d="M20 12H4m6-6-6 6 6 6"/>',
  down:'<path d="m6 9 6 6 6-6"/>',
  swap:'<path d="M5 8h13l-3-3M19 16H6l3 3"/>',
  unlink:'<path d="M9.5 14.5 8 16a3.5 3.5 0 0 1-5-5l1.5-1.5M14.5 9.5 16 8a3.5 3.5 0 0 1 5 5l-1.5 1.5M8 4l1 2.5M4 8l2.5 1M16 20l-1-2.5M20 16l-2.5-1"/>',
  trash:'<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  link:'<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  quote:'<path d="M5 8h5v5c0 3-2 4.5-4 5M14 8h5v5c0 3-2 4.5-4 5"/>',
  up:'<path d="m6 15 6-6 6 6"/>',
  branch:'<circle cx="6" cy="4" r="2"/><circle cx="6" cy="20" r="2"/><circle cx="18" cy="5" r="2"/><path d="M6 6v12m0-5h5a7 7 0 0 0 7-6"/>',
  report:'<path d="M14 2H5v20h14V7l-5-5Zm0 0v6h5M8 12h8m-8 4h5"/>',
  projects:'<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
  settings:'<path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="3" fill="white"/><circle cx="15" cy="17" r="3" fill="white"/>',
  language:'<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
  problem:'<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3"/>',
  subject:'<circle cx="9" cy="7" r="3"/><path d="M3 20v-3a6 6 0 0 1 12 0v3m1-16a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5v2"/>',
  context:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  observation:'<path d="m12 3 10 18H2L12 3Z"/><path d="M12 9v4m0 4v.1"/>',
  solution:'<path d="M8 15a7 7 0 1 1 8 0l-1 3H9l-1-3Zm1 6h6m-6-3h6"/>',
  evidence:'<path d="M14 2H5v20h14V7l-5-5Zm0 0v6h5M8 12h5m-5 4h8"/>',
  decision:'<circle cx="12" cy="12" r="9"/><path d="m7 12 3 3 7-7"/>',
  game:'<path d="M7 8h10a3 3 0 0 1 3 2l2 8a2 2 0 0 1-3 2l-4-3H9l-4 3a2 2 0 0 1-3-2l2-8a3 3 0 0 1 3-2Z"/><path d="M7 11v5m-2-2.5h4m7-1.5h.01m3 3h.01"/>',
  map:'<circle cx="5" cy="12" r="3"/><circle cx="19" cy="5" r="3"/><circle cx="19" cy="19" r="3"/><path d="m8 11 8-5m-8 7 8 5"/>',
  session:'<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 9h8m-8 6h5M9 2v4m6-4v4"/>',
  refresh:'<path d="M20 7v5h-5M4 17v-5h5"/><path d="M6 6a8 8 0 0 1 14 6M4 12a8 8 0 0 0 14 6"/>',
  history:'<path d="M3 10a9 9 0 1 1 1 8M3 3v7h7m2-4v6l4 2"/>',
  copy:'<path d="M9 9h11v11H9zM5 15H4V4h11v1"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',minus:'<path d="M5 12h14"/>',close:'<path d="m6 6 12 12M6 18 18 6"/>',
  fit:'<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5M9 9h6v6H9z"/>',
  align:'<rect x="2" y="4" width="5" height="6" rx="1"/><rect x="10" y="14" width="5" height="6" rx="1"/><rect x="18" y="4" width="4" height="6" rx="1"/><path d="M7 7h5v7m3 3h5v-7"/>',
  move:'<path d="M12 3v18M3 12h18m-12-6 3-3 3 3m-6 12 3 3 3-3M6 9l-3 3 3 3m12-6 3 3-3 3"/>',
  file:'<path d="M14 2H5v20h14V7l-5-5Zm0 0v6h5M8 12h8m-8 4h5"/>',
  edit:'<path d="m15 4 5 5M4 20l5-1L21 7l-5-5L4 14v6Z"/>',
  highlighter:'<path d="m14 3 7 7-9 9H5v-7l9-9ZM5 16l3 3m-5 2h8m3-14 3 3"/>',
  next:'<path d="M4 12h16m-6-6 6 6-6 6"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 16v-4m0-4h.01"/>',
  check:'<path d="m5 12 4 4L20 5"/>',triangle:'<path d="M12 5 4.5 18.5h15z"/>',alert:'<circle cx="12" cy="12" r="9"/><path d="M12 7v6m0 4v.1"/>',
  spark:'<path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5L12 3Z"/>'
};
const icon=name=>`<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]||ICONS.map}</svg>`;
mountWorkspace({app,icon,esc});
