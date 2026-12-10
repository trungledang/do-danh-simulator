# Decisions log

| Ngày | Quyết định | Lý do |
|---|---|---|
| 2026-12-10 | Chọn ý tưởng Dỗ Dành Simulator (từ 哄哄模拟器) | Chatbot là lõi sản phẩm, vòng chơi ngắn vừa 2 giờ, luật điểm là hàm thuần nên dễ test |
| 2026-12-10 | React + Vite + Express (TypeScript, 1 repo) | Một ngôn ngữ, types dùng chung FE/BE, Stitch xuất HTML/Tailwind |
| 2026-12-10 | Model `gemini-3.5-flash-lite`, fallback `gemini-2.5-flash-lite` | Đo thực tế: 3.5-flash ~55s/lượt (thinking), 3.5-flash-lite ~1.6s, 2.5-flash ~1.7s; 3.5-flash từng trả 503 |
| 2026-12-10 | Thêm Quân sư AI (`/api/hint`) | Đề yêu cầu "chatbot AI hỗ trợ người dùng"; nhân vật giận là đối thủ, Quân sư mới là trợ lý |
| 2026-12-10 | Mock LLM cho test/CI | Test tất định, không tốn quota, CI không cần secret |
| 2026-12-10 | Giữ `gemini-3.5-flash-lite` sau khi đo các model mới | 3 câu mẫu: 3.5-flash-lite ~0.9s, chấm 3/20/−25 (đúng luật); 3.6-flash ~11s; 3.7-flash 503/429; 3.8-flash ~0.9s nhưng hết quota ngay |
| 2026-12-10 | Gọi Gemini qua `apiVersion: 'v1beta'` | SDK mặc định v1 làm model dự phòng lỗi 400 với systemInstruction |
| 2026-12-10 | Server tự đếm lượt từ `history` (số tin `user`), không tin FE | Một nguồn sự thật cho luật hết lượt; FE gửi sai cũng không vượt 10 lượt |
| 2026-12-10 | Ghi nhận cho B4: một câu rất tệ ở lượt 1 (20 − 25) thua ngay | Chơi thật "Thôi mà em" → −25 → bị block ngay lượt đầu. Vui nhưng có thể quá gắt; B4 cân nhắc giới hạn delta âm ở lượt đầu hoặc tăng START_SCORE |
