# PRD — Dỗ Dành Simulator

> Stage 1 (Requirements) của Waterfall. Đã chốt ngày 2026-12-10. Sửa phạm vi phải ghi vào `DECISIONS.md`.

## 1. Bối cảnh & cảm hứng
Phiên bản Việt hoá của **哄哄模拟器** (Hống Hống Simulator, Trung Quốc 2024). Game chat với một "người yêu AI đang giận": 700.000 người chơi và ~1 tỷ token chỉ trong 24 giờ đầu ([IT之家](https://www.ithome.com/0/746/797.htm), [bài phân tích của tác giả](https://greatdk.com/1962.html)).
Lý do nó lan truyền: một vòng chơi ngắn, có điểm số rõ ràng, và đánh trúng cảm xúc chung. Bản này giữ đúng 3 yếu tố đó và đổi bối cảnh cho sinh viên Việt Nam.

## 2. Mục tiêu
- Người chơi có **10 lượt nhắn** để kéo **điểm tha thứ** của nhân vật từ 20 lên 100.
- Mỗi lượt, AI trả lời bằng giọng nhân vật và chấm điểm câu nhắn (delta −30..+30).
- Có **Quân sư AI** (chatbot hỗ trợ) gợi ý câu nên nói khi người chơi bí.
- Demo được trên trình duyệt trong vòng 2 giờ làm, có test tự động và CI xanh.

**Ngoài phạm vi (v1):** đăng nhập, lưu lịch sử lên server, bảng xếp hạng online, giọng nói, ứng dụng mobile.

## 3. Người dùng
Sinh viên 18–24 tuổi, chơi 2–3 phút cho vui, chụp màn hình kết quả để khoe.

## 4. User stories & tiêu chí chấp nhận

### US1 — Chọn kịch bản (Must)
Là người chơi, tôi chọn 1 trong 5 kịch bản: người yêu, mẹ, giảng viên, nhóm trưởng, cô chủ trọ.
- Màn hình hiển thị emoji, tiêu đề và bối cảnh của mỗi kịch bản, lấy từ `GET /api/scenarios`.
- Bấm vào một kịch bản thì vào màn chat. Nhân vật nói câu `opening` trước, điểm bắt đầu là 30 và còn 10 lượt.

### US2 — Chat dỗ dành (Must)
Là người chơi, tôi gõ tin nhắn và nhận phản hồi kèm thay đổi điểm.
- Gửi tin rỗng hoặc dài hơn 500 ký tự đều bị chặn ở UI và ở API (API trả 400).
- Khi đang chờ AI: nút gửi bị khoá và có hiệu ứng "đang gõ…".
- Mỗi phản hồi hiển thị: tin nhắn của nhân vật, delta (+15 màu xanh, −10 màu đỏ), thanh điểm 0..100 có animation, emoji cảm xúc, số lượt còn lại và các chip `reasons` (vì sao được/mất điểm).
- AI lỗi hoặc trả JSON hỏng: hiện thông báo thân thiện và cho gửi lại. **Lượt không bị trừ.**

### US3 — Kết thúc (Must)
- Điểm ≥ 100 thì **THẮNG**: màn ăn mừng (confetti), câu chốt và số lượt đã dùng.
- Điểm ≤ 0, hoặc hết 10 lượt mà chưa đủ 100, thì **THUA**: màn "bị block", có hiển thị điểm cuối.
- Cả hai màn đều có nút "Chơi lại" và "Chọn kịch bản khác".

### US4 — Quân sư AI (Must, chatbot hỗ trợ người dùng)
- Màn chat có nút "💡 Hỏi Quân sư". Bấm vào thì gọi `POST /api/hint` và hiện câu gợi ý kèm lý do.
- Nút "Dùng câu này" điền gợi ý vào ô nhập. Gợi ý **không** tự gửi và **không** tính là một lượt.

### US5 — Chia sẻ kết quả (Should)
- Màn kết quả có nút "Copy kết quả", ví dụ: `Mình dỗ Mẹ thành công sau 6 lượt 💯 #DoDanhSimulator`.

### US6 — Kịch bản tự tạo (Could, chỉ làm khi dư thời gian)
- Người chơi nhập tên và bối cảnh, AI tự sinh persona và câu mở đầu.

## 5. Luật tính điểm (nguồn sự thật: `shared/game.ts`)
**AI không tự cho điểm.** AI chỉ nhận diện 10 tín hiệu tâm lý trong tin nhắn; code tính `delta` bằng `computeDelta()`:

| Tín hiệu | Điểm | Cơ sở |
|---|---|---|
| Nhận trách nhiệm (0/1/2) | 0 / +3 / +8 | Lewicki et al. 2016: nhận trách nhiệm là thành phần quan trọng nhất |
| Bù đắp cụ thể (0/1/2) | 0 / +3 / +8 | Lewicki et al. 2016: đứng thứ hai |
| Thấu cảm (0/1/2) | 0 / +2 / +6 | |
| Xưng hô (−1/0/1) | −6 / 0 / +2 | Văn hoá Việt: lễ phép, giữ thể diện |
| Viện cớ / Coi nhẹ / Khinh miệt | −8 / −10 / −15 | Gottman "Four Horsemen" |
| Lặp ý cũ / Chạm điều ghét | −5 / −8 | |
| Chạm **điều thầm mong** (bí mật, chỉ lần đầu) | +12 | Cơ chế khám phá, mới so với bản 2024 |

- Phần cộng nhân với **hệ số tiếp nhận**: 0.6 khi score < 30 · 0.8 khi < 70 · 1.0 khi ≥ 70 (đang càng giận càng khó dỗ, "flooding").
- `delta` kẹp −30..30; `score` mới = `clamp(score + delta, 0, 100)`.
- **Độ khó theo nhân vật** (`DIFFICULTY`): Dễ (Khánh, Cô Phượng) bắt đầu 40, cộng ×1.1, trừ ×0.8 · Vừa (Mẹ) 30, ×1, ×1 · Khó (Linh, Thầy Minh) 25, cộng ×0.85, trừ ×1.3. Dỗ hoàn hảo cần ≥3 / ≥4 / ≥5 lượt (có test).
- **Câu quá đáng = block ngay:** khinh miệt kèm (coi nhẹ hoặc hỗn hoặc chạm điều ghét) thì điểm về 0 và thua luôn, có reason `✗ Quá đáng: bị block ngay 🚫`. Riêng tin đầu ở phòng tập chỉ bị cảnh cáo cuối, còn 5 điểm (R3, F77).
- `emotion` suy ra từ điểm: <20 furious · <45 angry · <70 sulky · <95 softening · ≥95 happy.
- Trạng thái: `won` nếu score ≥ 100; `lost` nếu score ≤ 0 hoặc đã dùng 10 lượt.
- Mỗi lượt trả về `reasons` (✓ cộng, ~ trung tính, ✗ trừ) để người chơi hiểu vì sao.
- Mục tiêu cân bằng (có test giữ): lời dỗ hoàn hảo cần ≥ 4 lượt; chơi thật ván "dỗ tốt" thắng trong 4–8 lượt.

## 6. Yêu cầu phi chức năng
- Phản hồi AI trung vị < 3 giây (model `gemini-3.5-flash-lite`, đo được ~1,6 giây).
- API key chỉ nằm ở server (`.env`), không bao giờ xuất hiện trong bundle frontend.
- Giao diện tiếng Việt, mobile-first (rộng 360px trở lên), đạt tương phản WCAG AA.
- Tất cả test chạy được **không cần API key**, nhờ mock LLM (`LLM_MODE=mock`).

## 7. Kiến trúc
```
Browser (React + Vite + Tailwind)
   │  fetch /api/*  (Vite proxy :5173 → :3001)
   ▼
Express API (server/)  ── shared/contract.ts (types) + shared/game.ts (luật)
   │  Llm interface (server/llm.ts)
   ▼
Gemini 3.5 Flash-Lite (JSON schema)  |  Mock LLM (test/CI)
```

---

## 8. v2: Tài khoản, hồ sơ và cài đặt

> **Trạng thái: ĐÃ DUYỆT (2026-12-12)**, với thay đổi của người duyệt: đăng nhập bằng email có xác nhận, và có lối vào cho khách.
> Tác vụ và tình trạng từng chức năng: `TASKS.md`. Hợp đồng API chốt ở task V1.

### 8.1 Mục tiêu và nguyên tắc
Cho người chơi lý do quay lại: có tên, có thành tích, có cài đặt theo ý mình. Ba nguyên tắc:
1. **Không có tài khoản vẫn chơi được.** Màn chào có nút "Chơi với tư cách khách", một chạm là vào game.
2. **Thành tích phải thật.** Ván của người đã đăng nhập do server giữ điểm, FE không tự khai kết quả.
3. **Giữ cảm giác game.** Hồ sơ là "thẻ người chơi" (avatar emoji, danh hiệu, chuỗi thắng), không phải trang quản trị.

### 8.2 Chức năng

| # | Chức năng | Ưu tiên |
|---|---|---|
| US7 | Màn chào, chơi khách, đăng ký và đăng nhập bằng email, xác nhận email | Must |
| US8 | Hồ sơ người chơi và thống kê | Must |
| US9 | Cài đặt game | Must |
| US10 | Quản lý tài khoản: đổi mật khẩu, xoá tài khoản | Must |
| US11 | Lịch sử ván và huy hiệu | Should |
| US12 | Quên mật khẩu qua email | Must |
| US13 | Giao diện tối | Để sau |
| US14 | Giới hạn lượt gọi AI (F23) | Must |
| US15 | Chơi tiếp ván dở (F24) | Must |
| US16 | Hướng dẫn lần đầu (F25) | Should |

#### US7: Chơi khách, đăng ký, đăng nhập bằng email (Must)
- **Màn chào** hiện khi mở game lần đầu, có 3 lối: "Đăng nhập", "Tạo tài khoản", "Chơi với tư cách khách". Máy nhớ lựa chọn khách nên lần sau vào thẳng màn chọn kịch bản.
- **Đăng ký:** email, mật khẩu (8–72 ký tự, có nút hiện/ẩn), tên hiển thị (1–20 ký tự) và avatar emoji.
- **Xác nhận email:** server gửi mã 6 số, người chơi nhập mã thì tài khoản mới được tạo và vào game luôn. Mã sống 10 phút, sai tối đa 5 lần, gửi lại được sau 60 giây.
  - Dùng mã thay vì link vì người chơi ở nguyên trong game, không bị nhảy sang tab hay trình duyệt khác.
- **Đăng nhập:** email + mật khẩu. Email chưa xác nhận thì không đăng nhập được: nhập đúng mật khẩu sẽ được đưa tới bước nhập mã mới. Đã xác nhận một lần thì các lần sau **không** hỏi mã nữa.
- Phiên giữ 30 ngày, tải lại trang vẫn còn.
- Sai email hay sai mật khẩu đều báo chung "Sai email hoặc mật khẩu". Sai 5 lần thì khoá thử 15 phút.
- Đăng ký bằng email đã có tài khoản: màn hình vẫn báo "Đã gửi email", còn email nói rằng tài khoản đã tồn tại. Nhờ vậy người lạ không dò được ai đang dùng game.
- Không gửi được email thì báo rõ, cho thử lại và vẫn cho chơi khách. Lỗi nhập liệu hiện dưới đúng ô, không xoá những gì đã gõ.
- Màn chọn kịch bản có góc người chơi: khách thấy "Đăng nhập", người đã đăng nhập thấy avatar (mở hồ sơ). Cạnh đó là nút ⚙️.
- Sau ván của khách, màn kết quả mời nhẹ "Tạo tài khoản để lưu thành tích". Ván khách đã chơi **không** được cộng vào tài khoản vì server không kiểm chứng được.

#### US8: Hồ sơ và thống kê (Must)
- Thẻ người chơi: avatar, tên hiển thị, danh hiệu cao nhất đạt được (dùng lại `titleForTurns`).
- Đổi được avatar (12 emoji có sẵn, không tải ảnh lên) và tên hiển thị.
- Thống kê: số ván, tỉ lệ thắng, chuỗi thắng hiện tại và dài nhất, thắng nhanh nhất (số lượt), tiến độ từng nhân vật (đã dỗ được ai, kỷ lục bao nhiêu lượt).
- Chưa có ván nào thì hiện lời mời chơi, không hiện bảng toàn số 0.

#### US9: Cài đặt game (Must)
Khách cũng dùng được. Lưu trên máy (`localStorage`), đăng nhập thì đồng bộ lên server.

| Cài đặt | Giá trị | Mặc định |
|---|---|---|
| Âm thanh hiệu ứng (gửi tin, cộng/trừ điểm, thắng, thua) | Bật/tắt + âm lượng | Bật, 60% |
| Rung (chỉ hiện trên máy hỗ trợ) | Bật/tắt | Bật |
| Giảm chuyển động | Theo máy / Luôn giảm | Theo máy |
| Cỡ chữ | Vừa / Lớn | Vừa |
| Độ khó mặc định | Theo nhân vật / Dễ / Vừa / Khó | Theo nhân vật |
| Nhịp trả lời | Như người thật / Nhanh | Như người thật |

- Đổi là áp dụng ngay, không có nút Lưu. Có nút "Đặt lại mặc định".
- Mở được từ màn chọn kịch bản và từ màn chat. Mở trong lúc chat **không** làm mất ván đang chơi.
- Khi đăng nhập: cài đặt trên tài khoản thắng. Khi đăng ký mới: lấy cài đặt đang có trên máy.

#### US10: Quản lý tài khoản (Must)
- Đổi mật khẩu: phải nhập mật khẩu cũ. Đổi xong thì các thiết bị khác bị đăng xuất.
- Đăng xuất: quay về chế độ khách.
- Xoá tài khoản: nhập lại mật khẩu để xác nhận, xoá hẳn mọi dữ liệu liên quan, không khôi phục được.

#### US11: Lịch sử ván và huy hiệu (Should)
- 20 ván gần nhất: nhân vật, thắng/thua, số lượt, độ khó, ngày. Nội dung chat **không** được lưu sau khi ván kết thúc.
- 6 huy hiệu, tính từ lịch sử ván: **Lần đầu được tha** (thắng 1 ván) · **Thánh dỗ** (thắng trong ≤ 4 lượt) · **Đọc vị** (chạm điều thầm mong) · **Tự lực** (thắng mà không hỏi Quân sư) · **Cả xóm tha thứ** (thắng đủ 5 nhân vật) · **Chuyên gia bị block** (thua 10 ván).
- Huy hiệu chưa đạt hiện mờ kèm cách đạt. Đạt huy hiệu mới thì màn kết quả báo.

#### US12: Quên mật khẩu (Must)
- Nhập email, nhận mã 6 số, đặt mật khẩu mới. Giới hạn mã giống US7.
- Luôn báo "Nếu email có tài khoản, mã đã được gửi". Đặt lại xong thì mọi thiết bị khác bị đăng xuất.

#### US13: Giao diện tối (để sau)
- Theo máy / Sáng / Tối. Để sau vì phải làm thêm bộ token tối và kiểm lại tương phản của cả 5 màu cảm xúc.

#### US14: Giới hạn lượt gọi AI (Must)
- Giới hạn theo tài khoản, khách thì theo IP. Vượt thì báo "Bạn nhắn nhanh quá, chờ chút nhé", không trừ lượt và giữ nguyên tin đang gõ.

#### US15: Chơi tiếp ván dở (Must)
- Đã đăng nhập: tải lại trang hoặc đổi máy vẫn thấy thẻ "Chơi tiếp" trong 24 giờ. Mỗi người chỉ có một ván dở; bắt đầu ván mới thì hỏi có bỏ ván cũ không.
- Khách: bấm ← giữa ván thì hỏi lại. Tải lại trang vẫn mất ván.

#### US16: Hướng dẫn lần đầu (Should)
- 3 bước ngay trong ván đầu: thanh điểm, chip lý do, nút Quân sư. Bỏ qua được, xem lại từ cài đặt.

### 8.3 Ngoài phạm vi lần này
Đăng nhập Facebook, hỏi mã ở mỗi lần đăng nhập, đổi email, bảng xếp hạng, kết bạn, tải ảnh đại diện, tiền ảo/cửa hàng, nhạc nền, đa ngôn ngữ.
Các chức năng đề xuất thêm nằm ở `TASKS.md`, mục "Đề xuất thêm".

### 8.4 Thiết kế kỹ thuật
- **Lưu trữ:** SQLite có sẵn trong Node (`node:sqlite`), file `data/app.db` (không commit). Không thêm dependency. Đã thử chạy được với Vitest và TypeScript của dự án. Đánh đổi: Node vẫn in cảnh báo "experimental", và `engines` phải nâng từ `>=22` lên `>=22.13`. Mọi truy vấn nằm sau một interface `Store` (giống `Llm`), để test tiêm DB trong bộ nhớ và đổi sang DB khác được khi cần.
- **Bảng:** `users`, `email_codes` (cả đăng ký đang chờ xác nhận), `sessions`, `settings`, `games`. Thống kê và huy hiệu tính từ `games` bằng hàm thuần trong `shared/`, không lưu riêng.
- **Mật khẩu:** băm bằng `crypto.scrypt`, salt riêng mỗi người, so sánh bằng `timingSafeEqual`. Mã 6 số trong email cũng chỉ lưu bản băm.
- **Gửi email:** một interface `Mailer` (giống `Llm`), bản thật dùng `nodemailer` qua SMTP. Chưa cấu hình SMTP thì chạy ở chế độ dev: in mã ra terminal của server. Test và e2e dùng hộp thư giả, không gửi email thật. Đây là dependency mới duy nhất.
  - Đề xuất dùng một Gmail riêng của game với App Password: gửi được cho mọi người, tối đa 500 người nhận/ngày. Resend hiện đại hơn, nhưng khi chưa có tên miền riêng thì chỉ gửi được cho chính mình.
- **Chống lạm dụng:** giới hạn số email gửi theo địa chỉ và theo IP, để không ai dùng game để spam người khác hoặc làm cạn hạn mức.
- **Công tắc an toàn:** `ACCOUNTS_ENABLED=false` tắt toàn bộ phần tài khoản, game chạy như v1 mà không cần revert code.
- **Phiên:** token ngẫu nhiên trong cookie `HttpOnly`, `SameSite=Lax`, thêm `Secure` khi chạy production. DB chỉ lưu bản băm của token. Không để token trong `localStorage`.
- **Khách không có gì trong DB.** Ván đang chơi nằm trong bộ nhớ của trang, đóng tab là mất. Cài đặt và lựa chọn "chơi khách" nằm trong `localStorage` của trình duyệt.
- **Chống gian lận:** hiện FE gửi `score` và `history` lên mỗi lượt, nên ai cũng sửa được điểm. Với người đã đăng nhập, server tạo ván và tự giữ điểm, lượt, hội thoại; request chỉ cần `gameId` + `message`. Khách vẫn dùng luồng cũ, không đổi.
- **Triển khai:** nếu host có ổ đĩa tạm thời thì dữ liệu mất mỗi lần deploy, cần gắn ổ đĩa bền.

**API dự kiến** (chốt vào `docs/api-contract.md` ở task V1):

| Method | Path | Việc |
|---|---|---|
| POST | `/api/auth/register` | Nhận thông tin, gửi mã |
| POST | `/api/auth/verify` | Nhập mã, tạo tài khoản và đăng nhập |
| POST | `/api/auth/resend` | Gửi lại mã |
| POST | `/api/auth/login` · `/logout` | Vào, ra |
| POST | `/api/auth/forgot` · `/reset` | Xin mã, đặt mật khẩu mới |
| GET | `/api/me` | Người chơi hiện tại, `{ user: null }` nếu là khách |
| PATCH | `/api/me` | Đổi tên hiển thị, avatar |
| POST | `/api/me/password` | Đổi mật khẩu |
| DELETE | `/api/me` | Xoá tài khoản |
| GET, PUT | `/api/me/settings` | Đọc, lưu cài đặt |
| GET | `/api/me/stats` | Thống kê, 20 ván gần nhất, huy hiệu |
| POST | `/api/games` | Bắt đầu ván có lưu, trả `gameId` |
| GET | `/api/games/current` | Ván đang dở, `{ game: null }` nếu không có |
| POST | `/api/turn` · `/api/hint` | Nhận thêm `gameId`; không có thì chạy như hiện tại |

### 8.5 Yêu cầu phi chức năng bổ sung
- Server lỗi phần tài khoản thì khách vẫn chơi được.
- Mật khẩu và token không bao giờ xuất hiện trong log hay response. Mã email chỉ được in ra terminal ở chế độ dev, không bao giờ ở production.
- Email là dữ liệu cá nhân: chỉ dùng để xác nhận và khôi phục, không hiện cho người chơi khác, xoá tài khoản là xoá luôn. Màn đăng ký có một câu nói rõ điều này.
- Form dùng được bằng bàn phím và trình đọc màn hình, đúng `autocomplete` để trình quản lý mật khẩu hoạt động.
- Test vẫn chạy không cần API key; e2e dùng DB trong bộ nhớ.

### 8.6 Đã chốt (2026-12-12)
1. Đăng nhập bằng **email + mật khẩu**, bắt buộc xác nhận email. Không dùng tên đăng nhập.
2. Có lối vào **khách**, không cần tài khoản.
3. Làm mọi mục Must, US11 và US16. US13 để sau.
4. Thêm **đăng nhập bằng Google** (F33), Phong yêu cầu 2026-12-12 sau khi V2 xong. Email + mật khẩu và chơi khách vẫn giữ nguyên.
5. Phong tự báo trungledang về thay đổi ở backend và `shared/contract.ts`.
