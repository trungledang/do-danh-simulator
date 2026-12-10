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
Là người chơi, tôi chọn 1 trong 3 kịch bản: người yêu, mẹ, giảng viên.
- Màn hình hiển thị emoji, tiêu đề và bối cảnh của mỗi kịch bản, lấy từ `GET /api/scenarios`.
- Bấm vào một kịch bản thì vào màn chat. Nhân vật nói câu `opening` trước, điểm bắt đầu là 20 và còn 10 lượt.

### US2 — Chat dỗ dành (Must)
Là người chơi, tôi gõ tin nhắn và nhận phản hồi kèm thay đổi điểm.
- Gửi tin rỗng hoặc dài hơn 500 ký tự đều bị chặn ở UI và ở API (API trả 400).
- Khi đang chờ AI: nút gửi bị khoá và có hiệu ứng "đang gõ…".
- Mỗi phản hồi hiển thị: tin nhắn của nhân vật, delta (+15 màu xanh, −10 màu đỏ), thanh điểm 0..100 có animation, emoji cảm xúc và số lượt còn lại.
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
- `score` mới = `clamp(score + clamp(delta, −30, 30), 0, 100)`.
- `turnsUsed` tăng 1 sau mỗi lượt hợp lệ.
- Trạng thái: `won` nếu score ≥ 100; `lost` nếu score ≤ 0 hoặc turnsUsed ≥ 10; còn lại là `playing`.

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
