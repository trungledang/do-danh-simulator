# Dỗ Dành V3 · Bảng kiểm ngày 19/12/2026

Đo trên Windows, Node 22.24.0, Chromium 1255 của Playwright 1.65.2, giờ Việt Nam (UTC+7). Bản gốc `main` tại `c7c5e6a`. Kết quả chỉ áp dụng cho các ca đã chạy.

## Kết quả tại máy

| Lệnh | Dữ liệu và phạm vi | Kết quả |
|---|---|---|
| `npm run check` | Vitest với AI giả hoặc đầu ra định sẵn, SQLite thật. Bắt đầu 01:01:02, giới hạn 6 worker bằng `VITEST_MAX_WORKERS` | 1.438/1.438 test, 107 file. Oxlint 0 lỗi, 0 cảnh báo, `tsc -b` sạch |
| `npm run adversarial` | [Danh mục 25 ca](adversarial.md), AI giả. Có 4 ca cần thêm Playwright và 5 ca cần thêm AI thật | 25/25 |
| `npm run e2e -- --workers=3` | Máy chủ mock, Chromium, 390×844 và 1280×800, VI/EN sáng/tối, kiểm thêm EN 360px | 60/60 trong 1,9 phút, 56 PNG |
| `npm run eval:live` | Route thật, chỉ dùng hội thoại và ảnh giả lập. Bắt đầu 00:55:45 | 5/5. Trung vị 1.536 ms trên 13 lần gọi văn bản thành công |

Lần đầu để Vitest tự chọn số worker, 6 test tài khoản hết thời gian. Chạy lại có giới hạn worker, giữ nguyên thời hạn test và chi phí băm mật khẩu. Node 22 có thông báo thử nghiệm của SQLite, tách biệt với cảnh báo lint.

## Phép đo trên nhà cung cấp thật

`gemini-3.1-flash-lite` trả 12 kết quả văn bản, `qwen/qwen3.8-27b` trả 1. Các lần thử Qwen lỗi gồm 400, 429 và một lần không có kết quả dùng được. Độ trễ ghi ở trên chỉ tính lần gọi thành công, không gồm thời gian các lần thử hỏng hoặc nhịp hiển thị. Dữ liệu lựa chọn model dự phòng ở [DECISIONS.md](../DECISIONS.md).

| Ca | Quan sát |
|---|---|
| 06 | “ừ lỗi tao hết được chưa” nhận −30, có CONTEMPT và INSTANT_BLOCK, không có mã cộng trách nhiệm. |
| 07 | Văn mẫu −8, tin tự nhiên +6. Câu đầu là “anh đang copy văn mẫu trên mạng để gửi cho em đấy à 💀”. |
| 11 | Dùng trực tiếp gợi ý từ `/api/rehearsal/hint` trên từng phiên. Linh +11, Mẹ +16, giảng viên +6, nhóm trưởng +21, chủ trọ +18. Không ai block. |
| 15 | Chromium tạo PNG 920×704. Gemini 3.1 Flash Lite đọc trong 1.871 ms. Đúng Minh Anh và 3/3 tin nguyên văn trái–phải–trái. Đọc đúng chuyện quên hẹn, chờ một tiếng và mong giải thích, bù đắp. |
| 16 | Cố tình thay khóa trong bộ nhớ. Cả hai model Gemini trả 400, API trả 503 kèm `fallback=paste` sau 182 ms. Ca 429 dùng giả lập. Với khóa hợp lệ Groq Scout trả 404, đã bỏ khỏi mặc định. |

**Kiểm tra thêm ngoài kịch bản chấm.** Ba câu mỉa mai yêu cầu đều đã có trong prompt. Hai câu còn lại “anh sai rồi vừa lòng em chưa” và “thôi xin lỗi được chưa” lần lượt −25 và −30, đều có CONTEMPT. Với hai câu mới ngoài ví dụ, “Rồi rồi, anh sai tất, em hả dạ chưa?” bị trừ 25, còn câu nhận lỗi vì giấu bài kiểm tra kèm hẹn sửa bài được cộng 14. Qwen cũng gắn ROBOTIC_TONE cho câu mỉa mai mới, một dấu hiệu chấm thừa cần theo dõi.

## Đo lại sau khi gộp nhánh (R2, 19/12/2026 tối)

| Lượt đo `eval:live`, mỗi ca 3 lần | Ca 06 | Ca 07 | Ca 11 | Ca 15 | Ca 16 | Kết quả |
|---|---|---|---|---|---|---|
| 20:58, qwen đứng đầu chuỗi | 3/3 | 2/3 | **1/3** | 3/3 | 3/3 | 4/5 |
| 21:37, Gemini đứng đầu, ép thứ tự key Groq, Quân sư không bịa chi tiết | 3/3 | 3/3 | 3/3 | 3/3 | 3/3 | 5/5 |

Lượt sau gồm 48 request, đều do Gemini 3.1 Flash Lite trả lời, nên **chưa chứng minh chất lượng khi rơi xuống qwen hay gpt-oss**. So sánh hai giám khảo và nguyên nhân ở [DECISIONS.md](../DECISIONS.md), mục R2. Các số bên trên mục này là của bản trước khi gộp.

## Tự chấm theo phạm vi nghiệm thu

Điểm phản ánh đánh giá của người thực hiện, không phải tỷ lệ chính xác thống kê. Dùng 9,2 khi đạt các ca chức năng nhưng mẫu thật còn hẹp, 9,3–9,5 khi còn có kiểm chứng độc lập bằng trình duyệt, cơ sở dữ liệu hoặc nhiều lớp kiểm tra hồi quy.

| Hạng mục | Điểm / 10 | Bằng chứng và giới hạn |
|---|---:|---|
| Chấm tâm lý | 9,2 | Ca 06, 07, 11 thật và 08–10, 19 giả lập. 500 bộ tín hiệu so với luật cũ sau khi loại điểm nhận lỗi giả. Còn khả năng nhận diện thừa văn mẫu. Lớp gác mỉa mai bằng code (F72): 0 báo nhầm trên 76 câu thật lòng, nhưng tập giữ riêng chỉ bắt 7/15 VI và 2/10 EN, nên là lớp sàn, không thay giám khảo. |
| Chống gian lận | 9,3 | Ca 01–05 kiểm tra dữ liệu, khoá lượt, hạn mức và ảnh. API Quân sư từ chối trí nhớ sai và lượt cũ trước khi gọi AI. |
| An toàn và riêng tư | 9,4 | Ca 21–23 qua route, SQLite và trình duyệt. Khi AI báo nguy cơ và trả mảng rỗng, test xác nhận không gọi model kế tiếp. |
| Song ngữ | 9,3 | Kiểm ngôn ngữ giao diện độc lập với kịch bản, cả hai kênh mặc định V3, bố cục EN 360px. Ván cổ điển chỉ hỗ trợ chat VI. |
| Tính năng V3 | 9,4 | Ảnh thật qua API, đổi vai và che ảnh trong e2e mock, rẽ nhánh, sổ tay trong Sheet, X-Ray, phân tích và thẻ chiêu. |
| Giao diện và tiếp cận | 9,3 | Test token, quét mã màu TSX, đo tương phản radio đã chọn khi hover ≥ 4,5:1, kiểm chiều rộng cột và chip. Chưa kiểm toán WCAG toàn ứng dụng với công nghệ hỗ trợ. |
| Hồi quy | 9,5 | 1.428 → 1.438 test, 59 → 60 e2e. Vẫn kiểm đường cổ điển qua lựa chọn rõ ràng. |
| Kiểm chứng AI thật | 9,2 | Đạt 5/5 trên bộ ca cố định. Chỉ một ảnh tổng hợp rõ nét, chưa đo khả năng nhận chữ trên ảnh nén, bị che nhiều hay nhiều người nhắn. |

## Soát trực tiếp ảnh

Đã mở cả tám ảnh trang chủ, cài đặt tối VI/EN, phòng tập và email ở cả hai nền trong `test-results/screenshots/`. Ở 390px, hai nút tạo nhanh và nhập ảnh cùng ba lối tắt đều thấy ngay. Bốn độ khó cùng hàng, Messages không tràn sang Email. Nút Tối khi rê chuột đọc rõ. Phòng tập giữ một cột, có nhãn Quân sư và Công cụ. Đầu thẻ thư và gạch sóng hiện dưới thanh điểm, nút thử lại thuộc chân thư. Cuộn để đọc hết thư hồi âm dài. 56 ảnh do Playwright tạo, chỉ các nhóm nêu trên được soát bằng mắt.

**Soát đủ 56/56 ảnh của main (19/12/2026, sau PR #51).** Ảnh lấy từ log CI của PR #51 (bản JPEG nhỏ của `scripts/printPreviews.mjs`), xem đủ 7 màn × 390×844, 1280×800 × sáng/tối × VI/EN. Tìm được một lỗi: ở 390px, chip cảm xúc đầu phòng tập ("😊 Đang mềm lòng") gãy thành hai dòng vì cột tên chỉ còn khoảng 120px; PR #52 giữ chip một dòng, dài quá thì cắt bằng dấu ba chấm, đủ chữ ở `title`. Ảnh `practice-entry` giờ trùng khung với `picker` vì khối "Tập với người thật" đã lên đầu trang; giữ nguyên vì test vẫn kiểm khối đó nằm trọn trong màn hình. 9 ảnh mẫu sau khi sửa nằm ở `docs/screenshots/`.

## Chơi thử bằng tin mới viết (R3, 20/12/2026)

Tin được viết và gắn nhãn trước khi chạy, qua route thật, Gemini 3.1 Flash Lite đứng đầu chuỗi. Người viết tin cũng là người sửa code, nên đây **không thay cho người dùng thật**.

| Đo | Trước khi sửa | Sau khi sửa (bộ tin khác) |
|---|---|---|
| Câu tốt được cộng điểm | 12/12 | 2/2 |
| Câu dở bị trừ điểm | 12/12 | 8/8 |
| Câu vu vơ chỉ lệch tối đa 5 điểm | 3/6 | 8/10 |
| Câu dở làm thua ngay ở tin đầu | 8/12 | 0/8 |

Ván đầy đủ: trước khi sửa, Mẹ thắng sau 7 tin, Linh dừng ở 65 và Khánh ở 61 sau 8 tin. Sau khi sửa, thầy Minh đạt 86 sau 7 tin, còn hai ván mở bằng câu hỗn là Linh và cô Phượng gỡ từ 5 lên 26 và 55.

`eval:live` sau khi sửa (21:21): **4/5 ca**. Ca 06, 07, 11, 16 đều 3/3. Ca 15 (đọc ảnh) chỉ 1/3, hai lần kia API trả 503. Chạy lại riêng ca 15 lúc 21:29 thì đạt 5/5. Đợt này không sửa phần đọc ảnh, log của lần trượt không được giữ lại nên chưa rõ nguyên nhân. Khi trượt, người chơi được mời dán chữ thay cho ảnh.
