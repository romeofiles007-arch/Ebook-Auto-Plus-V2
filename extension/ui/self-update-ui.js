/**
 * ปุ่ม "อัปเดตเลย" ใน Studio (ตรรกะอยู่ที่ core/self-update.js)
 *
 * ครั้งแรกขอให้เลือกโฟลเดอร์ของส่วนขยาย (โฟลเดอร์ที่ใช้ตอน Load unpacked) แล้วจำไว้
 * ครั้งต่อไปกดแล้วอัปเดตเลย — Chrome อาจถามยืนยันสิทธิ์เขียนโฟลเดอร์อีกครั้งหลังปิดเปิดเบราว์เซอร์
 * เขียนไฟล์เสร็จแล้วรีโหลดส่วนขยาย และเปิด Studio คืนให้ (ธง reopenStudioAfterReload ที่ sw.js อ่านตอนฟื้น)
 */
import * as db from '../core/db.js';
import { applyUpdate, assertInstalledPackageMayUpdate, isInstalledExtensionDir, resolveExtensionDir } from '../core/self-update.js';

const KEY = 'extensionDirectory';
const WRITE_ACCESS = { mode: 'readwrite' };
let savedDirectoryPromise;

// อ่าน IndexedDB ล่วงหน้าเพื่อให้เรียก requestPermission ได้ทันทีเมื่อผู้ใช้กด
export function preloadUpdateDirectory() {
  return (savedDirectoryPromise ??= db.setting(KEY).catch((error) => {
    savedDirectoryPromise = null;
    throw error;
  }));
}

function getLoadedExtensionDir() {
  return new Promise((resolve, reject) => {
    chrome.runtime.getPackageDirectoryEntry((entry) => {
      const error = chrome.runtime.lastError;
      if (entry) resolve(entry);
      else reject(new Error('Chrome ไม่สามารถอ่านโฟลเดอร์ที่ใช้โหลด Ebook Plus เพื่อตรวจสอบได้', { cause: error }));
    });
  });
}

/**
 * คืนผลอัปเดต หรือสถานะ cancelled / folderProblem เมื่อยังเข้าถึงโฟลเดอร์ที่ติดตั้งไม่ได้
 * ต้องเรียกจากการกดปุ่มโดยตรง — การขอสิทธิ์โฟลเดอร์ต้องเกิดระหว่างที่ผู้ใช้เพิ่งกด
 */
export async function runSelfUpdate({ say = () => {}, chooseFolder = false } = {}) {
  const installed = await getLoadedExtensionDir();
  await assertInstalledPackageMayUpdate(installed);
  const name = chrome.runtime.getManifest?.().name || 'Ebook Plus';
  const remembered = chooseFolder ? null : await preloadUpdateDirectory();
  let dir = remembered;
  if (dir) {
    try {
      if ((await dir.requestPermission(WRITE_ACCESS)) !== 'granted') {
        return { folderProblem: 'Chrome ยังไม่ได้ให้สิทธิ์เขียนโฟลเดอร์เดิม กด “อัปเดตเลย” เพื่ออนุญาตอีกครั้ง' };
      }
    } catch (error) {
      if (error?.name !== 'NotFoundError') throw error;
      return { folderProblem: 'เปิดโฟลเดอร์เดิมไม่ได้ หากย้ายที่ติดตั้งแล้วให้กด “เลือกโฟลเดอร์ใหม่”' };
    }
  } else {
    if (typeof window.showDirectoryPicker !== 'function')
      throw new Error('เบราว์เซอร์นี้ให้เลือกโฟลเดอร์ไม่ได้ — ใช้ปุ่มดาวน์โหลด ZIP แล้วแตกไฟล์ทับแทน');
    say('เลือกโฟลเดอร์ของส่วนขยาย — โฟลเดอร์เดียวกับที่เลือกตอน Load unpacked (มีไฟล์ manifest.json อยู่ข้างใน) · เลือกครั้งเดียว ครั้งต่อไปจำไว้ให้');
    try {
      dir = await window.showDirectoryPicker({ id: 'ebookplus-extension', ...WRITE_ACCESS });
    } catch (e) {
      if (e?.name === 'AbortError') return { cancelled: true };
      throw e;
    }
  }
  try {
    dir = await resolveExtensionDir(dir, name);
    if (!(await isInstalledExtensionDir(dir, installed))) {
      return { folderProblem: 'โฟลเดอร์นี้เป็นคนละสำเนากับที่ Chrome โหลดอยู่ เปิด Details ใน chrome://extensions แล้วเลือกโฟลเดอร์ตามที่แสดง' };
    }
  } catch (error) {
    if (!remembered || error?.code === 'source_checkout') throw error;
    return { folderProblem: error.message };
  }
  if (dir !== remembered) {
    await db.setting(KEY, dir);
    savedDirectoryPromise = Promise.resolve(dir);
  }
  /**
   * ไม่ถามยืนยันซ้ำ — การกดปุ่ม "อัปเดตเลย" คือการยืนยันแล้ว (แบบเดียวกับโปรเจกต์ Youtube)
   * เดิมใช้กล่องยืนยันของเบราว์เซอร์ ซึ่งไม่ขึ้นในแผงข้างของ Chrome และตอบ "ไม่" ทันที ผู้ใช้จึงเห็น "ยกเลิกการอัปเดต" ทุกครั้ง
   * ผู้เรียกต้องกันไม่ให้กดระหว่างมีงานเดินอยู่เอง (Studio ปิดปุ่มด้วย machineBusy)
   */
  const r = await applyUpdate({ dir, onProgress: say });
  say(r.changed ? `อัปเดตแล้ว ${r.changed} ไฟล์ — กำลังรีโหลด Ebook Plus...` : 'ไฟล์ตรงกับบน GitHub อยู่แล้ว — กำลังรีโหลด Ebook Plus...');
  try {
    await chrome.storage.local.set({ reopenStudioAfterReload: Date.now() });
  } catch {
    /* ไม่มีธงก็แค่ต้องเปิด Studio เอง */
  }
  setTimeout(() => chrome.runtime.reload(), 800);
  return r;
}
