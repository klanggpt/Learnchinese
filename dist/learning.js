// Match common declarative replies within each authored situation.
export function gradeReply(lesson, input) {
  const text = input.normalize('NFKC').trim()
    .replace(/[\s,，]/g, '').replace(/[。.!！]+$/, '')
    .replaceAll('們','们').replaceAll('個','个').replaceAll('車','车').replaceAll('門','门');
  if (lesson.accepted.includes(text)) return true;
  switch (lesson.id) {
    case 'restaurant':
      return /^(?:我们(?:一共|总共)?(?:有)?|(?:一共|总共)(?:有)?)?(?:3|三)(?:位(?:客人)?|个(?:人|客人)?|人|名(?:客人|顾客))$/.test(text);
    case 'transit':
      return /^(?:我(?:现在)?|现在我)?(?:就)?在(?:车站|公交车站|公交站)(?:等(?:你|朋友))?$/.test(text);
    case 'meet':
      return /^(?:我(?:现在)?|现在我)?(?:就)?在(?:店|商店|餐厅)?门口(?:等(?:你|朋友))?$/.test(text);
    default:
      return false;
  }
}
