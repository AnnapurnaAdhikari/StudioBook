// Trigger a browser download for an in-memory blob. The API is authenticated
// with a bearer token, so files cannot be fetched by a plain link.
export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Release after the click has been handled by the browser.
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
