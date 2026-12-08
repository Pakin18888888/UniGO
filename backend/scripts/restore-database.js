// สารบัญฟังก์ชันในไฟล์นี้
// สถานะ ตัวกรอง และข้อมูลประกอบ
//   splitSql, sqlTokens, referencedSchemas, expectedMigrations
// ตรวจข้อมูลและสิทธิ์
//   validateStatements, verifyImportedSchema
// บันทึกและเปลี่ยนข้อมูล
//   restore

// เตรียมและตรวจฐานข้อมูลสำหรับ restore-database
'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline/promises');
const { stdin, stdout } = require('node:process');
const mysql = require('mysql2/promise');
const dotenv = require('dotenv');
const { isMariaDbVersion } = require('./mariadb-compatibility');
const { readRequiredCapabilities } = require('./schema-compatibility');

const PROJECT_DIR = path.resolve(__dirname, '..', '..');
const MIGRATIONS_DIR = path.join(PROJECT_DIR, 'database', 'migrations-mariadb');

// แยกคำสั่ง SQL โดยไม่ตัดกลางข้อความหรือคอมเมนต์
function splitSql(source) {
  // ค่าที่รับมา: source

    // เรียก source.replace() โดยส่ง /^\uFEFF/, “” แล้วเก็บผลไว้ใน sql
    const sql = source.replace(/^\uFEFF/, '');
    // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน statements
    const statements = [];
    // เก็บ “” ไว้ใน current
    let current = '';
    // เก็บ null ไว้ใน quote
    let quote = null;
    // ทำขั้นตอนในลูปซ้ำขณะที่ i น้อยกว่า sql.length
    for (let i = 0; i < sql.length; i += 1) {
        // เก็บ ค่า sql[i] ไว้ใน ch
        const ch = sql[i];
        // เก็บ ค่า sql[i + 1] ไว้ใน next
        const next = sql[i + 1];
        // ถ้า quote เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (quote) {
            // ปรับค่า current ด้วย += ค่าใน ch
            current += ch;
            // ถ้า ch เท่ากับ “\” และ quote ไม่เท่ากับ “`” และ next เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
            if (ch === '\\' && quote !== '`' && next) {
                // ปรับค่า current ด้วย += ค่าใน next
                current += next;
                // ปรับค่า i ด้วย += 1
                i += 1;
            } else if (ch === quote) {
                // ถ้า next เท่ากับ quote ให้ทำคำสั่งในเงื่อนไขนี้
                if (next === quote) {
                    // ปรับค่า current ด้วย += ค่าใน next
                    current += next;
                    // ปรับค่า i ด้วย += 1
                    i += 1;
                } else quote = null;
            }
            // ข้ามรายการนี้ แล้วไปทำรายการถัดไปในลูป
            continue;
        }
        // ถ้า ch เท่ากับ “'” หรือ ch เท่ากับ “"” หรือ ch เท่ากับ “`” ให้ทำคำสั่งในเงื่อนไขนี้
        if (ch === "'" || ch === '"' || ch === '`') {
            // เก็บค่าจาก ch ไว้ใน quote
            quote = ch;
            // ปรับค่า current ด้วย += ค่าใน ch
            current += ch;
            // ข้ามรายการนี้ แล้วไปทำรายการถัดไปในลูป
            continue;
        }
        // ถ้า ch เท่ากับ “#” หรือ ch === '-' และ next === '-' และ !sql[i + 2] หรือ /\s/.test(sql[i + 2]) ให้ทำคำสั่งในเงื่อนไขนี้
        if (ch === '#' || (ch === '-' && next === '-' && (!sql[i + 2] || /\s/.test(sql[i + 2])))) {
            // ทำขั้นตอนในลูปซ้ำขณะที่ i น้อยกว่า sql.length และ sql[i] ไม่เท่ากับ “ ”
            while (i < sql.length && sql[i] !== '\n') i += 1;
            // ปรับค่า current ด้วย += “ ”
            current += '\n';
            // ข้ามรายการนี้ แล้วไปทำรายการถัดไปในลูป
            continue;
        }
        // ถ้า ch เท่ากับ “/” และ next เท่ากับ “*” ให้ทำคำสั่งในเงื่อนไขนี้
        if (ch === '/' && next === '*') {
            // เรียก sql.indexOf() โดยส่ง “*/”, i + 2 แล้วเก็บผลไว้ใน end
            const end = sql.indexOf('*/', i + 2);
            // ถ้า end น้อยกว่า 0 ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
            if (end < 0) throw new Error('SQL backup contains an unterminated comment.');
            // ถ้า sql[i + 2] เท่ากับ “!” ให้ทำคำสั่งในเงื่อนไขนี้
            if (sql[i + 2] === '!') {
                // เรียก sql.slice(i + 3, end).replace() โดยส่ง /^\s*\d{5,6}\s*/, “” แล้วเก็บผลไว้ใน executable
                const executable = sql.slice(i + 3, end).replace(/^\s*\d{5,6}\s*/, '');
                // ปรับค่า current ด้วย += ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...}
                current += ` ${executable} `;
            }
            // เก็บ end + 1 ไว้ใน i
            i = end + 1;
            // ข้ามรายการนี้ แล้วไปทำรายการถัดไปในลูป
            continue;
        }
        // ถ้า ch เท่ากับ “;” ให้ทำคำสั่งในเงื่อนไขนี้
        if (ch === ';') {
            // ถ้า current.trim() เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
            if (current.trim()) statements.push(current.trim());
            // เก็บ “” ไว้ใน current
            current = '';
            // ข้ามรายการนี้ แล้วไปทำรายการถัดไปในลูป
            continue;
        }
        // ปรับค่า current ด้วย += ค่าใน ch
        current += ch;
    }
    // ถ้า quote เป็นจริงหรือมีค่า ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (quote) throw new Error('SQL backup contains an unterminated quoted value or identifier.');
    // ถ้า /^\s*DELIMITER\s+/im.test(sql) เป็นจริงหรือมีค่า ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (/^\s*DELIMITER\s+/im.test(sql)) throw new Error('SQL backups with stored routines or custom DELIMITER directives require a manual reviewed import.');
    // ถ้า current.trim() เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (current.trim()) statements.push(current.trim());
    // ส่งค่าใน statements กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return statements;
}

// ตรวจคำสั่ง SQL ก่อนอนุญาตให้นำเข้า
function validateStatements(statements, databaseName) {
  // ค่าที่รับมา: statements / databaseName = ชื่อฐานข้อมูล

    // เก็บ /^(?:CREATE\s+TABLE\b|INSERT\s+INTO\b|ALTER\s+TABLE\b|LOCK\s+TABLES\b|UNLOCK\s+TABLES\b|SET\b|START\s+TRANSACTION\b|BEGIN\b|COMMIT\b)/i ไว้ใน allowed
    const allowed = /^(?:CREATE\s+TABLE\b|INSERT\s+INTO\b|ALTER\s+TABLE\b|LOCK\s+TABLES\b|UNLOCK\s+TABLES\b|SET\b|START\s+TRANSACTION\b|BEGIN\b|COMMIT\b)/i;
    // เก็บ /^(?:USE\b|CREATE\s+(?:DATABASE|USER|ROLE)\b|DROP\b|TRUNCATE\b|GRANT\b|REVOKE\b|ALTER\s+DATABASE\b|SET\s+(?:GLOBAL|PERSIST)\b|LOAD\s+DATA\b|CALL\b|SOURCE\b|SYSTEM\b)/i ไว้ใน forbidden
    const forbidden = /^(?:USE\b|CREATE\s+(?:DATABASE|USER|ROLE)\b|DROP\b|TRUNCATE\b|GRANT\b|REVOKE\b|ALTER\s+DATABASE\b|SET\s+(?:GLOBAL|PERSIST)\b|LOAD\s+DATA\b|CALL\b|SOURCE\b|SYSTEM\b)/i;
    // อ่าน statements ทีละรายการแล้วทำคำสั่งในลูป
    for (const statement of statements) {
        // ถ้า forbidden.test(statement) เป็นจริงหรือมีค่า หรือ allowed.test(statement) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (forbidden.test(statement) || !allowed.test(statement)) {
            // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
            throw new Error('SQL backup contains a statement outside the safe table/data restore allowlist.');
        }
        // ถ้า /^SET\b/i.test(statement) เป็นจริงหรือมีค่า และ /\b(?:PASSWORD|SQL_LOG_BIN)\b/i.test(statement) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (/^SET\b/i.test(statement) && /\b(?:PASSWORD|SQL_LOG_BIN)\b/i.test(statement)) {
            // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
            throw new Error('SQL backup contains a restricted server/session security setting.');
        }
        // อ่าน referencedSchemas(statement) ทีละรายการแล้วทำคำสั่งในลูป
        for (const qualifier of referencedSchemas(statement)) {
            // ถ้า qualifier ไม่เท่ากับ databaseName ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
            if (qualifier !== databaseName) throw new Error('SQL backup references a different database/schema.');
        }
    }
    // ถ้า statements.length เท่ากับ 0 ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (statements.length === 0) throw new Error('SQL backup contains no executable statements.');
}

// Tokenize only enough MySQL syntax to identify schema-qualified table names.
// Numeric literals, strings, and comments are never considered identifiers.
// แยกส่วนของ SQL เพื่อตรวจชื่อและคำสั่ง
function sqlTokens(sql) {
  // ค่าที่รับมา: sql

    // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน tokens
    const tokens = [];
    // ทำขั้นตอนในลูปซ้ำขณะที่ i น้อยกว่า sql.length
    for (let i = 0; i < sql.length;) {
        // เก็บ ค่า sql[i] ไว้ใน ch
        const ch = sql[i];
        // เก็บ ค่า sql[i + 1] ไว้ใน next
        const next = sql[i + 1];
        // ถ้า /\s/.test(ch) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (/\s/.test(ch)) { i += 1; continue; }
        // ถ้า ch เท่ากับ “#” หรือ ch === '-' และ next === '-' และ !sql[i + 2] หรือ /\s/.test(sql[i + 2]) ให้ทำคำสั่งในเงื่อนไขนี้
        if (ch === '#' || (ch === '-' && next === '-' && (!sql[i + 2] || /\s/.test(sql[i + 2])))) {
            // ทำขั้นตอนในลูปซ้ำขณะที่ i น้อยกว่า sql.length และ sql[i] ไม่เท่ากับ “ ”
            while (i < sql.length && sql[i] !== '\n') i += 1;
            // ข้ามรายการนี้ แล้วไปทำรายการถัดไปในลูป
            continue;
        }
        // ถ้า ch เท่ากับ “/” และ next เท่ากับ “*” ให้ทำคำสั่งในเงื่อนไขนี้
        if (ch === '/' && next === '*') {
            // เรียก sql.indexOf() โดยส่ง “*/”, i + 2 แล้วเก็บผลไว้ใน end
            const end = sql.indexOf('*/', i + 2);
            // ถ้า end น้อยกว่า 0 ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
            if (end < 0) throw new Error('SQL backup contains an unterminated comment.');
            // เก็บ end + 2 ไว้ใน i
            i = end + 2;
            // ข้ามรายการนี้ แล้วไปทำรายการถัดไปในลูป
            continue;
        }
        // ถ้า ch เท่ากับ “'” หรือ ch เท่ากับ “"” ให้ทำคำสั่งในเงื่อนไขนี้
        if (ch === "'" || ch === '"') {
            // เก็บค่าจาก ch ไว้ใน quote
            const quote = ch;
            // ปรับค่า i ด้วย += 1
            i += 1;
            // เก็บ “” ไว้ใน value
            let value = '';
            // เก็บ false ไว้ใน closed
            let closed = false;
            // ทำขั้นตอนในลูปซ้ำขณะที่ i น้อยกว่า sql.length
            while (i < sql.length) {
                // ถ้า sql[i] เท่ากับ “\” และ i + 1 น้อยกว่า sql.length ให้ทำคำสั่งในเงื่อนไขนี้
                if (sql[i] === '\\' && i + 1 < sql.length) {
                    // ปรับค่า value ด้วย += ค่า sql[i + 1]
                    value += sql[i + 1];
                    // ปรับค่า i ด้วย += 2
                    i += 2;
                    // ข้ามรายการนี้ แล้วไปทำรายการถัดไปในลูป
                    continue;
                }
                // ถ้า sql[i] เท่ากับ quote ให้ทำคำสั่งในเงื่อนไขนี้
                if (sql[i] === quote) {
                    // ถ้า sql[i + 1] เท่ากับ quote ให้ทำคำสั่งในเงื่อนไขนี้
                    if (sql[i + 1] === quote) { value += quote; i += 2; continue; }
                    // ปรับค่า i ด้วย += 1
                    i += 1;
                    // เก็บ true ไว้ใน closed
                    closed = true;
                    // ออกจากลูปหรือส่วนเลือกเงื่อนไขนี้
                    break;
                }
                // ปรับค่า value ด้วย += ค่า sql[i]
                value += sql[i];
                // ปรับค่า i ด้วย += 1
                i += 1;
            }
            // ถ้า closed เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
            if (!closed) throw new Error('SQL backup contains an unterminated quoted value.');
            // Double quotes are string delimiters in the default MySQL mode,
            // but may quote identifiers under ANSI_QUOTES. Treat them as an
            // identifier candidate only when table-name grammar uses a dot.
            // เพิ่ม quote === '"' ? { type: 'identifier', value } : { type: 'value' } ต่อท้ายรายการ tokens
            tokens.push(quote === '"' ? { type: 'identifier', value } : { type: 'value' });
            // ข้ามรายการนี้ แล้วไปทำรายการถัดไปในลูป
            continue;
        }
        // ถ้า ch เท่ากับ “`” ให้ทำคำสั่งในเงื่อนไขนี้
        if (ch === '`') {
            // ปรับค่า i ด้วย += 1
            i += 1;
            // เก็บ “” ไว้ใน value
            let value = '';
            // เก็บ false ไว้ใน closed
            let closed = false;
            // ทำขั้นตอนในลูปซ้ำขณะที่ i น้อยกว่า sql.length
            while (i < sql.length) {
                // ถ้า sql[i] เท่ากับ “`” ให้ทำคำสั่งในเงื่อนไขนี้
                if (sql[i] === '`') {
                    // ถ้า sql[i + 1] เท่ากับ “`” ให้ทำคำสั่งในเงื่อนไขนี้
                    if (sql[i + 1] === '`') { value += '`'; i += 2; continue; }
                    // ปรับค่า i ด้วย += 1
                    i += 1;
                    // เก็บ true ไว้ใน closed
                    closed = true;
                    // ออกจากลูปหรือส่วนเลือกเงื่อนไขนี้
                    break;
                }
                // ปรับค่า value ด้วย += ค่า sql[i]
                value += sql[i];
                // ปรับค่า i ด้วย += 1
                i += 1;
            }
            // ถ้า closed เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
            if (!closed) throw new Error('SQL backup contains an unterminated quoted identifier.');
            // เพิ่ม { type: 'identifier', value } ต่อท้ายรายการ tokens
            tokens.push({ type: 'identifier', value });
            // ข้ามรายการนี้ แล้วไปทำรายการถัดไปในลูป
            continue;
        }
        // เรียก sql.slice(i).match() โดยส่ง /^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/ แล้วเก็บผลไว้ใน numeric
        const numeric = sql.slice(i).match(/^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/);
        // ถ้า numeric เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (numeric) { tokens.push({ type: 'value' }); i += numeric[0].length; continue; }
        // เรียก sql.slice(i).match() โดยส่ง /^[A-Za-z_$][A-Za-z0-9_$]*/ แล้วเก็บผลไว้ใน word
        const word = sql.slice(i).match(/^[A-Za-z_$][A-Za-z0-9_$]*/);
        // ถ้า word เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (word) { tokens.push({ type: 'word', value: word[0] }); i += word[0].length; continue; }
        // เพิ่ม { type: ch === '.' ? 'dot' : ch === ',' ? 'comma' : 'symbol', value: ch } ต่อท้ายรายการ tokens
        tokens.push({ type: ch === '.' ? 'dot' : ch === ',' ? 'comma' : 'symbol', value: ch });
        // ปรับค่า i ด้วย += 1
        i += 1;
    }
    // ส่งค่าใน tokens กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return tokens;
}

// อ่านรายชื่อฐานข้อมูลที่คำสั่ง SQL อ้างถึง
function referencedSchemas(statement) {
  // ค่าที่รับมา: statement

    // เรียก sqlTokens() เพื่อTokenize only enough MySQL syntax to identify schema-qualified table names. Numeric literals, strings, and comments are never cons แล้วเก็บผลไว้ใน tokens
    const tokens = sqlTokens(statement);
    // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน schemas
    const schemas = [];
    // ตรวจว่าโทเคนใช้เป็นชื่อองค์ประกอบ SQL ได้หรือไม่
    const isIdentifier = token => token && (token.type === 'word' || token.type === 'identifier');
    // อ่านชื่อฐานข้อมูลจากตำแหน่งที่กำลังตรวจ
    const schemaAt = index => {
      // ค่าที่รับมา: index = ลำดับรายการ

        // เก็บ ค่า tokens[index] ไว้ใน schema
        const schema = tokens[index];
        // ถ้า isIdentifier(schema) เป็นจริงหรือมีค่า และ tokens[index + 1]?.type เท่ากับ “dot” และ isIdentifier(tokens[index + 2]) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (isIdentifier(schema) && tokens[index + 1]?.type === 'dot' && isIdentifier(tokens[index + 2])) {
            // เพิ่ม schema.value ต่อท้ายรายการ schemas
            schemas.push(schema.value);
        }
    };

    // ทำขั้นตอนในลูปซ้ำขณะที่ i น้อยกว่า tokens.length
    for (let i = 0; i < tokens.length; i += 1) {
        // เก็บ ค่า tokens[i] ไว้ใน token
        const token = tokens[i];
        // ถ้า token.type ไม่เท่ากับ “word” ให้ทำคำสั่งในเงื่อนไขนี้
        if (token.type !== 'word') continue;
        // เรียก token.value.toUpperCase() แล้วเก็บผลไว้ใน keyword
        const keyword = token.value.toUpperCase();
        // ถ้า ['INTO', 'REFERENCES', 'FROM', 'JOIN'].includes(keyword) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (['INTO', 'REFERENCES', 'FROM', 'JOIN'].includes(keyword)) schemaAt(i + 1);
        // ถ้า keyword เท่ากับ “TABLE” และ ['CREATE', 'ALTER'].includes(tokens[i - 1]?.value?.toUpperCase()) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (keyword === 'TABLE' && ['CREATE', 'ALTER'].includes(tokens[i - 1]?.value?.toUpperCase())) {
            // เก็บ i + 1 ไว้ใน targetIndex
            let targetIndex = i + 1;
            // ถ้า tokens[targetIndex]?.value?.toUpperCase() เท่ากับ “IF” ให้ทำคำสั่งในเงื่อนไขนี้
            if (tokens[targetIndex]?.value?.toUpperCase() === 'IF') targetIndex += 3;
            // เรียก schemaAt() โดยส่ง targetIndex
            schemaAt(targetIndex);
        }
        // ถ้า keyword เท่ากับ “TABLES” และ tokens[i - 1]?.value?.toUpperCase() เท่ากับ “LOCK” ให้ทำคำสั่งในเงื่อนไขนี้
        if (keyword === 'TABLES' && tokens[i - 1]?.value?.toUpperCase() === 'LOCK') {
            // ทำขั้นตอนในลูปซ้ำขณะที่ j น้อยกว่า tokens.length
            for (let j = i + 1; j < tokens.length; j += 1) schemaAt(j);
        }
    }
    // ส่งค่าใน schemas กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return schemas;
}

// อ่านชุดปรับโครงสร้างที่คาดว่าฐานข้อมูลควรมี
function expectedMigrations() {
    // เก็บ เรียงลำดับ fs.readdirSync(MIGRATIONS_DIR).filter(file => file.endsWith('.sql')) ตามกติกาในฟังก์ชันเปรียบเทียบ ไว้ใน files
    const files = fs.readdirSync(MIGRATIONS_DIR).filter(file => file.endsWith('.sql')).sort();
    // ถ้า files.length ไม่เท่ากับ 26 หรือ files[25] ไม่เท่ากับ “026_add_portfolio_university_and_cover.sql” หรือ files.slice(0, 25).some((file, index) => !new RegExp(`^${String(index + 1).padStart(3, '0')}_cr เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (files.length !== 26 || files[25] !== '026_add_portfolio_university_and_cover.sql' ||
        files.slice(0, 25).some((file, index) => !new RegExp(`^${String(index + 1).padStart(3, '0')}_create_[a-z][a-z0-9_]*\\.sql$`).test(file))) {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw new Error('Restore verification requires the exact MariaDB migration set 001–026.');
    }
    // ส่ง แปลงแต่ละรายการใน files แล้วรวมเป็นรายการใหม่ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return files.map(file => ({
        file,
        checksum: crypto.createHash('sha256').update(fs.readFileSync(path.join(MIGRATIONS_DIR, file))).digest('hex')
    }));
}

// ตรวจโครงสร้างและประวัติหลังนำเข้าฐานข้อมูล
async function verifyImportedSchema(connection, migrations) {
  // ค่าที่รับมา: connection = การเชื่อมต่อฐานข้อมูลที่ใช้งานอยู่ / migrations = ชุดปรับโครงสร้างฐานข้อมูล

    // เก็บ ค่า process.env.RESTORE_DB_NAME ไว้ใน db
    const db = process.env.RESTORE_DB_NAME;
    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [objects]
    const [objects] = await connection.execute('SELECT TABLE_NAME AS name, TABLE_TYPE AS type FROM information_schema.TABLES WHERE TABLE_SCHEMA = ?', [db]);
    // เก็บ เรียงลำดับ ['schema_migrations', ...migrations.slice(0, 25).map(item => item.file.match(/^\d{3}_create_(.+ ตามกติกาในฟังก์ชันเปรียบเทียบ ไว้ใน expectedNames
    const expectedNames = ['schema_migrations', ...migrations.slice(0, 25).map(item => item.file.match(/^\d{3}_create_(.+)\.sql$/)?.[1])].sort();
    // เก็บ เรียงลำดับ objects.filter(item => item.type === 'BASE TABLE').map(item => item.name) ตามกติกาในฟังก์ชันเปรียบเทียบ ไว้ใน actualNames
    const actualNames = objects.filter(item => item.type === 'BASE TABLE').map(item => item.name).sort();
    // ถ้า objects.length ไม่เท่ากับ 26 หรือ JSON.stringify(actualNames) ไม่เท่ากับ JSON.stringify(expectedNames) ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (objects.length !== 26 || JSON.stringify(actualNames) !== JSON.stringify(expectedNames)) throw new Error('Restored schema table inventory does not match migrations 001–026.');
    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [history]
    const [history] = await connection.query('SELECT file_name, checksum FROM schema_migrations');
    // สร้าง Map สำหรับจับคู่คีย์กับข้อมูล แล้วเก็บไว้ใน hashes
    const hashes = new Map(migrations.map(item => [item.file, item.checksum]));
    // ถ้า history.length ไม่เท่ากับ 26 หรือ history.some(row => hashes.get(row.file_name) !== row.checksum) เป็นจริงหรือมีค่า ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (history.length !== 26 || history.some(row => hashes.get(row.file_name) !== row.checksum)) throw new Error('Restored migration history is incomplete or checksum validation failed.');
    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [[counts]]
    const [[counts]] = await connection.execute(
        `SELECT
          (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = ? AND CONSTRAINT_TYPE='PRIMARY KEY') AS pk_count,
          (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = ? AND CONSTRAINT_TYPE='FOREIGN KEY') AS fk_count`, [db, db]
    );
    // ถ้า Number(counts.pk_count) ไม่เท่ากับ 26 หรือ Number(counts.fk_count) ไม่เท่ากับ 30 ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (Number(counts.pk_count) !== 26 || Number(counts.fk_count) !== 30) throw new Error('Restored database key counts do not match the expected schema.');
    // เรียก readRequiredCapabilities() โดยส่ง connection, db และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
    await readRequiredCapabilities(connection, db);

    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [foreignKeys]
    const [foreignKeys] = await connection.execute(`
      SELECT TABLE_NAME AS child_table, CONSTRAINT_NAME AS constraint_name,
             COLUMN_NAME AS child_column, REFERENCED_TABLE_NAME AS parent_table,
             REFERENCED_COLUMN_NAME AS parent_column, ORDINAL_POSITION AS position
      FROM information_schema.KEY_COLUMN_USAGE
      WHERE TABLE_SCHEMA=? AND REFERENCED_TABLE_NAME IS NOT NULL
      ORDER BY CONSTRAINT_NAME, ORDINAL_POSITION
    `, [db]);
    // สร้าง Map สำหรับจับคู่คีย์กับข้อมูล แล้วเก็บไว้ใน groups
    const groups = new Map();
    // อ่าน foreignKeys ทีละรายการแล้วทำคำสั่งในลูป
    for (const row of foreignKeys) {
        // เก็บ ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...} ไว้ใน key
        const key = `${row.child_table}.${row.constraint_name}`;
        // ถ้า groups.has(key) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (!groups.has(key)) groups.set(key, { child: row.child_table, parent: row.parent_table, columns: [], refs: [] });
        // เพิ่ม row.child_column ต่อท้ายรายการ groups.get(key).columns
        groups.get(key).columns.push(row.child_column);
        // เพิ่ม row.parent_column ต่อท้ายรายการ groups.get(key).refs
        groups.get(key).refs.push(row.parent_column);
    }
    // ครอบชื่อองค์ประกอบฐานข้อมูลก่อนนำไปประกอบคำสั่ง
    const quote = name => `\`${String(name).replace(/`/g, '``')}\``;
    // อ่าน groups.values() ทีละรายการแล้วทำคำสั่งในลูป
    for (const fk of groups.values()) {
        // รวมข้อความใน fk.columns.map((column, index) => `p.${quote(fk.refs[index])}=c.${quote(column)}`) โดยคั่นด้วย “ AND ” แล้วเก็บไว้ใน join
        const join = fk.columns.map((column, index) => `p.${quote(fk.refs[index])}=c.${quote(column)}`).join(' AND ');
        // รวมข้อความใน fk.columns.map(column => `c.${quote(column)} IS NOT NULL`) โดยคั่นด้วย “ AND ” แล้วเก็บไว้ใน nonNull
        const nonNull = fk.columns.map(column => `c.${quote(column)} IS NOT NULL`).join(' AND ');
        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [[orphans]]
        const [[orphans]] = await connection.query(
            `SELECT COUNT(*) AS n FROM ${quote(fk.child)} c LEFT JOIN ${quote(fk.parent)} p ON ${join} WHERE ${nonNull} AND p.${quote(fk.refs[0])} IS NULL`
        );
        // ถ้า Number(orphans.n) ไม่เท่ากับ 0 ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
        if (Number(orphans.n) !== 0) throw new Error(`Restored data violates a foreign key relationship in ${fk.child}.`);
    }
}

// คืนรายการที่ลบไว้ชั่วคราว
async function restore(fileArgument) {
  // ค่าที่รับมา: fileArgument

    // เรียก dotenv.config() โดยส่ง { path: path.resolve(__dirname, '..', '.env.app') }
    dotenv.config({ path: path.resolve(__dirname, '..', '.env.app') });
    // เรียก path.resolve() โดยส่ง fileArgument || '' แล้วเก็บผลไว้ใน filePath
    const filePath = path.resolve(fileArgument || '');
    // ถ้า fileArgument เป็นค่าว่างหรือ false หรือ fs.existsSync(filePath) เป็นค่าว่างหรือ false หรือ fs.statSync(filePath).isFile() เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (!fileArgument || !fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) throw new Error('Pass an existing SQL file path, quoted if it contains spaces.');
    // เรียก fs.readFileSync() โดยส่ง filePath, “utf8” แล้วเก็บผลไว้ใน sql
    const sql = fs.readFileSync(filePath, 'utf8');
    // เรียก splitSql() เพื่อแยกคำสั่ง SQL โดยไม่ตัดกลางข้อความหรือคอมเมนต์ แล้วเก็บผลไว้ใน statements
    const statements = splitSql(sql);
    // เก็บ ค่า process.env.RESTORE_DB_NAME ไว้ใน db
    const db = process.env.RESTORE_DB_NAME;
    // ถ้า !db || !/^[A-Za-z0-9_]+$/.test(db) || db !== process.env.APP_DB_NAME || !process.env.RESTORE_DB หรือ !Number.isInteger(Number(process.env.RESTORE_DB_PORT)) หรือ Number(process.env.RESTORE_DB_PORT) น้อยกว่า 1 หรือ Number(process.env.RESTORE_DB_PORT) มากกว่า 65535 ให้ทำคำสั่งในเงื่อนไขนี้
    if (!db || !/^[A-Za-z0-9_]+$/.test(db) || db !== process.env.APP_DB_NAME ||
        !process.env.RESTORE_DB_USER || process.env.RESTORE_DB_USER === 'root' ||
        !process.env.RESTORE_DB_PASSWORD || !process.env.RESTORE_DB_HOST ||
        !Number.isInteger(Number(process.env.RESTORE_DB_PORT)) || Number(process.env.RESTORE_DB_PORT) < 1 || Number(process.env.RESTORE_DB_PORT) > 65535) {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw new Error('Configure dedicated RESTORE_DB_* credentials and a target matching APP_DB_NAME in backend/.env.app.');
    }
    // เรียก validateStatements() เพื่อตรวจคำสั่ง SQL ก่อนอนุญาตให้นำเข้า
    validateStatements(statements, db);

    // รอเรียก mysql.createConnection() โดยส่ง { host: process.env.RESTORE_DB_HOST, port: Number(process.env.RESTORE_DB_PORT), user: process.e และรอให้เสร็จ แล้วเก็บผลไว้ใน connection
    const connection = await mysql.createConnection({
        host: process.env.RESTORE_DB_HOST, port: Number(process.env.RESTORE_DB_PORT),
        user: process.env.RESTORE_DB_USER, password: process.env.RESTORE_DB_PASSWORD,
        database: db, charset: 'utf8mb4', multipleStatements: false
    });
    // เก็บ false ไว้ใน locked
    let locked = false;
    // เก็บ false ไว้ใน importStarted
    let importStarted = false;
    // เก็บ ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...} ไว้ใน lockName
    const lockName = `unigo_restore_${crypto.createHash('sha256').update(db).digest('hex').slice(0, 24)}`;
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
    try {
        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [[identity]]
        const [[identity]] = await connection.query('SELECT DATABASE() AS db, CURRENT_USER() AS account, VERSION() AS version');
        // ถ้า identity.db ไม่เท่ากับ db หรือ identity.account.split('@')[0] ไม่เท่ากับ process.env.RESTORE_DB_USER หรือ isMariaDbVersion(identity.version) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (identity.db !== db || identity.account.split('@')[0] !== process.env.RESTORE_DB_USER ||
            !isMariaDbVersion(identity.version)) {
            // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
            throw new Error('Restore requires the configured account connected to the explicitly selected target on a MariaDB server. This MariaDB version is not runtime-verified; actual SQL/schema checks will determine compatibility.');
        }
        // ถ้า /^10\.11\.16(?:-|$)/.test(identity.version) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (!/^10\.11\.16(?:-|$)/.test(identity.version)) console.warn(`Restore compatibility warning: MariaDB ${identity.version} is not runtime-verified; import will stop on SQL errors and the resulting schema must pass full verification.`);
        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [[lock]]
        const [[lock]] = await connection.query('SELECT GET_LOCK(?, 10) AS acquired', [lockName]);
        // ถ้า lock.acquired ไม่เท่ากับ 1 ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
        if (lock.acquired !== 1) throw new Error('Could not acquire the restore lock.');
        // เก็บ true ไว้ใน locked
        locked = true;
        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [[empty]]
        const [[empty]] = await connection.execute('SELECT COUNT(*) AS n FROM information_schema.TABLES WHERE TABLE_SCHEMA = ?', [db]);
        // ถ้า Number(empty.n) ไม่เท่ากับ 0 ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
        if (Number(empty.n) !== 0) throw new Error('Restore target is not empty; import refused.');

        // เรียก crypto.createHash('sha256').update(sql).digest() โดยส่ง “hex” แล้วเก็บผลไว้ใน digest
        const digest = crypto.createHash('sha256').update(sql).digest('hex');
        // เรียก readline.createInterface() โดยส่ง { input: stdin, output: stdout } แล้วเก็บผลไว้ใน prompt
        const prompt = readline.createInterface({ input: stdin, output: stdout });
        // ลองทำงานใน try ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
        try {
            // รอเรียก prompt.question() โดยส่ง `Backup SHA-256 ${digest.slice(0, 16)}…; type RESTORE ${db} to import into this empty database: และรอให้เสร็จ แล้วเก็บผลไว้ใน answer
            const answer = await prompt.question(`Backup SHA-256 ${digest.slice(0, 16)}…; type RESTORE ${db} to import into this empty database: `);
            // ถ้า answer ไม่เท่ากับ `RESTORE ${db}` ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
            if (answer !== `RESTORE ${db}`) throw new Error('Restore confirmation did not match; no SQL was executed.');
        } finally {
            // ปิดหน้าต่างหรือการเชื่อมต่อ prompt
            prompt.close();
        }
        // เก็บ true ไว้ใน importStarted
        importStarted = true;
        // อ่าน statements ทีละรายการแล้วทำคำสั่งในลูป
        for (const statement of statements) await connection.query(statement);
        // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
        await connection.query('SET SESSION FOREIGN_KEY_CHECKS=1');
        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [tables]
        const [tables] = await connection.execute("SELECT COUNT(*) AS n FROM information_schema.TABLES WHERE TABLE_SCHEMA=? AND TABLE_NAME='sessions'", [db]);
        // ถ้า Number(tables[0].n) เท่ากับ 1 ให้ทำคำสั่งในเงื่อนไขนี้
        if (Number(tables[0].n) === 1) await connection.query('DELETE FROM sessions');
        // เรียก verifyImportedSchema() เพื่อตรวจโครงสร้างและประวัติหลังนำเข้าฐานข้อมูล ก่อนทำคำสั่งถัดไป
        await verifyImportedSchema(connection, expectedMigrations());
        // เรียก console.log() โดยส่ง `Restore verified: ${db}; 26 tables, 26 PK, 30 FK, 26 migrations. Imported sessions were invali
        console.log(`Restore verified: ${db}; 26 tables, 26 PK, 30 FK, 26 migrations. Imported sessions were invalidated.`);
    } catch (error) {
        // ถ้า importStarted เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (importStarted) error.message += ' Restore may have partially applied DDL/data; do not rerun on this target until it is inspected.';
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw error;
    } finally {
        // ลองทำงานใน try ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
        try {
            // ถ้า locked เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
            if (locked) await connection.query('SELECT RELEASE_LOCK(?)', [lockName]);
        } finally {
            // เรียก connection.end() และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
            await connection.end();
        }
    }
}

module.exports = { splitSql, validateStatements, restore };

if (require.main === module) {
    restore(process.argv[2]).catch(error => {
        // เรียก console.error() โดยส่ง “Database restore stopped:”, error.message
        console.error('Database restore stopped:', error.message);
        // เก็บ 1 ไว้ใน process.exitCode
        process.exitCode = 1;
    });
}
