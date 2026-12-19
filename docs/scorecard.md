# Bảng chấm V3 (W5)

Mỗi hạng mục chỉ có điểm khi có bằng chứng chạy được. Điểm do chính người làm tự chấm, không phải đánh giá độc lập. **Mọi kết quả về AI ở đây là AI giả (`LLM_MODE=mock`) hoặc AI viết sẵn đầu ra trong test; chưa có lần nào chạy Gemini hay Groq thật.** Hạng mục nào chưa có bằng chứng thì ghi "chưa kiểm chứng" thay cho điểm.

Bằng chứng chung (CI của PR #48, Ubuntu, Node 24, Chromium):
- `npm run check`: lint 0 cảnh báo, `tsc -b` sạch, test xanh (cục bộ 1428 test, 109 file).
- `npm run adversarial`: `Đối kháng: 25/25 ca có bằng chứng chạy được ở máy này (4 ca cần thêm e2e trên CI, 4 ca có phần chỉ AI thật mới chứng minh được)`.
- `npm run e2e`: 59/59 xanh trên CI ở lần chạy trước khi thêm nút ngôn ngữ cuộc nhắn; lần chạy cuối ghi ở PR.
- Ảnh chụp: artifact `screenshots` của CI (7 màn × 390×844, 1280×800 × sáng/tối × VI/EN = 56 ảnh). Test kiểm tự động: đúng theme, đúng `lang`, không tràn ngang, cột chat ≤ 600px và thư ≤ 720px ở 1280px.

| # | Hạng mục | Bằng chứng | Điểm |
|---|---|---|---|
| 1 | Chấm điểm tâm lý, chống nịnh | Ca 6–11, 19 qua route thật với AI viết sẵn đầu ra: mỉa mai không được cộng, văn mẫu bị trừ, secretWish chỉ +12 một lần, bù đắp vội ở `boss` bị phạt, ranh giới lịch sự được cộng, 5/5 gợi ý Quân sư không bị block, thư tốt thắng trong 1–2 lượt. Bắt và sửa 2 lỗi (secretWish không trích câu vẫn được cộng; lỗi #30 quay lại). | 8.8: R1 thêm lớp gác của code cho mỉa mai, khinh miệt, xin lỗi giả ở mọi đường chấm (0 báo nhầm trên 76 câu thật lòng, nhưng tập kiểm riêng chỉ bắt 7/15 VI, 2/10 EN); AI thật có tự gắn đúng tín hiệu không thì chưa đo |
| 2 | Bảo mật, chống gian lận | Ca 1–5: injection trong hồ sơ không bẻ được bộ chấm, điểm giả từ client bị bỏ qua, hai request cùng lượt bị khoá, quá hạn mức trả 429 + Retry-After không trừ lượt, ảnh sai loại hoặc > 5MB trả 400. Sửa lỗi gọi AI treo giữ khoá phiên mãi (giới hạn 45 giây). | 9.3 |
| 3 | An toàn và riêng tư | Ca 21 qua route và e2e (111, không gọi AI, không trừ lượt); ca 22 đọc thẳng SQLite (0 dòng cho phiên không lưu và khách); ca 23 e2e (Xoá khẩn cấp làm rỗng IndexedDB và khoá `do-danh:`). | 9.4 |
| 4 | Song ngữ VI/EN | Từ điển VI/EN cùng khoá, không chuỗi rỗng, cùng biến; test render tiếng Anh không lọt chữ Việt; mọi mã lý do có nhãn EN; e2e đổi ngôn ngữ và giữ sau khi tải lại; ca 24 không tràn ở 360px. Chọn ngôn ngữ cuộc nhắn ở màn kịch bản mới thêm ở W5. Game 10 lượt cũ vẫn chỉ tiếng Việt. | 9.0 |
| 5 | Đủ tính năng V3 | W0–W4 đã ghép (#43–#47) với e2e từng wave: hồ sơ, nhập ảnh có đổi vai, rẽ nhánh và so sánh, thư có soi câu, kiểm tra trước khi gửi, phân tích sau trận, thẻ chiêu, sổ tay, sáng/tối, Zalo, kho riêng tư. Đọc ảnh bằng AI thật chưa thử. | 9.1 |
| 6 | Giao diện và tiếp cận | 0 mã màu cứng trong `src/**/*.tsx` (test quét), tương phản WCAG ≥ 4.5:1 cho mọi cặp token ở cả hai chế độ (test tính), e2e kiểm không tràn và độ rộng cột. R1: đã xem bằng mắt 18/56 ảnh (lấy qua log CI), phủ đủ 7 màn ở sáng/tối, VI/EN, 390/1280; bắt và sửa 1 lỗi thật (ô đang chọn bị rê chuột mất chữ ở cả hai theme). 38 ảnh còn lại chưa ai xem. | 9.1 |
| 7 | Chất lượng mã, không lùi | V2 400 test vẫn xanh trong 1428 test; mỗi wave CI xanh trước khi ghép; lint 0 cảnh báo; tài liệu (TASKS, DECISIONS, api-contract) cập nhật cùng PR. | 9.5 |
| 8 | Kiểm chứng với AI thật | `npm run eval:live` đã viết và có test cho đường không có khoá, **chưa chạy lần nào**. | Chưa kiểm chứng |

## Chưa đạt ngưỡng 9.2 và cần gì để đạt

- **Hạng mục 8, và phần còn thiếu của 1 và 5:** cần chạy `GEMINI_API_KEY=… npm run eval:live` (hoặc `GROQ_API_KEY`) để đo 4 ca chỉ AI thật mới chứng minh được (6, 7, 11, 16) và đọc ảnh thật.
- **Hạng mục 6:** còn 38/56 ảnh chưa xem bằng mắt (8 ảnh đã soát nằm ở `docs/screenshots/`).
- **Hạng mục 4:** game 10 lượt cũ chưa có bản tiếng Anh (có chủ ý, xem DECISIONS); phòng tập đã có.
