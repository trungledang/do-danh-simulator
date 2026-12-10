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
- **Câu quá đáng = block ngay:** khinh miệt kèm (coi nhẹ hoặc hỗn hoặc chạm điều ghét) thì điểm về 0 và thua luôn, có reason `✗ Quá đáng: bị block ngay 🚫`.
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
