# API contract (FE ↔ BE)

Types nằm ở `shared/contract.ts`; file này giải thích hành vi. Đổi hợp đồng thì phải: (1) cả 2 người đồng ý, (2) sửa `shared/contract.ts` và file này **trong cùng 1 PR**.

| Method | Path | Body | 200 | Lỗi |
|---|---|---|---|---|
| GET | `/api/health` | – | `{ ok: true }` | – |
| GET | `/api/scenarios` | – | `Scenario[]` | – |
| POST | `/api/turn` | `TurnRequest` | `TurnResponse` | 400 `{error}` khi input sai · 404 khi scenario không tồn tại · 502 `{error}` khi AI lỗi hoặc trả JSON hỏng |
| POST | `/api/hint` | `HintRequest` | `HintResponse` | 400 · 404 · 502 |
| GET | `/api/me` | – | `MeResponse` | – |

## Ví dụ `/api/turn`
```json
// request
{ "scenarioId": "me-diem-thap", "score": 20,
  "history": [{ "role": "partner", "text": "Con giải thích cho mẹ xem 3 phẩy 5 là cái gì đây?" }],
  "message": "Con xin lỗi mẹ, con sai rồi. Tuần sau con sẽ học lại với bạn." }
// response
{ "reply": "Hừ, lần nào cũng hứa...", "delta": 12, "emotion": "angry", "score": 42, "status": "playing",
  "reasons": ["✓ Nhận lỗi cụ thể", "✓ Xưng hô lễ phép", "~ Hứa hẹn chung chung"] }
```

## Validate (server)
- `message`: chuỗi, sau khi `trim` dài 1..500 ký tự.
- `score`: số nguyên trong 0..100.
- `history`: mảng có tối đa 20 phần tử; `role` thuộc `user|partner`.
- Output của AI: `{ signals, reply }`. Server bỏ qua mọi `delta`/`emotion` AI tự ghi; điểm do `computeDelta(signals)` tính, `emotion` do `emotionFromScore` tính. Signal sai kiểu → 0/false; `reply` rỗng → 502.
- `reasons` (thêm 2026-12-10, optional): mảng chuỗi ngắn bắt đầu bằng `✓` (cộng), `~` (trung tính), `✗` (trừ) hoặc `💡` (chạm điều thầm mong). FE hiển thị thành chip.
- `Scenario.difficulty?`: `easy | medium | hard` (không có = medium). FE lấy điểm khởi đầu bằng `startScoreFor(difficulty)` và nhãn bằng `DIFFICULTY[d].label` trong `shared/game.ts`.
- `TurnRequest.difficulty?`: người chơi tự chọn ở màn chọn kịch bản, ghi đè độ khó mặc định của nhân vật. Giá trị sai thì 400.
- Câu quá đáng: response có `score: 0`, `status: 'lost'`, `delta: -score` (vượt giới hạn ±30).
- `secretWish` (optional): **chỉ** có khi `status` là `won` hoặc `lost`, để màn kết quả tiết lộ điều thầm mong.
- "Điều thầm mong" của nhân vật chỉ nằm ở `server/personas.ts`, không bao giờ có trong `/api/scenarios` hay prompt Quân sư (có test).

## Lượt có hợp lệ không
Lỗi 4xx hoặc 5xx thì FE **không** trừ lượt và giữ nguyên điểm.

## Tài khoản (v2, thêm 2026-12-12)
- `GET /api/me` luôn trả 200. `user: null` là khách. `accountsEnabled: false` nghĩa là server đang tắt phần tài khoản (`ACCOUNTS_ENABLED=false` hoặc DB lỗi): FE ẩn mọi lối vào đăng nhập, game chạy như v1.
- Giới hạn độ dài, thời hạn mã và danh sách avatar nằm trong `ACCOUNT` và `AVATARS` (`shared/contract.ts`). Kiểm tra dữ liệu dùng chung FE và BE ở `shared/account.ts`.
