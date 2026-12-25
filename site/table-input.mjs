// Only replace the untouched demo. After the first edit the browser owns normal
// selection, paste and undo in both fields.
export function bindTableInput(area, isExample, clearExample, edited) {
  let range;
  function startTable(text) {
    range = undefined;
    clearExample();
    area.value = text;
    edited(area);
  }
  area.onpaste = event => {
    if (!isExample()) return;
    const text = event.clipboardData?.getData('text/plain');
    if (!text) return;
    event.preventDefault();
    startTable(text);
  };
  // Some editors and system paste commands send an input event without paste.
  // Remember the old selection, never the user's own clipboard or table.
  area.onbeforeinput = () => {
    range = isExample() ? { start: area.selectionStart, tail: area.value.length - area.selectionEnd } : undefined;
  };
  area.oninput = event => {
    const selection = range;
    range = undefined;
    if (isExample() && !event.isComposing) {
      const inserted = event.data ?? (selection
        ? area.value.slice(selection.start, area.value.length - selection.tail)
        : '');
      if (inserted && (event.inputType === 'insertFromPaste' ||
          (inserted.length > 1 && /[\t\r\n]/u.test(inserted)))) {
        return startTable(inserted);
      }
    }
    edited(area);
  };
}
