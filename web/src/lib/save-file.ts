/** Saves a file made or fetched by the page into the person's downloads. */
export function saveFile(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  // Later: some browsers still read it after the click.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
