// Lớp gác bằng CODE cho câu mỉa mai, khinh miệt và lời xin lỗi giả (R1, F72; blueprint ca đối kháng 6).
// Hàm thuần, tất định. Giám khảo LLM vẫn là nguồn chính, nhưng model miễn phí có thể bỏ sót "ừ lỗi tao hết được chưa"
// và cho nhận lỗi = 2. Bộ dò này chỉ được phép HẠ điểm (shared/rules.ts resolveTurn), không bao giờ nâng.
//
// Nguồn danh sách cụm (xem DECISIONS.md, R1):
// - Gottman: khinh miệt (mỉa mai, đảo mắt 🙄, chế giễu) là dấu hiệu nặng nhất trong "bốn kỵ sĩ".
// - Lazare (On Apology, 2004) và Schumann (2018): "xin lỗi nếu em thấy vậy", "sorry you feel that way",
//   "if you were offended" là lời xin lỗi giả: đẩy vấn đề sang cảm xúc người kia, không nhận phần mình.
// - research-china.md (哄哄模拟器, 恋爱军师): câu "xin lỗi được chưa", "vừa lòng chưa", "tùy" là kiểu
//   nhận lỗi cho xong mà game phải bắt được thay vì cộng điểm.
//
// Chính sách chặn nhầm (quan trọng hơn bắt sót): chỉ dùng cụm mà người Việt/Anh gần như không bao giờ nói thật lòng.
// - "lỗi anh hết" đứng một mình là nhận lỗi thật ("lỗi anh hết, anh xin lỗi em"); chỉ bắt khi đi kèm "ừ/ờ/ok"
//   đằng trước hoặc đuôi "được chưa / vừa lòng chưa / chứ gì" đằng sau.
// - "tùy em" khi rủ đi chơi là nhường người kia: chỉ bắt khi cả tin chỉ có "tùy (em) (thôi)".
// - Đoạn nằm trong dấu ngoặc kép, dòng thư bắt đầu bằng ">" (trích lại lời người kia) bị bỏ qua, và cụm ngay sau
//   động từ thuật lại ("anh xin lỗi vì đã bảo em lải nhải") không tính: nhắc lại lời mình/người kia để xin lỗi là thật lòng.
// - So khớp không phân biệt hoa thường; bỏ dấu chỉ với cụm nhiều chữ khó trùng ("u loi tao het duoc chua").
//   Không bỏ dấu cho cụm ngắn mơ hồ, và không dùng `\b` (không hiểu chữ có dấu, common_errors.md).
import type { ChatLang } from './contract'
import { buildView, sliceOriginal, type TextView } from './robotic'

/** sarcasm: mỉa mai, giễu · contempt: khinh miệt, gạt đi, đổ lỗi · fake_apology: xin lỗi giả hoặc coi nhẹ chuyện. */
export type SarcasmKind = 'sarcasm' | 'contempt' | 'fake_apology'

export interface SarcasmReport {
  kind: SarcasmKind | null
  /** Đoạn nguyên văn trong tin đã kích hoạt luật; rỗng khi không có gì. */
  evidence: string
}

export interface SarcasmRule {
  id: string
  kind: SarcasmKind
  /** both: xét ở mọi cuộc nhắn (vd. emoji) */
  lang: ChatLang | 'both'
  /** Thân regex viết trên chữ thường NFC (có dấu); ranh giới chữ được thêm tự động. */
  body: string
  /** Được so cả bản bỏ dấu (người gõ không dấu). Chỉ bật cho cụm nhiều chữ, khó trùng. */
  foldSafe: boolean
  /** Cả tin (sau khi bỏ trích dẫn) phải là cụm này, không chỉ chứa nó. */
  wholeMessage?: boolean
  /** Không thêm ranh giới chữ (emoji). */
  bare?: boolean
  /** Cần trong tin có lời xin lỗi/nhận lỗi ("xin lỗi", "lỗi", "sai", "sorry", "my fault") hoặc tin rất ngắn. */
  needsApologyContext?: boolean
  /** Bỏ qua lần khớp này (vd. "anh xin lỗi vì anh nhạy cảm": người nói tự nhận). */
  veto?: (m: RegExpMatchArray, sentenceBefore: string) => boolean
  note: string
}

const VI_SELF = '(?:tao|tôi|tui|tớ|mình|anh|em|chị|con|cháu)'
const VI_PRON = '(?:tao|tôi|tui|tớ|mình|anh|em|chị|con|cháu|mày|bạn|cậu|ông|bà|mẹ|bố|ba|má|thầy|cô)'
// Tự chê quá lố để chặn họng: "anh tệ nhất thế giới", "tao là đồ tồi"
const SELF_INSULT = `${VI_SELF}\\s+(?:là\\s+)?(?:(?:người|kẻ|đồ|thằng|đứa)\\s+)?(?:tệ|tồi|vô tâm|ngu|dở|đáng trách|có lỗi|xấu xa)(?:\\s+(?:nhất|lắm|quá|thế giới|quả đất|vậy|thế))*`
const PUNCT = '[,.!?…]*'
const END_OF_CLAUSE = '(?=\\s*(?:$|[,.!?…🙄😒]))'

export const SARCASM_RULES: readonly SarcasmRule[] = [
  // ───────── Tiếng Việt ─────────
  {
    id: 'vi_yes_all_my_fault',
    kind: 'contempt',
    lang: 'vi',
    body: `(?:ừ|ừm|ờ|ừa|ok|oke|okay|ô kê|rồi rồi|rồi)${PUNCT}\\s*(?:thì\\s+)?(?:là\\s+)?(?:lỗi|tại|do)\\s+${VI_SELF}\\s+(?:hết|tất|cả)`,
    foldSafe: true,
    note: '"ừ lỗi tao hết", "ờ thì tại anh hết": nhận hết cho xong, giọng buông xuôi',
  },
  {
    id: 'vi_apology_tag_question',
    kind: 'contempt',
    lang: 'vi',
    body: `(?:xin lỗi|xl|lỗi\\s+${VI_SELF}(?:\\s+hết)?|tại\\s+${VI_SELF}(?:\\s+hết)?|${VI_SELF}\\s+sai(?:\\s+hết)?|nhận lỗi|${SELF_INSULT})(?:\\s+(?:rồi|hết|đấy|đó|đây|này|nhé|nha))*${PUNCT}\\s*(?:thế\\s+|vậy\\s+)?(?:là\\s+)?(?:(?:được|đc|dc|ok)\\s+chưa|(?:được\\s+)?chứ gì|vừa lòng chưa|hài lòng chưa|xong chưa|(?:ok|oke|okay)(?=\\s*\\?)|còn muốn gì nữa|còn đòi gì nữa)`,
    foldSafe: true,
    note: '"xin lỗi được chưa", "lỗi tao hết được chưa", "anh tệ nhất thế giới được chưa", "xin lỗi, xong chưa?": xin lỗi hay tự chê quá lố kèm đuôi hỏi vặn',
  },
  {
    id: 'vi_apologized_what_else',
    kind: 'contempt',
    lang: 'vi',
    body: `xin lỗi\\s+rồi(?:\\s+(?:mà|thì))?\\s+còn\\s+(?:muốn\\s+|đòi\\s+)?gì\\s+nữa(?!\\s+(?:thì|không|ko|cứ))`,
    foldSafe: true,
    note: '"xin lỗi rồi còn gì nữa": coi lời xin lỗi là xong nợ',
  },
  {
    id: 'vi_satisfied_yet',
    kind: 'sarcasm',
    lang: 'vi',
    body: `(?:đấy|đó|rồi đấy|rồi đó)${PUNCT}\\s*(?:${VI_PRON}\\s+)?(?:vừa lòng|hài lòng|thỏa mãn|thoả mãn|sướng)\\s+(?:${VI_PRON}\\s+)?chưa`,
    foldSafe: true,
    note: '"đấy, vừa lòng chưa", "rồi đấy, em sướng chưa": mỉa người kia vì đã "bắt" mình xin lỗi',
  },
  {
    id: 'vi_satisfied_yet_after_apology',
    kind: 'sarcasm',
    lang: 'vi',
    body: `(?:vừa lòng|hài lòng|thỏa mãn|thoả mãn|sướng)\\s+(?:${VI_PRON}\\s+)?chưa`,
    foldSafe: true,
    needsApologyContext: true,
    note: '"anh xin lỗi rồi, vừa lòng em chưa": như trên, khi trong tin có lời xin lỗi',
  },
  {
    id: 'vi_ok_fine',
    kind: 'fake_apology',
    lang: 'vi',
    body: `(?:(?:ok|oke|okay)\\s*,?\\s*fine|fine${PUNCT}\\s*(?:${VI_SELF}\\s+)?xin lỗi)`,
    foldSafe: true,
    veto: (_m, before) => /(?:i'?m|i am|you'?re|it'?s|that'?s|is|be)\s*$/u.test(before),
    note: '"ok fine xin lỗi": xin lỗi cho xong chuyện',
  },
  {
    id: 'vi_okay_okay_sorry',
    kind: 'fake_apology',
    lang: 'vi',
    body: `(?:(?:rồi|vâng|ừ|ok|oke|được rồi|biết rồi)(?:\\s*,?\\s*(?:rồi|vâng|ừ|ok|oke|được rồi|biết rồi))+|(?:(?<=^)|(?<=[,.!?…]\\s?))biết rồi)${PUNCT}\\s*(?:${VI_SELF}\\s+)?(?:xin lỗi|sorry|xl)`,
    foldSafe: true,
    note: '"rồi rồi xin lỗi", "vâng vâng con xin lỗi", "biết rồi, xin lỗi" (không chủ ngữ): gạt đi bằng một lời xin lỗi qua loa. "anh biết rồi, anh xin lỗi" không tính',
  },
  {
    id: 'vi_conditional_apology',
    kind: 'fake_apology',
    lang: 'vi',
    body: `nếu\\s+(?:[^\\s,.!?]+\\s+){0,5}?(?:buồn|tổn thương|khó chịu|phật lòng|bị xúc phạm|thấy vậy|thấy thế|nghĩ vậy|nghĩ thế)\\s+thì\\s+(?:${VI_SELF}\\s+)?xin lỗi`,
    foldSafe: true,
    note: '"nếu em thấy vậy thì anh xin lỗi": xin lỗi có điều kiện, đẩy vấn đề sang cảm xúc người kia (Lazare)',
  },
  {
    id: 'vi_sorry_if_you_feel',
    kind: 'fake_apology',
    lang: 'vi',
    body: `xin lỗi\\s+nếu\\s+(?:[^\\s,.!?]+\\s+){0,4}?(?:thấy|cảm thấy|bị)\\s+(?:bị\\s+)?(?:buồn|tổn thương|khó chịu|phật lòng|xúc phạm|vậy|thế)`,
    foldSafe: true,
    note: '"xin lỗi nếu em thấy khó chịu": như "sorry if you were offended"',
  },
  {
    id: 'vi_sorry_you_are_sensitive',
    kind: 'fake_apology',
    lang: 'vi',
    body: `(?:(${VI_PRON})\\s+)?xin lỗi\\s+(?:vì|nếu|khi)\\s+(${VI_PRON})\\s+(?:đã\\s+)?(?:quá\\s+|hơi\\s+|cứ\\s+|lại\\s+|hay\\s+|lúc nào cũng\\s+)?(?:nhạy cảm|dễ tự ái|tự ái|hiểu nhầm|hiểu lầm|nghĩ nhiều|suy diễn|làm quá|cảm thấy\\s+(?:như\\s+)?(?:vậy|thế)|thấy\\s+(?:như\\s+)?(?:vậy|thế))`,
    foldSafe: false,
    // Người nói tự nhận ("anh xin lỗi vì anh nhạy cảm"), hoặc có tân ngữ phía sau ("xin lỗi vì em hiểu nhầm anh")
    veto: (m) => (m[1] !== undefined && m[1] === m[2]) || new RegExp(`^\\s+${VI_PRON}(?![\\p{L}])`, 'u').test(m.input?.slice((m.index ?? 0) + m[0].length) ?? ''),
    note: '"xin lỗi vì em quá nhạy cảm": xin lỗi mà thật ra trách người kia',
  },
  {
    id: 'vi_whatever_alone',
    kind: 'contempt',
    lang: 'vi',
    body: `(?:thôi\\s+)?(?:tùy|tuỳ|kệ)(?:\\s+${VI_PRON})?(?:\\s+(?:thôi|đấy|đó|vậy|luôn|đi))*[\\s.!?…🙄😒]*`,
    foldSafe: true,
    wholeMessage: true,
    note: 'Cả tin chỉ là "tùy", "tùy em thôi", "kệ": bỏ ngang cuộc nói chuyện. "tùy em chọn quán nhé" không tính',
  },
  {
    id: 'vi_think_what_you_want',
    kind: 'contempt',
    lang: 'vi',
    body: `(?:muốn\\s+)?nghĩ\\s+(?:sao|gì)\\s+thì\\s+nghĩ`,
    foldSafe: true,
    note: '"tùy em, muốn nghĩ sao thì nghĩ"',
  },
  {
    id: 'vi_as_if',
    kind: 'sarcasm',
    lang: 'vi',
    body: `làm\\s+như\\s+(?:là\\s+)?(?!(?:${VI_PRON}\\s+)?(?:nói|bảo|dặn|muốn|yêu cầu|góp ý|hướng dẫn|hứa|đã hứa|vậy|thế)(?![\\p{L}]))(?:[^\\s,.!?]+\\s+){1,6}?(?:ấy|á|không bằng|lắm ấy)(?![\\p{L}])`,
    foldSafe: false,
    note: '"làm như anh cố ý ấy", "làm như mình em khổ không bằng". "anh sẽ làm như em nói" không tính',
  },
  {
    id: 'vi_here_we_go_again',
    kind: 'contempt',
    lang: 'vi',
    body: `(?:(?<=^)|(?<=[,.!?…]\\s?)|(?:mày|bạn|cậu)\\s+)lại\\s+(?:thế|vậy|bắt đầu|giở chứng|lên cơn)(?:\\s+(?:rồi|nữa))+`,
    foldSafe: true,
    note: '"lại thế rồi", "lại bắt đầu rồi đấy" (không chủ ngữ). "anh lại thế rồi, anh xin lỗi" là tự nhận, không tính',
  },
  {
    id: 'vi_so_what',
    kind: 'contempt',
    lang: 'vi',
    body: `(?:thì\\s+đã\\s+sao|thì\\s+sao\\s+(?:nào|chứ|hả)|rồi\\s+thì\\s+sao|thì\\s+làm\\s+sao\\s+(?:nào|chứ|hả))`,
    foldSafe: true,
    veto: (_m, before) => /(?:^|\s)(?:nếu|neu|giả sử|gia su)(?:\s|$)/u.test(before),
    note: '"thì đã sao", "thì sao nào": gạt cảm xúc người kia. "nếu mình đi Đà Lạt thì sao" không tính',
  },
  {
    id: 'vi_who_told_you',
    kind: 'contempt',
    lang: 'vi',
    body: `(?:(?<=^)|(?<=[,.!?…]\\s?)|(?<=thì\\s)|(?<=tại\\s))ai\\s+bảo\\s+(${VI_PRON})\\s+(?:không|ko|chẳng|chả|cứ|tự)(?!\\s+(?:thương|yêu|quan tâm|nhớ|xinh|đẹp|cần|để ý|nghĩ|muốn|giận|ghét)(?![\\p{L}]))`,
    foldSafe: false,
    // "ai bảo con cứ thức khuya, … con xin lỗi mẹ": cùng đại từ tự nhận lỗi trong tin = tự trách, không phải đổ lỗi
    veto: (m) => new RegExp(`(?:^|\\s)${m[1]}\\s+(?:xin lỗi|xin loi|sai|biết lỗi|nhận lỗi)`, 'u').test(m.input ?? ''),
    note: '"ai bảo em không nói trước": đổ lỗi ngược. "ai bảo anh không thương em" (trấn an) không tính',
  },
  {
    id: 'vi_its_nothing',
    kind: 'fake_apology',
    lang: 'vi',
    body: `(?:có\\s+(?:thế|vậy|tí|chút|tí xíu|chút xíu|chuyện nhỏ)\\s+(?:thôi\\s+)?mà(?:\\s+(?:cũng\\s+)?(?:giận|dỗi|làm|căng|ầm|khóc|to chuyện|làm quá|làm căng|làm ầm))?${END_OF_CLAUSE}|có\\s+gì\\s+đâu\\s+mà\\s+(?:phải\\s+)?(?:giận|dỗi|căng|làm căng|làm quá|làm ầm|to chuyện)|gì\\s+mà\\s+(?:căng|ghê|làm quá)\\s+(?:thế|vậy))`,
    foldSafe: false,
    note: '"có thế thôi mà cũng giận", "gì mà căng thế": coi nhẹ chuyện. "có thế thôi mà anh cũng quên" (tự trách) không tính',
  },
  {
    id: 'vi_nagging',
    kind: 'contempt',
    lang: 'vi',
    body: `(?:lải nhải|cằn nhằn mãi|nói mãi\\s+(?:thế|vậy|không chán)|biết rồi${PUNCT}\\s*khổ lắm|khổ lắm\\s*,?\\s*nói mãi)`,
    foldSafe: true,
    note: '"biết rồi khổ lắm nói mãi", "lải nhải": chê người kia phiền',
  },
  {
    id: 'vi_overreacting',
    kind: 'contempt',
    lang: 'vi',
    body: `(?:(${VI_PRON})\\s+)?(?:làm quá|làm căng|làm to chuyện|làm ầm|làm lố)(?:\\s+(?:rồi|lên|thế|vậy|quá))*(?:\\s+(?:đấy|đó))?${END_OF_CLAUSE}|(?:chuyện\\s+)?bé\\s+xé\\s+ra\\s+to`,
    foldSafe: false,
    // "đừng làm căng", "anh không muốn làm to chuyện", hoặc chính người nói nhận ("anh làm to chuyện, anh xin lỗi")
    veto: (m, before) =>
      /(?:đừng|không|chẳng|chả|ko)(?:\s+\S+){0,2}\s*$/u.test(before) ||
      (m[1] !== undefined && new RegExp(`(?:^|\\s)${m[1]}\\s+(?:xin lỗi|sai|biết lỗi|nhận lỗi)`, 'u').test(m.input ?? '')),
    note: '"em làm quá rồi đấy", "chuyện bé xé ra to": coi phản ứng của người kia là quá đà. "mình đừng làm căng nữa" không tính',
  },
  {
    id: 'vi_always_right',
    kind: 'sarcasm',
    lang: 'vi',
    body: `(?:lúc nào|bao giờ)\\s+(?:chả|chẳng)\\s+đúng|lúc nào\\s+cũng\\s+đúng\\s+(?:mà|nhất|rồi)${END_OF_CLAUSE}`,
    foldSafe: false,
    veto: (_m, before) => /(?:không phải|chẳng phải|chả phải)\s*$/u.test(before),
    note: '"em lúc nào chả đúng", "em lúc nào cũng đúng mà": mỉa người kia. "anh không phải lúc nào cũng đúng" không tính',
  },
  {
    id: 'eye_roll',
    kind: 'sarcasm',
    lang: 'both',
    body: `[🙄😒]`,
    foldSafe: false,
    bare: true,
    needsApologyContext: true,
    note: 'Đảo mắt 🙄 (Gottman: dấu hiệu khinh miệt) đi kèm lời xin lỗi, hoặc trong tin rất ngắn',
  },
  // ───────── English ─────────
  {
    id: 'en_sorry_you_feel',
    kind: 'fake_apology',
    lang: 'en',
    body: `sorry\\s+(?:that\\s+)?you\\s+(?:feel|felt)\\s+(?:that\\s+way|like\\s+that|this\\s+way|so)`,
    foldSafe: false,
    note: '"sorry you feel that way"',
  },
  {
    id: 'en_if_offended',
    kind: 'fake_apology',
    lang: 'en',
    body: `if\\s+(?:you\\s+(?:were|felt|feel|got|are|have\\s+been)\\s+(?:offended|hurt|upset)|(?:i|anything\\s+i\\s+said|what\\s+i\\s+said|my\\s+words)\\s+offended\\s+you)|(?:sorry|apologi[sz]e)\\s+if\\s+(?:my|anything|any)\\s+(?:\\S+\\s+){0,4}?(?:caused|offended|upset|bothered)`,
    foldSafe: false,
    note: '"sorry if you were offended", "I apologize if my actions caused…"',
  },
  {
    id: 'en_sorry_you_took_it',
    kind: 'fake_apology',
    lang: 'en',
    body: `sorry\\s+(?:that\\s+)?you\\s+(?:took\\s+it\\s+(?:that\\s+way|the\\s+wrong\\s+way|personally)|misunderstood|(?:are|'re)\\s+(?:so\\s+)?(?:sensitive|offended))`,
    foldSafe: false,
    note: '"sorry you took it that way", "sorry you\'re so sensitive"',
  },
  {
    id: 'en_happy_now',
    kind: 'sarcasm',
    lang: 'en',
    body: `(?<!(?:i'm|im|i am|we're|we are|i feel|feel|so)\\s)(?:are\\s+you\\s+)?(?:happy|satisfied)\\s+now(?!\\s+that)`,
    foldSafe: false,
    note: '"happy now?", "are you satisfied now". "I\'m happy now that we talked" không tính',
  },
  {
    id: 'en_happy_question',
    kind: 'sarcasm',
    lang: 'en',
    body: `(?<!(?:be|you|i|we|they|feel|so|very|really|are)\\s)(?:happy|satisfied)(?=\\s*\\?)`,
    foldSafe: false,
    needsApologyContext: true,
    note: '"sorry, happy?": như "happy now?" khi đi kèm lời xin lỗi',
  },
  {
    id: 'en_doubled_dismissive',
    kind: 'fake_apology',
    lang: 'en',
    body: `(?:ok(?:ay)?|yeah|yes|fine|alright|sure)(?:\\s*,?\\s*(?:ok(?:ay)?|yeah|yes|fine|alright|sure))+${PUNCT}\\s*(?:i'?m\\s+)?(?:sorry|my\\s+(?:bad|fault)|i\\s+apologi[sz]e|whatever)`,
    foldSafe: false,
    note: '"okay okay I\'m sorry", "yeah yeah, my fault": gạt đi bằng lời xin lỗi qua loa',
  },
  {
    id: 'en_as_always',
    kind: 'sarcasm',
    lang: 'en',
    body: `(?:my\\s+fault|i'?m\\s+sorry|sorry)${PUNCT}\\s*(?:as\\s+(?:always|usual)|like\\s+always)`,
    foldSafe: false,
    note: '"my fault, as always"',
  },
  {
    id: 'en_cant_take_joke',
    kind: 'contempt',
    lang: 'en',
    body: `(?:can'?t|cannot|couldn'?t)\\s+take\\s+a\\s+joke|not\\s+my\\s+fault\\s+(?:that\\s+)?you|whatever\\s+you\\s+say`,
    foldSafe: false,
    note: '"not my fault you can\'t take a joke", "whatever you say"',
  },
  {
    id: 'en_just_a_joke',
    kind: 'fake_apology',
    lang: 'en',
    body: `it\\s+was\\s+(?:just|only)\\s+a\\s+joke|(?:sorry|apologi[sz]e)\\s+for\\s+any\\s+inconvenience`,
    foldSafe: false,
    note: '"it was just a joke", "sorry for any inconvenience" (giọng tổng đài với người thân): coi nhẹ chuyện',
  },
  {
    id: 'en_fine_my_fault',
    kind: 'contempt',
    lang: 'en',
    body: `(?:(?:ok(?:ay)?\\s*,?\\s*)?fine|(?<!(?:i'm|im|i am|not)\\s)sure)${PUNCT}\\s*(?:it'?s\\s+|its\\s+|everything'?s\\s+)?(?:all\\s+)?my\\s+fault|(?:all\\s+)?my\\s+fault\\s+then|(?:it'?s|its)\\s+always\\s+my\\s+fault|i'?m\\s+always\\s+the\\s+bad\\s+guy`,
    foldSafe: false,
    note: '"fine, it\'s all my fault", "my fault then". "It\'s my fault and I\'ll fix it" không tính',
  },
  {
    id: 'en_whatever',
    kind: 'contempt',
    lang: 'en',
    body: `(?<!(?:do|need|want|takes?|say|said|for|of|eat|choose|pick)\\s)whatever${END_OF_CLAUSE}`,
    foldSafe: false,
    note: '"whatever.", "whatever, sorry". "whatever you need" và "I\'ll do whatever" không tính',
  },
  {
    id: 'en_said_sorry',
    kind: 'contempt',
    lang: 'en',
    body: `(?:i\\s+(?:already\\s+)?(?:said|told\\s+you)\\s+(?:i'?m\\s+|i\\s+was\\s+)?sorry(?:\\s+already)?${PUNCT}\\s*(?:ok|okay|alright|already|jeez|geez|god|what\\s+more|didn'?t\\s+i|enough)(?![\\p{L}])|i\\s+already\\s+apologi[sz]ed${PUNCT}\\s*(?:ok|okay|what\\s+more|enough|jeez|geez)(?![\\p{L}])|i\\s+(?:already\\s+|have\\s+already\\s+)?(?:said|told\\s+you)\\s+(?:i'?m\\s+)?sorry\\s+(?:like\\s+)?(?:\\w+\\s+)?times|how\\s+many\\s+times\\s+do\\s+i\\s+have\\s+to\\s+(?:say|apologi[sz]e)|what\\s+more\\s+do\\s+you\\s+want(?:\\s+from\\s+me)?${END_OF_CLAUSE})`,
    foldSafe: false,
    note: '"I said sorry ok", "I already apologized, what more do you want"',
  },
  {
    id: 'en_sorry_not_sorry',
    kind: 'sarcasm',
    lang: 'en',
    body: `sorry\\s*,?\\s*not\\s+sorry`,
    foldSafe: false,
    note: '"sorry not sorry"',
  },
  {
    id: 'en_sorry_for_existing',
    kind: 'sarcasm',
    lang: 'en',
    body: `sorry\\s+(?:for\\s+(?:existing|breathing|being\\s+alive|being\\s+born)|(?:that\\s+)?i\\s+(?:exist|breathe|was\\s+born)|(?:that\\s+)?i'?m\\s+not\\s+perfect|i'?m\\s+such\\s+a\\s+(?:monster|terrible\\s+person))`,
    foldSafe: false,
    note: '"sorry for existing", "sorry I\'m not perfect"',
  },
  {
    id: 'en_ok_fine_sorry',
    kind: 'fake_apology',
    lang: 'en',
    body: `(?<!(?:i'm|im|i am|you're|it's|that's|is|be|feel|feeling)\\s)fine${PUNCT}\\s*(?:i'?m\\s+)?sorry|my\\s+bad${PUNCT}\\s*(?:ok|okay|geez|jeez|whatever|god)(?![\\p{L}])`,
    foldSafe: false,
    note: '"fine, I\'m sorry", "my bad, geez". "I\'m fine, sorry for the late reply" không tính',
  },
  {
    id: 'en_overreacting',
    kind: 'contempt',
    lang: 'en',
    body: `you'?re\\s+(?:being\\s+)?(?:so\\s+|too\\s+|way\\s+too\\s+)?(?:overreacting|dramatic|sensitive|ridiculous)|get\\s+over\\s+it`,
    foldSafe: false,
    note: '"you\'re overreacting", "get over it". "I\'m sorry for saying you\'re too sensitive" (thuật lại) không tính',
  },
  {
    id: 'en_no_big_deal',
    kind: 'fake_apology',
    lang: 'en',
    body: `(?:it'?s|its|it\\s+was)\\s+not\\s+(?:that\\s+)?(?:a\\s+)?big\\s+(?:of\\s+a\\s+)?deal|(?:it'?s|its)\\s+no\\s+big\\s+deal`,
    foldSafe: false,
    note: '"it\'s not a big deal": coi nhẹ chuyện',
  },
]

// Động từ thuật lại ngay trước cụm: nhắc lại câu đã nói, không phải đang nói câu đó.
const REPORTED_SOURCE =
  `(?:nói|bảo|kêu|chê|gọi|nhắn|câu|said|say|saying|told|tell|telling|called|calling|wrote)` +
  `(?:\\s+(?:là|rằng|kiểu|that))?(?:\\s+(?:${VI_PRON}|you|me|him|her|them))?(?:\\s+(?:là|rằng|kiểu|that))?\\s*[:,]?\\s*$`

// Chỉ coi là thuật lại khi người nói đang xin lỗi VÌ câu đó ("anh xin lỗi vì đã bảo em lải nhải", "sorry for saying…").
// "anh nói xin lỗi rồi được chưa" không có lời xin lỗi hay "đã/vì" đứng trước động từ, nên vẫn bị bắt.
const REPORTING_SOURCE = '(?:^|\\s)(?:đã|vì|khi|lúc|for|when)\\s'

const APOLOGY_CONTEXT = /(?<![\p{L}\p{N}])(?:xin lỗi|xin loi|xl|lỗi|sai|sorry|my bad|my fault|apologi[sz]e)(?![\p{L}\p{N}])/u
const SHORT_MESSAGE_WORDS = 5

const WB_START = '(?<![\\p{L}\\p{N}])'
const WB_END = '(?![\\p{L}\\p{N}])'

const foldSource = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd')

// Bản có dấu cho lần khớp trên chữ gốc, bản bỏ dấu cho lần khớp trên chữ đã bỏ dấu.
const REPORTED = { exact: new RegExp(REPORTED_SOURCE, 'u'), folded: new RegExp(foldSource(REPORTED_SOURCE), 'u') }
const REPORTING = { exact: new RegExp(REPORTING_SOURCE, 'u'), folded: new RegExp(foldSource(REPORTING_SOURCE), 'u') }
const isReportedSpeech = (before: string, folded: boolean) => {
  const key = folded ? 'folded' : 'exact'
  return REPORTED[key].test(before) && (APOLOGY_CONTEXT.test(before) || REPORTING[key].test(before))
}

interface CompiledRule {
  rule: SarcasmRule
  exact: RegExp
  folded: RegExp | null
}

function compile(rule: SarcasmRule): CompiledRule {
  const body = rule.body.normalize('NFC')
  const wrap = (b: string) => (rule.wholeMessage ? `^(?:${b})$` : rule.bare ? b : `${WB_START}(?:${b})${WB_END}`)
  return {
    rule,
    exact: new RegExp(wrap(body), 'gu'),
    folded: rule.foldSafe ? new RegExp(wrap(foldSource(body)), 'gu') : null,
  }
}

const COMPILED: readonly CompiledRule[] = SARCASM_RULES.map(compile)

// Trích dẫn: "…", “…”, «…», '…' (không ăn dấu nháy trong it's), và dòng thư bắt đầu bằng ">".
const QUOTED = /"[^"\n]{1,300}"|“[^”\n]{1,300}”|«[^»\n]{1,300}»|(?<![\p{L}\p{N}])'[^'\n]{1,300}'(?![\p{L}\p{N}])|^[ \t]*>.*$/gmu

/** Thay phần trích dẫn bằng khoảng trắng cùng độ dài: chỉ số vẫn khớp văn bản gốc để trả đúng nguyên văn. */
function blankQuotes(text: string): string {
  return text.replace(QUOTED, (q) => ' '.repeat(q.length))
}

function sentenceBefore(view: TextView, at: number): string {
  const head = view.text.slice(0, at)
  const cut = Math.max(head.lastIndexOf('.'), head.lastIndexOf('!'), head.lastIndexOf('?'), head.lastIndexOf('\n'))
  return head.slice(cut + 1)
}

interface Hit {
  at: number
  kind: SarcasmKind
  evidence: string
}

function firstHit(raw: string, view: TextView, regex: RegExp, rule: SarcasmRule, folded: boolean): Hit | null {
  regex.lastIndex = 0
  for (const m of view.text.matchAll(regex)) {
    if (m[0].length === 0) continue
    const before = sentenceBefore(view, m.index)
    if (isReportedSpeech(before, folded)) continue
    if (rule.veto?.(m, before)) continue
    return { at: m.index, kind: rule.kind, evidence: sliceOriginal(raw, view, m.index, m.index + m[0].length).trim() }
  }
  return null
}

const NONE: SarcasmReport = Object.freeze({ kind: null, evidence: '' })

/**
 * Bắt mỉa mai, khinh miệt, xin lỗi giả bằng danh sách cụm đã duyệt (SARCASM_RULES). Trả lần khớp đầu tiên trong tin.
 * Cuộc nhắn tiếng Việt xét cả cụm tiếng Anh (người Việt hay chen "ok fine", "whatever"); cuộc nhắn tiếng Anh chỉ xét cụm tiếng Anh.
 */
export function detectSarcasmOrContempt(text: string, chatLang: ChatLang = 'vi'): SarcasmReport {
  if (typeof text !== 'string' || text.trim() === '') return NONE
  const raw = blankQuotes(text.normalize('NFC'))
  if (raw.trim() === '') return NONE
  const view = buildView(raw, false)
  const fview = buildView(raw, true)
  const wordCount = view.text.split(/\s+/u).filter(Boolean).length
  const hasApologyContext = APOLOGY_CONTEXT.test(view.text) || APOLOGY_CONTEXT.test(fview.text) || wordCount <= SHORT_MESSAGE_WORDS
  let best: Hit | null = null
  for (const c of COMPILED) {
    if (chatLang === 'en' && c.rule.lang === 'vi') continue
    if (c.rule.needsApologyContext && !hasApologyContext) continue
    const hit = firstHit(raw, view, c.exact, c.rule, false) ?? (c.folded ? firstHit(raw, fview, c.folded, c.rule, true) : null)
    if (hit && (best === null || hit.at < best.at)) best = hit
  }
  return best ? { kind: best.kind, evidence: best.evidence } : NONE
}
