import type { Difficulty, Player } from './engine'
import type { Locale } from './state'

/** All game text, in Arabic and English. Game-only: nothing here refers to any other mode. */
const strings = {
  title: { ar: 'إكس أو أركيد', en: 'XO Arcade' },
  subtitle: { ar: 'إكس أو كلاسيكية بلمسة نيون', en: 'Classic tic-tac-toe with a neon glow' },
  language: { ar: 'English', en: 'العربية' },
  languageLabel: { ar: 'تغيير اللغة إلى الإنجليزية', en: 'Switch language to Arabic' },
  soundOn: { ar: 'الصوت يعمل', en: 'Sound on' },
  soundOff: { ar: 'الصوت مكتوم', en: 'Sound off' },
  soundToggle: { ar: 'تشغيل أو كتم الصوت', en: 'Turn sound on or off' },
  settings: { ar: 'إعدادات اللعب', en: 'Game settings' },
  mode: { ar: 'نوع اللعب', en: 'Mode' },
  vsComputer: { ar: 'ضد الكمبيوتر', en: 'Vs computer' },
  twoPlayers: { ar: 'لاعبان', en: 'Two players' },
  difficulty: { ar: 'المستوى', en: 'Difficulty' },
  easy: { ar: 'سهل', en: 'Easy' },
  normal: { ar: 'عادي', en: 'Normal' },
  hard: { ar: 'صعب', en: 'Hard' },
  playAs: { ar: 'العب بـ', en: 'Play as' },
  board: { ar: 'لوحة اللعب', en: 'Game board' },
  yourTurn: { ar: 'دورك', en: 'Your turn' },
  computerThinking: { ar: 'الكمبيوتر يفكر…', en: 'Computer is thinking…' },
  turnOf: { ar: 'دور {p}', en: "{p}'s turn" },
  youWin: { ar: 'فزت!', en: 'You win!' },
  player: { ar: 'اللاعب {p}', en: 'Player {p}' },
  computerWins: { ar: 'فاز الكمبيوتر', en: 'Computer wins' },
  playerWins: { ar: 'فاز {p}!', en: '{p} wins!' },
  draw: { ar: 'تعادل', en: "It's a draw" },
  newRound: { ar: 'جولة جديدة', en: 'New round' },
  rematch: { ar: 'إعادة المباراة', en: 'Rematch' },
  resetScores: { ar: 'تصفير النتائج', en: 'Reset scores' },
  rules: { ar: 'طريقة اللعب', en: 'How to play' },
  about: { ar: 'حول اللعبة', en: 'About' },
  scores: { ar: 'النتائج', en: 'Scores' },
  you: { ar: 'أنت', en: 'You' },
  computer: { ar: 'الكمبيوتر', en: 'Computer' },
  draws: { ar: 'تعادل', en: 'Draws' },
  winsOf: { ar: 'فوز {p}', en: '{p} wins' },
  scopeNote: { ar: 'نتائج {d} وأنت {p}', en: '{d} · you as {p}' },
  cellEmpty: { ar: 'الخانة {n}، فارغة', en: 'Cell {n}, empty' },
  cellTaken: { ar: 'الخانة {n}، {p}', en: 'Cell {n}, {p}' },
  cellWinning: { ar: '، ضمن خط الفوز', en: ', part of the winning line' },
  confirmTitle: { ar: 'بدء جولة جديدة؟', en: 'Start a new round?' },
  confirmReplace: { ar: 'الجولة الحالية لم تنتهِ بعد وستُلغى.', en: 'The current round is not finished and will be abandoned.' },
  confirmResetTitle: { ar: 'تصفير كل النتائج؟', en: 'Reset all scores?' },
  confirmReset: { ar: 'سيتم مسح كل النتائج المحفوظة. لا يمكن التراجع.', en: 'All saved scores will be cleared. This cannot be undone.' },
  confirm: { ar: 'تأكيد', en: 'Confirm' },
  cancel: { ar: 'إلغاء', en: 'Cancel' },
  close: { ar: 'إغلاق', en: 'Close' },
  retry: { ar: 'حدث خطأ ما. حاول مرة أخرى.', en: 'Something went wrong. Please try again.' },
  rulesBody: {
    ar: [
      'يلعب لاعبان بالتناوب على لوحة 3×3، ويبدأ X دائماً.',
      'أول من يضع ثلاث علامات متتالية أفقياً أو رأسياً أو قطرياً يفوز.',
      'إذا امتلأت اللوحة بلا فائز فالنتيجة تعادل.',
      'سهل: حركات عشوائية. عادي: يفوز أو يمنعك إن أمكن. صعب: لعب مثالي لا يُهزم.',
      'لوحة المفاتيح: الأسهم للتنقل بين الخانات، Enter أو المسافة للعب.',
    ],
    en: [
      'Two players take turns on a 3×3 board. X always goes first.',
      'Get three of your marks in a row — across, down or diagonally — to win.',
      'If the board fills up with no winner, the round is a draw.',
      'Easy plays randomly. Normal wins or blocks when it can. Hard plays perfectly and cannot be beaten.',
      'Keyboard: arrow keys move between cells; Enter or Space plays.',
    ],
  },
  aboutBody: { ar: 'لعبة إكس أو للعب بدون إنترنت، ضد الكمبيوتر أو مع صديق.', en: 'Offline tic-tac-toe — play the computer or a friend.' },
} as const

type Key = Exclude<keyof typeof strings, 'rulesBody'>

export function translator(locale: Locale) {
  const t = (key: Key, vars: Record<string, string | number> = {}): string =>
    strings[key][locale].replace(/\{(\w+)\}/g, (_, name: string) => String(vars[name] ?? ''))
  const rules = (): readonly string[] => strings.rulesBody[locale]
  const difficulty = (d: Difficulty) => t(d)
  const symbol = (p: Player) => p
  return { t, rules, difficulty, symbol }
}
