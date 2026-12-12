export function csvCell(value:unknown){
 let text=value===null||value===undefined?'':value instanceof Date?value.toISOString():typeof value==='object'?JSON.stringify(value):String(value);
 if(/^[\s]*[=+@\-\t\r]/.test(text))text=`'${text}`;
 return `"${text.replace(/"/g,'""')}"`;
}
export function csvDocument(rows:unknown[][]){return '\uFEFF'+rows.map(row=>row.map(csvCell).join(',')).join('\r\n')+'\r\n';}
export function safeExportFilename(value:string){return value.normalize('NFKD').replace(/[^a-zA-Z0-9_-]+/g,'-').replace(/^-+|-+$/g,'').slice(0,60)||'event';}
