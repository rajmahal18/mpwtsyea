import test from 'node:test';
import assert from 'node:assert/strict';
import {csvCell,csvDocument,safeExportFilename} from '../src/lib/csv-export';

test('CSV cells escape quotes and commas',()=>{
 assert.equal(csvCell('A "quote", here'),'"A ""quote"", here"');
});
test('CSV cells neutralize spreadsheet formula prefixes',()=>{
 assert.equal(csvCell('=1+1'),"\"'=1+1\"");
 assert.equal(csvCell('  @SUM(A1:A2)'),"\"'  @SUM(A1:A2)\"");
 assert.equal(csvCell(-12),'"\'-12"');
});
test('CSV document includes UTF-8 BOM and CRLF rows',()=>{
 assert.equal(csvDocument([['A','B'],['x','y']]),'\uFEFF"A","B"\r\n"x","y"\r\n');
});
test('export filenames are safe',()=>{
 assert.equal(safeExportFilename('Tech Services / Team Building'),'Tech-Services-Team-Building');
});
