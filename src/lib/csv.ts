function escapeCell(value: unknown) {
    const text = value === null || value === undefined ? '' : String(value);
    if (/[",\n\r]/.test(text)) {
        return `"${text.replace(/"/g, '""')}"`;
    }
    return text;
}

export function toCsv(rows: Record<string, unknown>[], columns: string[]) {
    const header = columns.join(',');
    const lines = rows.map(row => columns.map(col => escapeCell(row[col])).join(','));
    return [header, ...lines].join('\n');
}