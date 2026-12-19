import type { RehearsalNode, RehearsalState, RehearsalTreeResponse, RehearsalTurnResponse, ReplyBubble, XRayHighlight } from '../../shared/contract'
import type { ReasonCode } from '../../shared/reasonCodes'

// Hàm thuần cho màn phòng tập: dựng cuộc chat từ cây nút (phiên có lưu) và so sánh hai nhánh sau khi rẽ.

/** Một lượt đã chơi: tin của người chơi và các bong bóng trả lời của nhân vật. */
export interface ChatTurn {
  user: string
  /** phiên có lưu: id nút tin của người chơi, để rẽ nhánh đúng chỗ */
  userNodeId?: string
  replies: string[]
  delta: number
  reasonCodes: ReasonCode[]
  score: number
  patience: number | null
  /** W3, kênh email: tiêu đề thư của người chơi, tiêu đề thư trả lời, soi từng câu trong thư người chơi */
  subject?: string
  replySubject?: string
  xray?: XRayHighlight[]
}

/** Một phía trong bảng so sánh nhánh */
export interface BranchSide {
  subject?: string
  message: string
  replies: string[]
  delta: number
  score: number
  reasonCodes: ReasonCode[]
}

export interface BranchComparison {
  previous: BranchSide
  current: BranchSide
}

/** Chữ của từng bong bóng; server cũ hoặc nút không có bubbles thì tách theo dòng. */
export function bubbleTexts(bubbles: readonly ReplyBubble[] | undefined, text: string): string[] {
  const fromBubbles = (bubbles ?? []).map((b) => b.text || b.reaction || '').filter((t) => t.trim() !== '')
  if (fromBubbles.length > 0) return fromBubbles
  const lines = text.split('\n').map((l) => l.trim()).filter((l) => l !== '')
  return lines.length > 0 ? lines : [text]
}

/** Nhánh đang chọn, từ nút gốc tới activeNodeId. Cây hỏng (vòng lặp, thiếu nút) thì dừng ở chỗ hỏng. */
export function activePath(nodes: readonly RehearsalNode[], activeNodeId: string): RehearsalNode[] {
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const path: RehearsalNode[] = []
  const seen = new Set<string>()
  let node = byId.get(activeNodeId)
  while (node && !seen.has(node.id)) {
    seen.add(node.id)
    path.unshift(node)
    node = node.parentId === null ? undefined : byId.get(node.parentId)
  }
  return path
}

/** Lời của nhân vật trong một nút: chat tách thành bong bóng, email giữ nguyên cả thư (kể cả dòng trống giữa các đoạn). */
const partnerTexts = (node: RehearsalNode, isEmail: boolean) => (isEmail ? [node.text] : bubbleTexts(node.bubbles, node.text))

const turnOf = (user: RehearsalNode, reply: RehearsalNode | undefined, isEmail: boolean): ChatTurn => ({
  user: user.text,
  userNodeId: user.id,
  replies: reply ? partnerTexts(reply, isEmail) : [],
  delta: reply?.delta ?? 0,
  reasonCodes: reply?.reasonCodes ?? [],
  score: reply?.score ?? user.score,
  patience: reply?.patience ?? user.patience,
  ...(user.subject !== undefined && { subject: user.subject }),
  ...(reply?.subject !== undefined && { replySubject: reply.subject }),
  ...(user.xray && { xray: user.xray }),
})

/** Câu mở đầu và các lượt của nhánh đang chọn. */
export function turnsFromTree(tree: RehearsalTreeResponse): { opening: string; turns: ChatTurn[] } {
  const isEmail = tree.state.channel === 'email'
  const path = activePath(tree.nodes, tree.activeNodeId)
  const first = path[0]
  const opening = first && first.role === 'partner' ? partnerTexts(first, isEmail).join('\n') : (tree.state.opening ?? '')
  const turns: ChatTurn[] = []
  path.forEach((node, i) => {
    if (node.role !== 'user') return
    const next = path[i + 1]
    turns.push(turnOf(node, next?.role === 'partner' ? next : undefined, isEmail))
  })
  return { opening, turns }
}

export const sideOfTurn = (t: ChatTurn): BranchSide => ({
  message: t.user,
  ...(t.subject !== undefined && { subject: t.subject }),
  replies: t.replies,
  delta: t.delta,
  score: t.score,
  reasonCodes: t.reasonCodes,
})

/**
 * So sánh tin đã bỏ (forkedNodeId) với tin thay thế nằm trên nhánh đang chọn: hai tin của người chơi
 * có cùng nút cha. null khi chưa có nhánh mới hoặc nút lạ.
 */
export function compareBranchesInTree(tree: RehearsalTreeResponse, forkedNodeId: string): BranchComparison | null {
  const old = tree.nodes.find((n) => n.id === forkedNodeId)
  if (!old || old.role !== 'user') return null
  const current = activePath(tree.nodes, tree.activeNodeId).find((n) => n.role === 'user' && n.parentId === old.parentId && n.id !== old.id)
  if (!current) return null
  const replyTo = (user: RehearsalNode) => tree.nodes.find((n) => n.parentId === user.id && n.role === 'partner')
  const isEmail = tree.state.channel === 'email'
  return { previous: sideOfTurn(turnOf(old, replyTo(old), isEmail)), current: sideOfTurn(turnOf(current, replyTo(current), isEmail)) }
}

/** Phần trạng thái phiên trong một phản hồi lượt (bỏ lời thoại, điểm cộng trừ, an toàn). */
export function stateOfTurn(res: RehearsalTurnResponse, previous: RehearsalState): RehearsalState {
  const {
    reply: _reply,
    bubbles: _bubbles,
    delta: _delta,
    reasonCodes: _codes,
    safety: _safety,
    secretWish: _wish,
    userNodeId: _u,
    partnerNodeId: _p,
    xray: _xray,
    replySubject: _replySubject,
    ...state
  } = res
  return { ...state, partnerName: state.partnerName || previous.partnerName, avatar: state.avatar ?? previous.avatar }
}
