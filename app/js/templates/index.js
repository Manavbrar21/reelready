// Each template is just settings; add a template by adding an object here.
export const TEMPLATES = [
  {
    id: 'bold-yellow', name: 'Bold Yellow',
    caption: { font: '800 78px "Arial Black", Impact, sans-serif', size: 78, color: '#ffffff', highlight: '#ffd400', stroke: '#000000', position: 'lower', uppercase: true },
    title: { bg: '#ffd400', color: '#111111', font: '800 70px "Arial Black", Impact, sans-serif' },
    brollEvery: 6, zoomPunch: true, zoomScale: 1.15
  },
  {
    id: 'clean-pro', name: 'Clean Pro',
    caption: { font: '700 64px -apple-system, "Helvetica Neue", Arial, sans-serif', size: 64, color: '#ffffff', highlight: '#7cc4ff', stroke: 'rgba(0,0,0,0.6)', position: 'lower', uppercase: false },
    title: { bg: 'rgba(15,15,18,0.85)', color: '#ffffff', font: '700 62px -apple-system, "Helvetica Neue", Arial, sans-serif' },
    brollEvery: 8, zoomPunch: true, zoomScale: 1.1
  },
  {
    id: 'minimal', name: 'Minimal',
    caption: { font: '600 56px -apple-system, "Helvetica Neue", Arial, sans-serif', size: 56, color: '#ffffff', highlight: '#ffffff', stroke: 'rgba(0,0,0,0.5)', position: 'lower', uppercase: false },
    title: { bg: 'rgba(255,255,255,0.92)', color: '#111111', font: '600 56px -apple-system, "Helvetica Neue", Arial, sans-serif' },
    brollEvery: 0, zoomPunch: true, zoomScale: 1.08
  },
  {
    id: 'punchy', name: 'Punchy',
    caption: { font: '900 92px Impact, "Arial Black", sans-serif', size: 92, color: '#ffffff', highlight: '#ff3b5c', stroke: '#000000', position: 'center', uppercase: true },
    title: { bg: '#ff3b5c', color: '#ffffff', font: '900 76px Impact, "Arial Black", sans-serif' },
    brollEvery: 5, zoomPunch: true, zoomScale: 1.22
  }
];
export const templateById = id => TEMPLATES.find(t => t.id === id) || TEMPLATES[0];
