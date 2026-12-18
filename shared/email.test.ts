import { describe, expect, it } from 'vitest'
import { classifySubject, replySubjectFor } from './email'

describe('classifySubject: tiêu đề rõ do code quyết định', () => {
  it('tiêu đề có nội dung, 4..100 ký tự thì rõ', () => {
    for (const s of ['Em xin lỗi chuyện tối qua', 'Sorry about last night', 'Re: Báo cáo nhóm 3', '  Lịch họp thứ 6  ', 'Nộp bài']) {
      expect(classifySubject(s, 'vi')).toBe('clear')
    }
  })

  it('trống, quá ngắn, quá dài, không phải chuỗi thì thiếu', () => {
    for (const s of ['', '   ', 'ok', 'abc', 'x'.repeat(101), undefined, null, 42]) {
      expect(classifySubject(s, 'vi')).toBe('missing')
    }
    expect(classifySubject('x'.repeat(100), 'en')).toBe('clear')
  })

  it('chỉ có tiền tố trả lời hay câu chào chung chung thì thiếu, ở cả hai ngôn ngữ', () => {
    for (const s of ['Re:', 'RE: ', 'Fwd:', 'Re: Fwd:', 'Re: re', 'hello', 'Hi!', 'Xin chào', 'chào', '(no subject)', 'Không có tiêu đề', 'Re: Hello', '!!!!', '😭😭😭😭']) {
      expect(classifySubject(s, 'vi')).toBe('missing')
      expect(classifySubject(s, 'en')).toBe('missing')
    }
  })

  it('giữ dấu tiếng Việt: "Chào" khác "Chào mừng tân sinh viên"', () => {
    expect(classifySubject('Chào mừng tân sinh viên', 'vi')).toBe('clear')
  })
})

describe('replySubjectFor: tiêu đề thư trả lời', () => {
  it('thêm "Re: " một lần, không nhân đôi', () => {
    expect(replySubjectFor('Em xin lỗi chuyện tối qua', 'vi')).toBe('Re: Em xin lỗi chuyện tối qua')
    expect(replySubjectFor('RE: Em xin lỗi', 'vi')).toBe('Re: Em xin lỗi')
    expect(replySubjectFor('re: Fwd: Lịch họp', 'vi')).toBe('Re: Lịch họp')
  })

  it('không có tiêu đề thì dùng chữ mặc định theo ngôn ngữ', () => {
    expect(replySubjectFor('', 'vi')).toBe('Re: Thư của bạn')
    expect(replySubjectFor(undefined, 'en')).toBe('Re: Your email')
    expect(replySubjectFor('Re:', 'en')).toBe('Re: Your email')
  })

  it('không vượt 120 ký tự', () => {
    expect([...replySubjectFor('a'.repeat(120), 'vi')].length).toBeLessThanOrEqual(120)
  })
})
