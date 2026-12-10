# Decisions log

| Ngày | Quyết định | Lý do |
|---|---|---|
| 2026-12-10 | Chọn ý tưởng Dỗ Dành Simulator (từ 哄哄模拟器) | Chatbot là lõi sản phẩm, vòng chơi ngắn vừa 2 giờ, luật điểm là hàm thuần nên dễ test |
| 2026-12-10 | React + Vite + Express (TypeScript, 1 repo) | Một ngôn ngữ, types dùng chung FE/BE, Stitch xuất HTML/Tailwind |
| 2026-12-10 | Model `gemini-3.5-flash-lite`, fallback `gemini-2.5-flash-lite` | Đo thực tế: 3.5-flash ~55s/lượt (thinking), 3.5-flash-lite ~1.6s, 2.5-flash ~1.7s; 3.5-flash từng trả 503 |
| 2026-12-10 | Thêm Quân sư AI (`/api/hint`) | Đề yêu cầu "chatbot AI hỗ trợ người dùng"; nhân vật giận là đối thủ, Quân sư mới là trợ lý |
| 2026-12-10 | Mock LLM cho test/CI | Test tất định, không tốn quota, CI không cần secret |
