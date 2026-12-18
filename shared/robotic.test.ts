import { describe, expect, it } from 'vitest'
import { detectRobotic, isNearRepeat, messageSimilarity, ROBOTIC_THRESHOLD, type RoboticReport } from './robotic'

const chatVi = { channel: 'chat', lang: 'vi' } as const
const chatEn = { channel: 'chat', lang: 'en' } as const
const ids = (r: RoboticReport) => r.features.map((f) => f.id)
const spansOf = (r: RoboticReport, id: string) => r.features.find((f) => f.id === id)?.spans ?? []

// Văn mẫu kiểu ChatGPT, khoảng 400 ký tự, không có tiểu từ khẩu ngữ nào.
const TEMPLATE_VI =
  'Mình hoàn toàn hiểu cảm xúc của bạn lúc này. Việc mình quên ngày kỷ niệm của chúng ta là một sai lầm nghiêm trọng và mình xin chịu hoàn toàn trách nhiệm. ' +
  'Tuy nhiên, mình muốn bạn biết rằng điều này không phản ánh tình cảm mình dành cho bạn. ' +
  'Bên cạnh đó, mình sẽ chủ động lên kế hoạch để bù đắp cho bạn trong thời gian tới. ' +
  'Tóm lại, mình luôn trân trọng mối quan hệ này và mong bạn cho mình một cơ hội để sửa sai.'

const TEMPLATE_EN = [
  'I completely understand how you feel, and your feelings are valid.',
  '',
  'Here is what I want to say:',
  '',
  '- **Responsibility:** I forgot our anniversary, and that was wrong.',
  '- **Reflection:** Furthermore, I should have set a reminder.',
  '- **Next steps:** Moreover, I will plan a special dinner this weekend.',
  '',
  'In conclusion, I truly value our relationship.',
].join('\n')

// Tin dài nhưng là người thật đang bực: viết thường, nhiều tiểu từ, viết tắt.
const RANT_VI =
  'trời ơi em nói bao nhiêu lần rồi mà anh vẫn quên là sao hả, em chờ cả tối luôn đó, điện thoại thì ko nghe, tin nhắn thì ko trả lời, giờ mới nhắn xin lỗi thì em biết làm sao đây, mệt anh lắm á'

// Email trang trọng, có cấu trúc nhưng không dùng câu mẫu nào.
const FORMAL_EMAIL_VI = [
  'Kính gửi thầy Minh,',
  '',
  'Em là Nguyễn Văn An, sinh viên lớp AI K22. Em viết email này để xin phép thầy về việc nộp muộn bài tập lớn môn Học máy. Tuần trước em bị sốt cao và phải nằm viện ba ngày, em có đính kèm giấy xác nhận của bệnh viện ạ. Em biết hạn nộp là thứ Sáu tuần trước và em đã không báo thầy sớm hơn, đó là lỗi của em.',
  '',
  'Hiện tại em đã hoàn thành phần tiền xử lý dữ liệu và huấn luyện mô hình cơ sở. Phần còn lại là đánh giá mô hình và viết báo cáo, em dự kiến xong trước tối thứ Tư tuần này. Ngoài ra, nếu thầy thấy cần, em có thể gửi trước bản nháp để thầy xem hướng làm có đúng không ạ.',
  '',
  'Em mong thầy cân nhắc cho em nộp bổ sung trong thời hạn trên. Nếu không được, em xin nhận mức trừ điểm theo quy định của môn học. Em cũng đã rút kinh nghiệm và sẽ báo sớm cho thầy nếu có việc đột xuất.',
  '',
  'Em cảm ơn thầy đã dành thời gian đọc email ạ.',
  '',
  'Trân trọng,',
  'Nguyễn Văn An',
].join('\n')

describe('detectRobotic: tin nhắn tự nhiên không bị phạt', () => {
  it.each([
    'anh xin lỗi, anh quên thật 😞',
    'ừ em ơi anh sai rồi, mai anh qua đón em nhé',
    'Dạ con xin lỗi mẹ ạ, kỳ này con học không tốt',
    'thôi mà sorry, deadline dí quá nên t quên mất',
  ])('tin tiếng Việt ngắn "%s" có điểm < 0.2', (text) => {
    const r = detectRobotic(text, chatVi)
    expect(r.score).toBeLessThan(0.2)
    expect(r.isRobotic).toBe(false)
  })

  it.each([
    "i'm so sorry, i completely forgot. can i come over now?",
    "Hi Dr. Harris, I'm sorry for submitting late. No excuse, I mismanaged my time.",
  ])('tin tiếng Anh ngắn "%s" có điểm < 0.2', (text) => {
    const r = detectRobotic(text, chatEn)
    expect(r.score).toBeLessThan(0.2)
    expect(r.isRobotic).toBe(false)
  })

  it('tin dài nhưng đang bực, đầy tiểu từ, không bị coi là văn mẫu', () => {
    expect([...RANT_VI].length).toBeGreaterThan(160)
    const r = detectRobotic(RANT_VI, chatVi)
    expect(r.isRobotic).toBe(false)
    expect(ids(r)).not.toContain('no_particles')
    expect(ids(r)).not.toContain('over_polished')
  })

  it('một từ nối đơn lẻ trong tin ngắn chỉ là tín hiệu yếu', () => {
    const r = detectRobotic('Tuy nhiên anh vẫn sai, anh xin lỗi em', chatVi)
    expect(ids(r)).toEqual(['formal_connectors'])
    expect(r.isRobotic).toBe(false)
  })

  it('tin ngắn không có tiểu từ không bao giờ dính no_particles', () => {
    const r = detectRobotic('Anh xin lỗi vì đã quên sinh nhật của em.', chatVi)
    expect(ids(r)).not.toContain('no_particles')
  })

  it('"thứ ba" là ngày trong tuần, không bị tính là liệt kê', () => {
    const r = detectRobotic('thứ ba anh qua đón em, thứ hai anh bận họp rồi', chatVi)
    expect(ids(r)).not.toContain('list_structure')
  })
})

describe('detectRobotic: văn mẫu kiểu ChatGPT', () => {
  it('câu ngắn nhưng đúng khuôn ChatGPT (đồng cảm mẫu + Thứ nhất/Thứ hai) vẫn là robotic, cả VI lẫn EN', () => {
    expect(detectRobotic('Tôi hoàn toàn hiểu cảm xúc của bạn. Thứ nhất, tôi xin lỗi. Thứ hai, tôi sẽ cải thiện.', chatVi).isRobotic).toBe(true)
    const en = detectRobotic('I completely understand your feelings. Firstly, I apologize. Secondly, I will improve.', { channel: 'chat', lang: 'en' })
    expect(en.isRobotic).toBe(true)
    expect(ids(en)).toEqual(expect.arrayContaining(['empathy_template', 'formal_connectors']))
  })
  it('tin thật ngắn kiểu người nhắn không bị bắt nhầm', () => {
    expect(detectRobotic('sorry babe, I totally forgot, dinner friday?', { channel: 'chat', lang: 'en' }).score).toBe(0)
    expect(detectRobotic('Anh biết anh sai rồi, hôm đó anh mải game quá quên mất kỷ niệm của mình', chatVi).score).toBe(0)
  })
  it('lời xin lỗi tiếng Việt dài, đồng cảm khuôn mẫu và từ nối văn viết thì là robotic', () => {
    expect([...TEMPLATE_VI].length).toBeGreaterThan(380)
    const r = detectRobotic(TEMPLATE_VI, chatVi)
    expect(r.isRobotic).toBe(true)
    expect(r.score).toBeGreaterThanOrEqual(ROBOTIC_THRESHOLD)
    expect(ids(r)).toEqual(expect.arrayContaining(['empathy_template', 'formal_connectors', 'length_vs_channel', 'no_particles']))
    expect(spansOf(r, 'empathy_template')).toContain('Mình hoàn toàn hiểu cảm xúc của bạn')
    expect(spansOf(r, 'formal_connectors')).toEqual(['Tuy nhiên', 'Bên cạnh đó', 'Tóm lại'])
  })

  it('mọi span đều là chuỗi con đúng nguyên văn', () => {
    for (const text of [TEMPLATE_VI, TEMPLATE_EN]) {
      for (const f of detectRobotic(text, chatVi).features) {
        for (const span of f.spans) expect(text).toContain(span)
      }
    }
  })

  it('bản tiếng Anh có gạch đầu dòng markdown thì là robotic và có markup', () => {
    const r = detectRobotic(TEMPLATE_EN, chatEn)
    expect(r.isRobotic).toBe(true)
    expect(ids(r)).toEqual(expect.arrayContaining(['markup', 'empathy_template', 'formal_connectors']))
    expect(spansOf(r, 'markup')).toContain('**Responsibility:**')
    expect(spansOf(r, 'empathy_template')).toEqual(
      expect.arrayContaining(['I completely understand how you feel', 'your feelings are valid', 'I truly value']),
    )
    expect(spansOf(r, 'formal_connectors')).toEqual(['Furthermore', 'Moreover', 'In conclusion'])
  })

  it('câu đồng cảm mẫu gõ không dấu hoặc thêm chữ vẫn bị nhận ra', () => {
    for (const text of [
      'minh hoan toan hieu cam xuc cua ban',
      'Mình hoàn toàn hiểu được cảm xúc của bạn',
      'Tôi hiểu rằng bạn đang cảm thấy rất buồn',
      'cảm xúc của bạn là hoàn toàn hợp lý',
      'I sincerely apologize for any inconvenience.',
    ]) {
      expect(ids(detectRobotic(text, chatVi))).toContain('empathy_template')
    }
  })

  it('văn bản dạng NFD (bàn phím macOS) vẫn khớp và span vẫn đúng nguyên văn', () => {
    const nfd = 'Tuy nhiên, mình hoàn toàn hiểu cảm xúc của bạn.'.normalize('NFD')
    const r = detectRobotic(nfd, chatVi)
    expect(ids(r)).toEqual(expect.arrayContaining(['empathy_template', 'formal_connectors']))
    for (const f of r.features) for (const span of f.spans) expect(nfd).toContain(span)
  })

  it('danh sách đánh số trong tin chat dính list_structure', () => {
    const r = detectRobotic('1. Anh quên ngày kỷ niệm\n2. Anh không gọi lại\n3. Anh sẽ sửa', chatVi)
    expect(ids(r)).toContain('list_structure')
    expect(spansOf(r, 'list_structure')).toContain('1. Anh quên ngày kỷ niệm')
  })
})

describe('detectRobotic: kênh nhắn ảnh hưởng tới kết quả', () => {
  it('email trang trọng ~900 ký tự trên kênh email thì không robotic', () => {
    const n = [...FORMAL_EMAIL_VI].length
    expect(n).toBeGreaterThan(800)
    expect(n).toBeLessThan(1200)
    const r = detectRobotic(FORMAL_EMAIL_VI, { channel: 'email', lang: 'vi' })
    expect(r.isRobotic).toBe(false)
    expect(r.score).toBeLessThan(0.2)
    expect(ids(r)).not.toContain('length_vs_channel')
  })

  it('cùng email đó gửi qua kênh chat thì dính length_vs_channel', () => {
    const r = detectRobotic(FORMAL_EMAIL_VI, chatVi)
    expect(ids(r)).toContain('length_vs_channel')
    expect(r.score).toBeGreaterThan(detectRobotic(FORMAL_EMAIL_VI, { channel: 'email', lang: 'vi' }).score)
  })
})

describe('detectRobotic: đầu vào bất thường', () => {
  it.each([
    ['chuỗi rỗng', ''],
    ['chỉ khoảng trắng', '   \n\t  '],
    ['chỉ emoji', '😭😭😭🙏'],
    ['5000 ký tự', 'Tuy nhiên, mình hoàn toàn hiểu cảm xúc của bạn. '.repeat(110).slice(0, 5000)],
    ['5000 ký tự một chữ', 'a'.repeat(5000)],
  ])('không throw với %s và điểm luôn trong 0..1', (_label, text) => {
    for (const channel of ['chat', 'email'] as const) {
      for (const lang of ['vi', 'en'] as const) {
        const r = detectRobotic(text, { channel, lang })
        expect(r.score).toBeGreaterThanOrEqual(0)
        expect(r.score).toBeLessThanOrEqual(1)
        expect(r.isRobotic).toBe(r.score >= ROBOTIC_THRESHOLD)
      }
    }
  })

  it('chuỗi rỗng có điểm 0 và không có đặc trưng nào', () => {
    expect(detectRobotic('', chatVi)).toEqual({ score: 0, isRobotic: false, features: [] })
  })

  it('điểm được làm tròn 2 chữ số', () => {
    const { score } = detectRobotic(TEMPLATE_EN, { channel: 'email', lang: 'en' })
    expect(Math.round(score * 100) / 100).toBe(score)
  })
})

describe('detectRobotic: tất định', () => {
  it('cùng đầu vào cho cùng báo cáo', () => {
    for (const text of [TEMPLATE_VI, TEMPLATE_EN, RANT_VI, FORMAL_EMAIL_VI]) {
      expect(detectRobotic(text, chatVi)).toEqual(detectRobotic(text, chatVi))
    }
  })
})

describe('messageSimilarity và isNearRepeat', () => {
  it('giống nhau sau khi bỏ hoa thường, dấu, dấu câu thì ≈ 1', () => {
    expect(messageSimilarity('Anh xin lỗi em!!', 'anh xin loi em')).toBeGreaterThanOrEqual(0.9)
    expect(messageSimilarity('Anh   xin lỗi, EM.', 'anh xin lỗi em')).toBe(1)
  })

  it('hai tin khác nhau thì < 0.5', () => {
    expect(messageSimilarity('anh xin lỗi em', 'tối nay mình đi ăn lẩu được không')).toBeLessThan(0.5)
    expect(messageSimilarity('i forgot your birthday', 'can we talk tomorrow morning?')).toBeLessThan(0.5)
  })

  it('chuỗi rỗng hoặc chỉ dấu câu thì trả 0, không throw', () => {
    expect(messageSimilarity('', '')).toBe(0)
    expect(messageSimilarity('', 'anh xin lỗi')).toBe(0)
    expect(messageSimilarity('!!!', '...')).toBe(0)
  })

  it('kết quả luôn nằm trong 0..1 và đối xứng', () => {
    const a = 'anh xin lỗi em nhiều lắm'
    const b = 'anh xin lỗi em'
    const s = messageSimilarity(a, b)
    expect(s).toBeGreaterThan(0)
    expect(s).toBeLessThanOrEqual(1)
    expect(messageSimilarity(b, a)).toBe(s)
  })

  it('isNearRepeat bắt tin lặp lại gần như y nguyên', () => {
    expect(isNearRepeat('Anh xin lỗi em!!', ['mai anh qua đón em', 'anh xin loi em'])).toBe(true)
  })

  it('isNearRepeat bỏ qua tin mới thật sự và lịch sử rỗng', () => {
    expect(isNearRepeat('mai anh qua đón em đi ăn nhé', ['anh xin lỗi em'])).toBe(false)
    expect(isNearRepeat('anh xin lỗi em', [])).toBe(false)
    expect(isNearRepeat('', [''])).toBe(false)
  })

  it('isNearRepeat tôn trọng ngưỡng truyền vào', () => {
    expect(isNearRepeat('anh xin lỗi em nhiều lắm', ['anh xin lỗi em'], 0.5)).toBe(true)
    expect(isNearRepeat('anh xin lỗi em nhiều lắm', ['anh xin lỗi em'])).toBe(false)
  })
})
