import { describe, expect, it } from 'vitest'
import type { RehearsalNode, RehearsalState, RehearsalTreeResponse } from '../../shared/contract'
import { activePath, bubbleTexts, compareBranchesInTree, turnsFromTree } from './rehearsalTree'

const state: RehearsalState = {
  sessionId: 's1',
  scenarioId: 'dossier',
  partnerName: 'Lan',
  chatLang: 'vi',
  mode: 'ranked',
  goalType: 'apology',
  channel: 'chat',
  difficulty: 'medium',
  score: 30,
  emotion: 'angry',
  patience: 10,
  patienceMax: 12,
  turnIndex: 1,
  status: 'playing',
  isEphemeral: false,
}

const node = (id: string, parentId: string | null, role: 'user' | 'partner', turnIndex: number, text: string, over: Partial<RehearsalNode> = {}): RehearsalNode => ({
  id,
  parentId,
  role,
  turnIndex,
  text,
  delta: 0,
  score: 30,
  patience: 10,
  reasonCodes: [],
  ...over,
})

// Mở đầu → A (đã bỏ) → trả lời A; Mở đầu → B (đang chọn) → trả lời B
const nodes = [
  node('o', null, 'partner', 0, 'Có gì thì nói đi.'),
  node('ua', 'o', 'user', 1, 'Thôi mà'),
  node('pa', 'ua', 'partner', 1, 'Nói vậy mà nghe được à?', { delta: -5, score: 25, reasonCodes: ['MINIMIZE'] }),
  node('ub', 'o', 'user', 1, 'Mình xin lỗi'),
  node('pb', 'ub', 'partner', 1, 'Thôi được.\nNói tiếp đi...', { delta: 19, score: 49, reasonCodes: ['RESPONSIBILITY_HIGH'] }),
]
const tree: RehearsalTreeResponse = { state, nodes, activeNodeId: 'pb' }

describe('rehearsalTree', () => {
  it('nhánh đang chọn đi từ gốc tới nút đang chọn', () => {
    expect(activePath(nodes, 'pb').map((n) => n.id)).toEqual(['o', 'ub', 'pb'])
    expect(activePath(nodes, 'không có')).toEqual([])
  })

  it('cây có vòng lặp không treo', () => {
    const loop = [node('x', 'y', 'user', 1, 'x'), node('y', 'x', 'partner', 1, 'y')]
    expect(activePath(loop, 'x').map((n) => n.id)).toEqual(['y', 'x'])
  })

  it('dựng cuộc chat từ nhánh đang chọn, bong bóng tách theo dòng khi thiếu bubbles', () => {
    const { opening, turns } = turnsFromTree(tree)
    expect(opening).toBe('Có gì thì nói đi.')
    expect(turns).toEqual([
      { user: 'Mình xin lỗi', userNodeId: 'ub', replies: ['Thôi được.', 'Nói tiếp đi...'], delta: 19, reasonCodes: ['RESPONSIBILITY_HIGH'], score: 49, patience: 10 },
    ])
  })

  it('sau khi rẽ (đang đứng ở nút nhân vật trước tin) thì chưa có lượt nào', () => {
    expect(turnsFromTree({ ...tree, activeNodeId: 'o' }).turns).toEqual([])
  })

  it('so sánh tin đã bỏ với tin thay thế cùng nút cha', () => {
    expect(compareBranchesInTree(tree, 'ua')).toEqual({
      previous: { message: 'Thôi mà', replies: ['Nói vậy mà nghe được à?'], delta: -5, score: 25, reasonCodes: ['MINIMIZE'] },
      current: { message: 'Mình xin lỗi', replies: ['Thôi được.', 'Nói tiếp đi...'], delta: 19, score: 49, reasonCodes: ['RESPONSIBILITY_HIGH'] },
    })
  })

  it('chưa gửi câu mới hoặc nút không phải tin người chơi thì không có bảng so sánh', () => {
    expect(compareBranchesInTree({ ...tree, activeNodeId: 'o' }, 'ua')).toBeNull()
    expect(compareBranchesInTree(tree, 'pa')).toBeNull()
  })

  it('bong bóng ưu tiên bubbles, rỗng thì dùng chữ', () => {
    expect(bubbleTexts([{ text: 'a', delayMs: 0 }, { text: '', delayMs: 0, reaction: '👍' }], 'x')).toEqual(['a', '👍'])
    expect(bubbleTexts([], '')).toEqual([''])
  })
})
