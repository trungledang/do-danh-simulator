# API contract (FE ↔ BE)

Types nằm ở `shared/contract.ts`; file này giải thích hành vi. Đổi hợp đồng thì phải: (1) cả 2 người đồng ý, (2) sửa `shared/contract.ts` và file này **trong cùng 1 PR**.

| Method | Path | Body | 200 | Lỗi |
|---|---|---|---|---|
| GET | `/api/health` | – | `{ ok: true }` | – |
| GET | `/api/scenarios` | – | `Scenario[]` | – |
| POST | `/api/turn` | `TurnRequest` | `TurnResponse` | 400 `{error}` khi input sai · 404 khi scenario không tồn tại · 502 `{error}` khi AI lỗi hoặc trả JSON hỏng |
| POST | `/api/hint` | `HintRequest` | `HintResponse` | 400 · 404 · 502 |

## Ví dụ `/api/turn`
```json
// request
{ "scenarioId": "me-diem-thap", "score": 20,
  "history": [{ "role": "partner", "text": "Con giải thích cho mẹ xem 3 phẩy 5 là cái gì đây?" }],
  "message": "Con xin lỗi mẹ, con sai rồi. Tuần sau con sẽ học lại với bạn." }
// response
{ "reply": "Hừ, lần nào cũng hứa...", "delta": 12, "emotion": "sulky", "score": 32, "status": "playing" }
```

## Validate (server)
- `message`: chuỗi, sau khi `trim` dài 1..500 ký tự.
- `score`: số nguyên trong 0..100.
- `history`: mảng có tối đa 20 phần tử; `role` thuộc `user|partner`.
- Output của AI: parse JSON, kẹp `delta` về −30..30, `emotion` sai thì đổi thành `angry`, `reply` rỗng thì trả 502.

## Lượt có hợp lệ không
Lỗi 4xx hoặc 5xx thì FE **không** trừ lượt và giữ nguyên điểm.
