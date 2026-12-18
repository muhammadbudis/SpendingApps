export function parseCsvRows(text, delimiter = '') {
  let source = String(text ?? '').replace(/^\uFEFF/, '');
  const directive = source.match(/^sep=([,;|])(?:\r\n|\n|\r|$)/i);
  let separator = delimiter || directive?.[1] || '';
  if (directive) source = source.slice(directive[0].length);

  if (!separator) {
    const firstLine = source.split(/\r\n|\n|\r/).find((line) => line.trim()) || '';
    let commas = 0, semicolons = 0, quoted = false;
    for (let i = 0; i < firstLine.length; i++) {
      if (firstLine[i] === '"') {
        if (quoted && firstLine[i + 1] === '"') i++;
        else quoted = !quoted;
      } else if (!quoted && firstLine[i] === ',') commas++;
      else if (!quoted && firstLine[i] === ';') semicolons++;
    }
    separator = semicolons > commas ? ';' : ',';
  }

  const rows = [];
  let row = [], cell = '', quoted = false;
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (quoted) {
      if (char === '"' && source[i + 1] === '"') { cell += '"'; i++; }
      else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === separator) { row.push(cell.trim()); cell = ''; }
    else if (char === '\r' || char === '\n') {
      if (char === '\r' && source[i + 1] === '\n') i++;
      row.push(cell.trim());
      if (row.some((value) => value !== '')) rows.push(row);
      row = [];
      cell = '';
    } else cell += char;
  }
  row.push(cell.trim());
  if (row.some((value) => value !== '')) rows.push(row);
  return rows;
}
