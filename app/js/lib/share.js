export function buildShareText({ caption, hashtags = [] }) {
  const tags = hashtags.map(t => '#' + String(t).replace(/^#+/, '').replace(/\s+/g, '')).filter(t => t.length > 1).join(' ');
  return tags ? `${caption}\n\n${tags}` : caption;
}

export const feedbackLink = (whatsappNumber, message) =>
  `https://wa.me/${String(whatsappNumber).replace(/\D/g, '')}?text=${encodeURIComponent(message)}`;

export const emailLink = (email, subject, body) =>
  `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

// Share sheet when the phone supports sharing files; otherwise a normal download.
export async function shareOrDownload(blob, filename, text) {
  const file = new File([blob], filename, { type: blob.type });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], text }); return 'shared'; }
    catch (e) { if (e.name === 'AbortError') return 'cancelled'; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = filename;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
  return 'downloaded';
}
