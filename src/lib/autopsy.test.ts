import { describe, expect, it } from 'vitest'
import { AUTOPSY_LIMITS, type RehearsalState } from '../../shared/contract'
import { buildAutopsyRequest } from './autopsy'
import type { ChatTurn } from './rehearsalTree'

const state: RehearsalState = {
  token: 't',
  scenarioId: 'custom',
  partnerName: 'Lan',
  chatLang: 'vi',
  mode: 'ranked',
  goalType: 'apology',
  channel: 'chat',
  difficulty: 'medium',
  score: 40,
  emotion: 'angry',
  patience: 9,
  patienceMax: 12,
  turnIndex: 2,
  status: 'playing',
  isEphemeral: true,
}

const turn = (user: string, delta: number, over: Partial<ChatTurn> = {}): ChatTurn => ({
  user,
  replies: ['[mock] ừ'],
  delta,
  reasonCodes: delta > 0 ? ['RESPONSIBILITY_HIGH'] : ['MINIMIZE'],
  score: 30 + delta,
  patience: 9,
  ...over,
})

describe('buildAutopsyRequest', () => {
  it('phiên không lưu: gửi tin người chơi kèm mã lý do và delta, cùng tên, mục tiêu, ngôn ngữ, kênh', () => {
    expect(buildAutopsyRequest(state, [turn('thôi mà', -5), turn('xin lỗi em', 19)])).toEqual({
      turns: [
        { text: 'thôi mà', reasonCodes: ['MINIMIZE'], delta: -5 },
        { text: 'xin lỗi em', reasonCodes: ['RESPONSIBILITY_HIGH'], delta: 19 },
      ],
      partnerName: 'Lan',
      goalType: 'apology',
      chatLang: 'vi',
      channel: 'chat',
    })
  })

  it('phiên có lưu: chỉ gửi sessionId (server đọc nhánh đang chọn), không gửi turns', () => {
    const req = buildAutopsyRequest({ ...state, token: undefined, sessionId: 's1', channel: 'email' }, [turn('a', 1)])
    expect(req).toEqual({ sessionId: 's1', partnerName: 'Lan', goalType: 'apology', chatLang: 'vi', channel: 'email' })
  })

  it('quá giới hạn thì giữ các tin mới nhất, mỗi tin cắt theo giới hạn ký tự', () => {
    const many = Array.from({ length: AUTOPSY_LIMITS.turns + 3 }, (_, i) => turn(`tin ${i}`, 1))
    const req = buildAutopsyRequest(state, many)
    expect(req.turns).toHaveLength(AUTOPSY_LIMITS.turns)
    expect(req.turns?.[0].text).toBe('tin 3')
    const long = buildAutopsyRequest(state, [turn('x'.repeat(AUTOPSY_LIMITS.text + 10), 0)])
    expect(long.turns?.[0].text).toHaveLength(AUTOPSY_LIMITS.text)
  })
})
