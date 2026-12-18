const BASIL_SOURCE = `เตรียมกระถางที่มีรูระบายน้ำ วางจานรองไว้ข้างใต้ และใส่ดินร่วน พรวนให้หน้าดินโปร่งก่อนปลูก

ใช้ต้นกล้ากะเพราหนึ่งต้น ขุดหลุมตรงกลางให้พอวางก้อนดินที่หุ้มรากลงไป กลบดินเบา ๆ แล้วรดน้ำให้ชื้น

วางกระถางตรงที่มีแดด เช่น ริมระเบียงหรือริมหน้าต่าง ตรวจหน้าดินก่อนรดน้ำ เมื่อผิวดินเริ่มแห้งค่อยรด และเทน้ำที่ขังในจานรองออก

เมื่อต้นแข็งแรงแล้ว ค่อย ๆ เด็ดใบไปใช้ทำอาหารทีละน้อย เหลือใบไว้บนต้นสำหรับการเจริญเติบโต`;

export function makeQuickTestBook(settings) {
  const english = settings.language === 'en';
  const title = settings.topic || (english ? 'Growing Basil in a Pot' : 'ปลูกกะเพราในกระถาง');
  const useSample = !settings.topic && !settings.sourceMaterial;
  return {
    ...settings,
    title,
    topic: title,
    quickTest: true,
    targetPages: Math.min(2, settings.targetPages),
    ...(useSample && settings.contentMode === 'prose' ? {
      sourceMaterial: BASIL_SOURCE,
      sourceOnly: true,
      sourceName: 'ข้อมูลสำหรับเล่มทดสอบ',
    } : {}),
    // ทดสอบการสร้างสารบัญใหม่ในรอบนี้ แม้ฟอร์มมีสารบัญที่เคยเลือกไว้แล้ว
    researchMode: 'standard',
    trendSeed: null,
    outlineDirection: null,
    outlineSource: 'auto',
    userOutline: null,
  };
}
