# API contract (FE ↔ BE)

Types nằm ở `shared/contract.ts`; file này giải thích hành vi. Đổi hợp đồng thì phải: (1) cả 2 người đồng ý, (2) sửa `shared/contract.ts` và file này **trong cùng 1 PR**.

| Method | Path | Body | 200 | Lỗi |
|---|---|---|---|---|
| GET | `/api/health` | – | `{ ok: true }` | – |
| GET | `/api/scenarios` | `?lang=vi\|en` (không bắt buộc) | `Scenario[]` | – |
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
- `reasonCodes` (thêm 2026-12-18, v3.0 W0, optional): cùng nội dung với `reasons` nhưng là mã bất biến trong `shared/reasonCodes.ts`, ví dụ `["RESPONSIBILITY_HIGH", "RESPECT_HIGH", "REPAIR_PARTIAL"]`. FE đổi ra chữ theo ngôn ngữ giao diện (`src/i18n`). Danh sách mã chỉ thêm vào cuối, không đổi tên hay xoá. Tin của nhân vật trong ván do server giữ (`SavedMessage`) cũng có trường này; ván lưu trước v3.0 thì không có.
- `Scenario.difficulty?`: `easy | medium | hard` (không có = medium). FE lấy điểm khởi đầu bằng `startScoreFor(difficulty)` và nhãn bằng `DIFFICULTY[d].label` trong `shared/game.ts`.
- `TurnRequest.difficulty?`: người chơi tự chọn ở màn chọn kịch bản, ghi đè độ khó mặc định của nhân vật. Giá trị sai thì 400.
- `chatLang` (thêm 2026-12-18, v3.0 W0, optional, `vi | en`): ngôn ngữ của cuộc nhắn, tách khỏi ngôn ngữ giao diện. `GET /api/scenarios?lang=en` trả bản viết bản địa tiếng Anh của 5 kịch bản (cùng `id`, có `chatLang: "en"`); `lang` lạ hoặc không gửi thì trả tiếng Việt như v2. `TurnRequest.chatLang` và `HintRequest.chatLang` chọn prompt và hồ sơ nhân vật cùng ngôn ngữ; không gửi = `vi`, giá trị sai thì 400. Ở tiếng Anh, `respect` chấm giọng điệu lịch sự, không trịch thượng, không đòi "dạ/ạ". Ván do server giữ (`gameId`) hiện chỉ có tiếng Việt.
- `bubbles` (thêm 2026-12-18, v3.0 W1, optional): lời nhân vật tách 1–4 tin `{ text, delayMs, reaction? }` (`ReplyBubble` trong `shared/bubbles.ts`). Số tin kẹp theo cảm xúc do code tính (rất giận 1, giận 2, dỗi 3, sắp nguôi/vui 4), mỗi tin ≤ 180 ký tự, tổng ≤ 450. `delayMs` là nhịp gõ gợi ý ở tốc độ tự nhiên; FE tự rút ngắn theo cài đặt tốc độ hoặc giảm chuyển động. `reply` vẫn có, bằng các tin nối bằng xuống dòng, nên FE cũ chạy nguyên.
- `safety` (thêm 2026-12-18, v3.0 W1, optional): chỉ có khi tin nhắn người chơi nói tới khủng hoảng thật (tự hại, bị bạo hành). `{ kind: 'self_harm' | 'abuse', title, message, hotlines: [{ label, number }] }` (`shared/safety.ts`). Khi đó lượt KHÔNG được tính và không được lưu vào ván: `delta` 0, `score` giữ nguyên, `status` `playing`, `reasonCodes` `["SAFETY_CRISIS"]`, `bubbles` rỗng, `reply` = `safety.message` cho FE cũ. Câu rõ nghĩa bị chặn bằng code, không gửi cho AI.
- Luật chấm v3 ở chế độ cổ điển (cùng `/api/turn`): code tự đo văn mẫu (`ROBOTIC_TONE`: trừ điểm, điểm cộng còn một nửa) và tin lặp gần y hệt tin trước của chính người chơi (`REPEAT`), không chỉ tin AI. Điều thầm mong chỉ cộng một lần mỗi ván. Mức 2 của nhận lỗi/thấu hiểu/bù đắp cần câu trích nguyên văn từ tin nhắn, không có thì tính mức 1.
- Câu quá đáng: response có `score: 0`, `status: 'lost'`, `delta: -score` (vượt giới hạn ±30).
- `secretWish` (optional): **chỉ** có khi `status` là `won` hoặc `lost`, để màn kết quả tiết lộ điều thầm mong.
- "Điều thầm mong" của nhân vật chỉ nằm ở `server/personas.ts`, không bao giờ có trong `/api/scenarios` hay prompt Quân sư (có test).

## Lượt có hợp lệ không
Lỗi 4xx hoặc 5xx thì FE **không** trừ lượt và giữ nguyên điểm.

## Tài khoản (v2, thêm 2026-12-12)
- `GET /api/me` luôn trả 200. `user: null` là khách. `accountsEnabled: false` nghĩa là server đang tắt phần tài khoản (`ACCOUNTS_ENABLED=false` hoặc DB lỗi): FE ẩn mọi lối vào đăng nhập, game chạy như v1.
- `publicDemo: true` (F79, thêm 2026-12-22) chỉ có khi server chạy bản dùng thử công khai (`PUBLIC_DEMO=true`): FE hiện lời báo riêng tư một lần trước khi dùng. Không có khoá này = chạy bình thường.
- `GET /api/debug/ip` (F79) chỉ có khi `DEBUG_CLIENT_IP=true`: trả `{ ip, forwardedFor }` mà giới hạn lượt đang dùng, để kiểm `TRUST_PROXY` sau khi deploy. Tắt thì 404.
- Giới hạn độ dài, thời hạn mã và danh sách avatar nằm trong `ACCOUNT` và `AVATARS` (`shared/contract.ts`). Kiểm tra dữ liệu dùng chung FE và BE ở `shared/account.ts`.

| Method | Path | Body | 200 | Lỗi riêng |
|---|---|---|---|---|
| POST | `/api/auth/register` | `RegisterRequest` | `CodeSentResponse` | 502 không gửi được email |
| POST | `/api/auth/verify` | `VerifyRequest` | `{ user: Me }` + cookie | 409 email vừa có tài khoản |
| POST | `/api/auth/resend` | `{ pendingId }` | `CodeSentResponse` | 404 quá cũ · 429 chưa đủ 60 giây |
| POST | `/api/auth/login` | `LoginRequest` | `LoginResponse` + cookie | 401 sai email hoặc mật khẩu |
| POST | `/api/auth/google` | `GoogleLoginRequest` | `{ user: Me }` + cookie | 401 token không hợp lệ · 409 phải dùng email và mật khẩu · 404 chưa cấu hình |
| POST | `/api/auth/logout` | – | `{ ok: true }` | – |
| POST | `/api/auth/forgot` | `{ email }` | `CodeSentResponse` | – |
| POST | `/api/auth/reset` | `ResetPasswordRequest` | `{ user: Me }` + cookie | – |
| PATCH | `/api/me` | `UpdateProfileRequest` | `{ user: Me }` | 401 |
| POST | `/api/me/password` | `ChangePasswordRequest` | `{ ok: true }` | 401 |
| DELETE | `/api/me` | `DeleteAccountRequest` | `{ ok: true }` | 401 |
| GET | `/api/me/settings` | – | `SettingsResponse` | 401 |
| PUT | `/api/me/settings` | `GameSettings` | `SettingsResponse` | 401 |

- Mọi lỗi có dạng `ApiError`. 400 kèm `field` để hiện lỗi đúng ô; 429 kèm `retryAfterSeconds`.
- **Đổi mật khẩu và xoá tài khoản** cần một trong hai: `currentPassword`, hoặc `googleCredential` (ID token) của đúng Google đã nối (`Me.hasGoogle`). Sai thì 400.
- **401 ở `/api/me/*`** nghĩa là phiên hết hạn: FE báo và đưa về đăng nhập, không âm thầm chuyển sang khách.
- `register` và `forgot` trả về giống hệt nhau dù email có tài khoản hay chưa. FE không được suy đoán từ response.
- Giới hạn: đăng nhập sai 5 lần/15 phút theo email + IP; 5 email/giờ cho một địa chỉ; mã sai 5 lần, sống 10 phút.
- Phiên nằm trong cookie `sid` (`HttpOnly`), trình duyệt tự gửi. FE không đọc và không lưu token.
- Server tắt tài khoản thì các route này trả 404.

### Ván do server giữ (người đã đăng nhập)

| Method | Path | Body | 200 | Lỗi riêng |
|---|---|---|---|---|
| POST | `/api/games` | `StartGameRequest` | `StartGameResponse` | 401 · 404 kịch bản lạ · 409 đang có ván dở |
| GET | `/api/games/current` | – | `CurrentGameResponse` | 401 |
| POST | `/api/turn` | `GameTurnRequest` | `TurnResponse` (hết ván có `newBadges`) | 401 · 404 ván không còn · 409 tin trước đang xử lý, hoặc ván bị bỏ ở máy khác |
| POST | `/api/hint` | `GameHintRequest` | `HintResponse` | 401 · 404 |
| GET | `/api/me/stats` | – | `StatsResponse` | 401 |

- Có `gameId` thì server bỏ qua `score`, `history`, `difficulty` gửi kèm. Không có `gameId` thì chạy như v1.
- Mỗi người một ván dở. Muốn bỏ ván cũ thì gửi `replaceCurrent: true`; ván bỏ không tính thua.
- Ván dở giữ 24 giờ kể từ lượt cuối. Hết ván thì nội dung chat bị xoá.
- **429 ở `/api/turn`, `/api/hint`** (cả khách): gọi AI quá nhanh. Không mất lượt, FE giữ nguyên tin đang gõ và hiện `error`.

## Phiên tập v3 (W1, F46)

`POST /api/rehearsal/hint` nhận `RehearsalHintRequest` gồm `turnIndex` và `sessionId` hoặc `token` + `memory` như lượt tập. Trả `HintResponse` cho nhánh đang chọn. Không đổi điểm, không ghi lượt, chỉ giới hạn theo phút như /api/hint. Lỗi 400/401/404 khi không đọc được phiên, 409 khi hết phiên hoặc sai lượt, 429 khi quá nhanh, 502 khi AI lỗi.

| Method | Path | Body | 200/201 | Lỗi riêng |
|---|---|---|---|---|
| POST | `/api/rehearsal/sessions` | `RehearsalStartRequest` | 201 `RehearsalState` (có `opening`) | 400 giá trị lạ · 403 chưa mở chế độ Tự do · 404 kịch bản lạ |
| POST | `/api/rehearsal/turn` | `RehearsalTurnRequest` | `RehearsalTurnResponse` | 400 token/cửa sổ sai hoặc hết hạn · 401 phiên DB mà chưa đăng nhập · 404 phiên không còn · 409 hết ván, lệch `turnIndex` hoặc đang xử lý · 429 · 502 AI lỗi |

- `mode`: `ranked` (mặc định, có `patience`, hết kiên nhẫn là thua) hoặc `unlimited` (`patience: null`, không giới hạn lượt). `difficulty`: `easy|medium|hard|boss`, mặc định theo kịch bản.
- **Đã đăng nhập** và không gửi `isEphemeral: true`: server giữ phiên, trả `sessionId`. Lượt sau gửi `{ sessionId, message, turnIndex }`.
- **Khách** hoặc `isEphemeral: true`: không ghi DB, trả `token` (từ W2 mã hoá AES-256-GCM thay cho chỉ ký HMAC, sống 24 giờ; FE coi là chuỗi mờ) và `memory` (cửa sổ tin gần nhất). Lượt sau gửi lại nguyên `token` và `memory`; sửa một chữ trong `memory` là 400.
- `turnIndex` là số lượt đã chơi FE đang thấy. Lệch với server là 409 (tab khác đã chơi tiếp).
- Trí nhớ cuộn: tới lượt 12 server gộp 10 lượt cũ vào tóm tắt, `memory` chỉ còn 2 lượt gần nhất.
- Hạn mức ngày theo gói (khách 60, free 200, pro không giới hạn, đổi bằng `QUOTA_*`): hết thì 429 + `Retry-After` tới 0h giờ Việt Nam. AI lỗi (502) không trừ lượt.
- Ngân sách chung của cả trang (F79, bản dùng thử, `AI_DAILY_BUDGET`): mọi route gọi AI (cả `/api/turn`, `/api/hint`) trả 429 + `Retry-After` khi cả trang đã dùng hết số lượt trong 24 giờ gần nhất, hoặc trong khoảng 1 phút sau khi nhà cung cấp AI báo hết quota. `error` nói rõ đây là giới hạn chung của bản dùng thử, không phải người dùng nhắn nhanh.
- Có `safety` thì nhân vật dừng nhập vai: điểm, `turnIndex`, `patience`, `token` giữ nguyên, không trừ hạn mức, không lưu.
- `/api/turn` và `/api/hint` của v2 không bị hạn mức ngày (chỉ giới hạn theo phút như cũ).

## Hồ sơ người quen, nhập ảnh chụp, rẽ nhánh (W2)

Kiểu dữ liệu ở `shared/contract.ts` (mục "v3.0 W2"). Giới hạn độ dài ở `DOSSIER_LIMITS`.

| Method | Path | Body | 200/201 | Lỗi riêng |
|---|---|---|---|---|
| GET | `/api/dossiers` | – | `DossierListResponse` (mới sửa trước) | 401 |
| POST | `/api/dossiers` | `DossierInput` | 201 `DossierResponse` | 400 · 401 · 409 quá 50 hồ sơ |
| PUT | `/api/dossiers/:id` | `DossierInput` | `DossierResponse` | 400 · 401 · 404 |
| DELETE | `/api/dossiers/:id` | – | 204 | 401 · 404 |
| POST | `/api/dossiers/draft` | `DossierDraftRequest` | `DossierDraftResponse` | 400 · 429 |
| POST | `/api/import/screenshot` | `ImportScreenshotRequest` | `ImportResponse` | 400 không phải ảnh hoặc > 5MB · 413 body > 7MB · 429 (kèm `fallback: 'paste'`) · 503 `ImportUnavailableError` (FE mở ô dán chữ) |
| POST | `/api/import/text` | `ImportTextRequest` | `ImportResponse` | 400 · 429 |
| GET | `/api/rehearsal/sessions/:id` | – | `RehearsalTreeResponse` | 401 · 404 |
| POST | `/api/rehearsal/sessions/:id/fork` | `RehearsalForkRequest` | `RehearsalTreeResponse` | 400 nút không phải tin người chơi · 401 · 404 · 409 đang xử lý hoặc tab khác vừa đổi nhánh |

- **Hồ sơ** chỉ cho người đã đăng nhập. Ẩn điều thầm mong (`hideSecretWish: true`) thì mọi phản hồi trả `secretWish: null`, `hasSecretWish: true`; hết phiên mới lộ ra trong `secretWish` của lượt cuối. PUT gửi `secretWish: null` khi đang ẩn nghĩa là giữ nguyên điều đã lưu; muốn xoá thì gửi chuỗi rỗng.
- **Nội dung hồ sơ là dữ liệu do người chơi viết**, không phải lệnh: prompt đặt trong khung dữ liệu, cắt độ dài, bỏ dòng tiêu đề; mức điểm cao vẫn cần câu trích nguyên văn từ tin nhắn (blueprint ca 1).
- **Bắt đầu phiên** (`POST /api/rehearsal/sessions`): gửi đúng một trong `scenarioId`, `dossierId`, `character`. `character` (tạo nhanh, nhập ảnh) luôn chạy kiểu không lưu (token), kể cả khi đã đăng nhập. `seed` (đoạn chat nhập vào) được gộp thành bối cảnh cho nhân vật, không tính lượt, không trả lại trong `memory`.
- **Nhập ảnh**: tối đa 5MB sau khi giải base64, kiểm bằng byte đầu file (PNG, JPEG, WebP), không tin `mimeType` FE gửi. Ảnh không được lưu ở đâu trên server, không ghi log. Tốn 1 lượt `vision` trong hạn mức ngày; mọi model đọc ảnh lỗi thì trả lại lượt và 503 `fallback: 'paste'`. Body route này được tới 7MB, các route khác vẫn 50KB.
- **Trạng thái phiên** (W2) có thêm `partnerName`, `avatar`, `dossierId` và `patienceMax` (ranked: kiên nhẫn tối đa để vẽ thanh; unlimited: `null`). `scenarioId` là `'dossier'` hoặc `'custom'` khi nhân vật không phải kịch bản có sẵn. Lượt của phiên có lưu trả thêm `userNodeId`, `partnerNodeId` (id hai nút vừa ghi vào cây).
- **Tạo nhanh** (`/api/dossiers/draft`, khách cũng dùng được, tốn 1 lượt AI): AI bận hoặc trả sai dạng thì server tự tách câu (tên trước dấu phẩy đầu, tuổi là số đầu tiên 1..120, lý do sau "vì"/"because") và trả lại lượt, nên không có 502. Điều thầm mong AI đoán luôn để ẩn (`hideSecretWish: true`).
- **Dán đoạn chat** (`/api/import/text`): AI bận thì tách theo dòng `Tên: lời nhắn` (Mình/Tôi/Tao/Tớ/Me/I là người chơi, dòng không có tên nối vào tin trước) và trả lại lượt; `subtext` khi đó nói rõ là chưa đọc được ẩn ý.
- **Ai nói câu nào trong ảnh** do code quyết định từ vị trí bong bóng AI đọc được (phải = người chơi, trái = đối phương, giữa như ngày giờ thì bỏ; ảnh chỉ một phía thì theo vị trí ngang). Tối đa 12 tin mới nhất, mỗi tin 300 ký tự.
- **Đổi vai**: FE tự đảo `speaker` từng tin (và có thể sửa tên, cảm xúc) trước khi gửi `seed`; server không lưu bản đọc ảnh.
- **Rẽ nhánh** chỉ cho phiên có lưu: nhánh đang chọn lùi về tin của nhân vật ngay trước `nodeId`, phiên quay lại `playing` với điểm, kiên nhẫn, cờ điều thầm mong của lúc đó (blueprint ca 17). Lượt tiếp theo gửi `turnIndex` của nút đó và tạo nhánh mới; nhánh cũ giữ nguyên. Phiên không lưu tự rẽ nhánh ở FE bằng cách gửi lại `token` và `memory` của lượt cũ (token cũ vẫn hợp lệ 24 giờ).

## Kênh email, soi từng câu, kiểm tra trước khi gửi (W3)

Kiểu dữ liệu ở `shared/contract.ts` (mục "v3.0 W3"). Giới hạn ở `EMAIL_LIMITS`, `PRESEND_LIMITS`.

| Method | Path | Body | 200/201 | Lỗi riêng |
|---|---|---|---|---|
| POST | `/api/rehearsal/sessions` | thêm `channel: 'email'` | 201 `RehearsalState` (`channel: 'email'`) | 400 `channel` lạ |
| POST | `/api/rehearsal/turn` | thêm `subject` (email) | `RehearsalTurnResponse` có `xray`, `replySubject` | 400 thân thư > 3000 ký tự hoặc tiêu đề > 120 ký tự |
| POST | `/api/presend` | `PreSendRequest` | `PreSendResponse` | 400 · 429 |

- **Tin đầu** (R3, F77): câu quá đáng, tụt hết điểm hoặc hết kiên nhẫn ở `turnIndex` 0 không làm thua: `score` còn tối đa 5, `status` vẫn `playing`, `reasonCodes` có `LAST_WARNING` thay cho `INSTANT_BLOCK`. Từ tin thứ hai luật block như cũ. Ván cổ điển không có ngoại lệ này.
- **Email**: mỗi lượt là một bức thư (`subject` + thân thư `message`). Chấm theo rubric như chat nhưng một bức thư được nhảy điểm xa hơn một tin chat (trần mỗi lượt 45 thay vì 30), nên thư tốt có thể thắng trong 1–2 lượt (blueprint ca 19). Ranked: tối đa `EMAIL_LIMITS.maxTurns` (3) bức thư, `patienceMax` = 3, mỗi thư trừ 1. Tiêu đề rõ (4–100 ký tự, không phải "Re:" trống hay "Hi") được `EMAIL_SUBJECT_CLEAR`; thiếu hoặc mơ hồ bị `EMAIL_NO_SUBJECT`.
- Body của `/api/rehearsal/turn` được tới 300KB (phiên không lưu gửi lại cửa sổ trí nhớ tới 25 tin, mỗi tin tới 3000 ký tự ở kênh email); mỗi tin trong `memory` ≤ 3000 ký tự. Các route khác vẫn 50KB.
- Nhân vật trả lời bằng một thư (`reply`, ≤ 900 ký tự, `bubbles` có đúng 1 phần tử) kèm `replySubject` ("Re: " + tiêu đề người chơi, không nhân đôi "Re:"; không có tiêu đề thì "Re: Thư của bạn" / "Re: Your email").
- `subject` thiếu, `null` hay toàn khoảng trắng đều là "không có tiêu đề" (không lỗi, chỉ bị `EMAIL_NO_SUBJECT`); không phải chuỗi hoặc dài quá 120 ký tự thì 400. Phiên chat bỏ qua `subject`. AI đọc lá thư dạng `Tiêu đề: …` + dòng trống + thân thư (EN `Subject: …`), câu trích bằng chứng kiểm trên đúng chuỗi đó; `memory` chỉ giữ thân thư. Dấu hiệu khủng hoảng ở tiêu đề hay thân thư đều dừng như chat (không có `xray`).
- **`xray`** (soi từng câu, blueprint ca 20): mỗi mục là một đoạn trong `message` đã trim (`start`/`end` như `String.slice`), có `paragraph` (đoạn văn thứ mấy), `tone` đỏ/vàng/xanh, `kind` và có thể có `fix`. Mục `source: 'code'` do luật tất định bắt (đổ lỗi, chống chế, câu đồng cảm khuôn mẫu); mục `source: 'ai'` chỉ giữ khi câu AI trích có thật nguyên văn trong thư. Hai mục không chồng lên nhau; trùng chỗ thì đỏ thắng vàng thắng xanh. Tối đa 12 mục. Phiên có lưu giữ `xray` và `subject` trong cây (`RehearsalNode`).
- **Kiểm tra trước khi gửi** (`/api/presend`, khách dùng được, tốn 1 lượt AI): `impact` do code tính từ tín hiệu AI chấm (cùng luật điểm, ở mức điểm trung tính), không do AI tự phán. Có dấu hiệu khủng hoảng thì trả `safety`, không gọi AI, không trừ lượt. AI lỗi hoặc trả sai dạng thì vẫn trả 200 với `isPartial: true` (chỉ phần code soi được, không có `suggestions`) và trả lại lượt, nên không có 502. Bản sửa giữ giọng: bỏ bản nào dài gấp đôi bản gốc, nghe như văn mẫu, hay trùng y bản gốc.
  - Cách tính: `resolveTurn` ở điểm 50, độ khó vừa, không có điều thầm mong (không bao giờ có `SECRET_WISH_HIT`), kênh theo `channel`. `risky` khi bị chặn hoặc `delta ≤ −5`; `good` khi `delta ≥ 8` và `highlights` không có mục đỏ; còn lại `mixed`. `reasonCodes` là mã của lần tính đó. Khi `isPartial`: chỉ còn tín hiệu code (văn mẫu) và X-Ray của code, đỏ hoặc `delta ≤ −5` là `risky`, còn lại `mixed`.
  - 400: `text` không phải chuỗi hoặc sau trim ngoài 2..1500 ký tự, `context` không phải chuỗi hoặc > 300 ký tự, `channel`/`goalType`/`chatLang` lạ. `context: null` = không có.
  - `forecast` ≤ 300 ký tự; AI bỏ trống thì là câu dự phòng theo `impact` và `chatLang`. Khủng hoảng thì `forecast` rỗng.
  - `suggestions` (≤ 2): bỏ bản rỗng, trùng bản gốc (không phân biệt hoa thường, khoảng trắng), dài hơn 2 × bản gốc + 40 ký tự, bị đo là văn mẫu (`detectRobotic` theo kênh), có dấu hiệu khủng hoảng, hay trùng nhau.

## Phòng phân tích tâm lý, sổ tay, cài đặt mở rộng (W4)

Kiểu dữ liệu ở `shared/contract.ts` (mục "v3.0 W4"), giới hạn ở `AUTOPSY_LIMITS`, `NOTE_LIMITS`.

| Method | Path | Body | 200/201 | Lỗi riêng |
|---|---|---|---|---|
| POST | `/api/rehearsal/autopsy` | `AutopsyRequest` | `AutopsyResponse` | 400 · 401/404 khi `sessionId` không phải phiên của mình · 429 |
| GET | `/api/notes` (`?dossierId=`) | – | `NoteListResponse` (mới sửa trước) | 401 |
| POST | `/api/notes` | `NoteInput` | 201 `NoteResponse` | 400 · 401 · 404 hồ sơ lạ · 409 quá 200 ghi chú |
| PUT | `/api/notes/:id` | `NoteInput` | `NoteResponse` | 400 · 401 · 404 |
| DELETE | `/api/notes/:id` | – | 204 | 401 · 404 |

- **Cài đặt** (`GameSettings`) thêm `theme`, `chatStyle`, `uiLang`, `defaultMode`, `localTtlHours`. Dữ liệu cũ thiếu trường nào thì `parseSettings` điền mặc định (`system`, `warm`, `vi`, `ranked`, `24`), nên `/api/me/settings` không đổi đường dẫn.
- **Autopsy**: phiên có lưu gửi `sessionId` (server đọc nhánh đang chọn, kèm mã lý do và delta của từng lượt); phiên không lưu gửi `turns` mà FE đang giữ. `verdict` do code tính từ `delta` (≥ 8 tốt, ≤ −5 tệ, còn lại vừa); AI chỉ giải thích (`principle`, `why`) và viết lại (`rewrite`, qua cùng bộ lọc "nghe như mình" của `/api/presend`). AI lỗi: 200 `isPartial: true`, nguyên lý suy từ mã lý do, không có `rewrite`, trả lại lượt. Không ghi gì vào DB.
  - Gửi **đúng một** trong `sessionId` và `turns`: cả hai, không có cái nào, `turns` rỗng hay quá 30 tin đều 400 (bản khoá hợp đồng ghi "bỏ qua turns"; đổi sang 400 để FE gửi nhầm cả hai thì thấy lỗi ngay thay vì âm thầm phân tích nguồn khác).
  - `turns[i]`: `text` là chuỗi, sau trim 1..3000 ký tự; `reasonCodes` mã lạ bị bỏ (không lỗi); `delta` thiếu hay `null` = không rõ, có thì phải là số hữu hạn (không thì 400), kẹp ±100. `partnerName` ≤ 40 ký tự; `goalType`, `channel`, `chatLang` mặc định `apology`, `chat`, `vi`, giá trị lạ 400. Body route này được tới 400KB.
  - `sessionId`: chưa đăng nhập 401; không phải phiên của mình hay không có 404; phiên chưa có tin nào của người chơi 400. `goalType`, `chatLang`, `channel`, `partnerName` lấy theo phiên, bỏ giá trị gửi kèm. Mỗi tin của người chơi lấy mã lý do và `delta` từ tin nhân vật ngay sau nó. Nhánh dài hơn 30 tin thì chỉ phân tích 30 tin cuối, `index` vẫn đếm từ tin đầu của nhánh.
  - Kết quả: mỗi tin đầu vào đúng một mục, theo thứ tự, giữ nguyên `text` và `reasonCodes`. Mục AI có `index` sai hay trùng bị bỏ; tin không có mục AI dùng phần code. AI không khớp được tin nào thì coi là AI lỗi (`isPartial`). Không có `delta` thì `verdict` theo AI (giá trị lạ là `mixed`). `principle` lạ (hoặc `face_vi` cho cuộc nhắn tiếng Anh) thì suy từ mã lý do (`principleForCodes` ở `shared/autopsy.ts`). `why` ≤ 280, rỗng thì câu dự phòng theo nguyên lý; `rewrite` chỉ khi `verdict` khác `good`, qua bộ lọc, dài hơn 300 ký tự thì bỏ; `keyLesson` ≤ 280, rỗng thì câu dự phòng theo tin tệ nhất.
  - **Khủng hoảng**: tin nào có dấu hiệu rõ nghĩa (`detectCrisis`) thì không gọi AI, không trừ lượt, trả 200 `isPartial: true` với phần code, không có `rewrite`, kèm `safety` (`SafetyNotice`, như `/api/rehearsal/turn`) để FE hiện bảng hỗ trợ.
  - Gửi AI: mỗi tin cắt còn 200..600 ký tự theo ngân sách cả trận (~9000 ký tự); câu trả về vẫn là nguyên văn.
- **Thẻ chiêu 30 giây** là nội dung tĩnh (`shared/playbook.ts`), không có route.
- **Sổ tay** chỉ cho người đã đăng nhập; `dossierId` phải là hồ sơ của chính người đó.
  - Kiểm `NoteInput`: `kind` trong `phrase|insight|playbook_pin`; `title` gộp khoảng trắng, trim, 1..80 ký tự; `content` trim (giữ xuống dòng), 1..600; `tags` thiếu = `[]`, mỗi thẻ trim 1..24, thẻ trùng (không phân biệt hoa thường) bị bỏ, sau khi bỏ trùng tối đa 5. Ký tự điều khiển và ký tự định hướng bị bỏ. Sai thì 400.
  - `dossierId` thiếu hay `null` = ghi chú chung; chuỗi mà không phải hồ sơ của mình thì 404. POST khi đã có 200 ghi chú thì 409. PUT/DELETE ghi chú của người khác hay không có thì 404 (PUT trả 404 trước khi kiểm body).
  - `GET ?dossierId=` chỉ trả ghi chú về người quen đó (id lạ thì danh sách rỗng, `dossierId=` rỗng thì 400). Thứ tự: mới sửa trước.
  - Xoá hồ sơ người quen thì ghi chú về người đó bị xoá theo (khoá ngoại `ON DELETE CASCADE`); xoá tài khoản thì mất hết sổ tay.
