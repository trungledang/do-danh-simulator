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
| 2026-12-10 | AI nhận diện tín hiệu, code tính điểm (thay cho AI tự ghi delta) | Điểm nhất quán, test được, giải thích được (`reasons`); trọng số theo Lewicki 2016 + Gottman + xưng hô Việt. Chơi thật: Mẹ thắng 5 lượt (+4,+8,+14,+27,+30); Linh dỗ tệ thua 2 lượt (−16,−16) |
| 2026-12-10 | START_SCORE 20 → 30, hệ số tiếp nhận 0.6/0.8/1.0 | Không còn thua sau 1 câu; dỗ hoàn hảo vẫn cần ≥ 4 lượt |
| 2026-12-10 | 5 nhân vật, giọng viết cùng Antigravity (agy), có "điều thầm mong" bí mật | Bản 2024 chỉ là "xin lỗi đủ nhiều"; thêm yếu tố khám phá + văn hoá Việt (Zalo, xưng hô đổi theo cơn giận) |
| 2026-12-10 | Quân sư không được biết điều thầm mong | Chơi thật: dù prompt cấm, Quân sư vẫn lộ đáp án ("bế mèo xuống trình diện"); bỏ hẳn bí mật khỏi prompt + test chặn |
| 2026-12-10 | secretWish chỉ tính lần đầu | Chơi thật: nhắc lại điều thầm mong được +12 hai lần; sửa prompt, kiểm lại thì lần 2 bị đánh "lặp ý" |
| 2026-12-10 | Chuyển sang Groq, chuỗi dự phòng qwen3.8-27b → Gemini 3.5-flash-lite → gpt-oss-120b → gpt-oss-20b | Đo bằng prompt thật: qwen (reasoning none) tiếng Việt tự nhiên nhất, chấm signals đúng, ~0.7–1.8s, ~1.9k token/lượt; gpt-oss nhanh nhưng sai xưng hô ("Ừ, con hiểu mà" từ miệng mẹ), chấm lệch, 20b có lần gọi tool không tồn tại. Free tier ~8k token/phút MỖI model -> chuỗi nhiều model để cộng quota |
| 2026-12-10 | Chuỗi chuyển model khi gặp BẤT KỲ lỗi nào (không chỉ 429/503) | Chơi thật: qwen thỉnh thoảng 400 json_validate_failed; model sau vẫn trả lời được |
| 2026-12-10 | Độ khó theo nhân vật + câu quá đáng bị block ngay (đề xuất của decade-bot) | Gắn độ khó vào kịch bản (Stitch đã có chip Dễ/Vừa/Khó) rẻ hơn cho người chơi tự chọn (phải đổi contract + thêm màn). Block ngay chỉ khi khinh miệt KÈM coi nhẹ/hỗn/chạm điều ghét, để một câu hơi gắt không bị phạt quá tay. Chơi thật: "ông rảnh thì tự sửa đi, làm như mình ngon lắm" → block; câu nhận lỗi → +10 |
| 2026-12-12 | v2 thêm tài khoản, hồ sơ, cài đặt (PRD §8), đảo lại "ngoài phạm vi" của v1 | Yêu cầu của Phong: giữ chân người chơi. Vẫn giữ lối vào cho khách |
| 2026-12-12 | Đăng nhập bằng email + mật khẩu, xác nhận email bằng mã 6 số (không dùng link) | Phong yêu cầu xác nhận email; mã giữ người chơi ở nguyên trong game và không cần router |
| 2026-12-12 | Lưu trữ bằng `node:sqlite` có sẵn trong Node | Không thêm dependency; đã thử chạy với Vitest và tsc. Đánh đổi: còn in cảnh báo experimental, cần Node ≥ 22.13 |
| 2026-12-12 | Gửi email bằng `nodemailer` qua SMTP (thêm ở V2) | Gmail + App Password gửi được cho mọi người, 500 người nhận/ngày; Resend chưa có tên miền thì chỉ gửi được cho chính mình. SMTP nên đổi nhà cung cấp không phải sửa code |
| 2026-12-12 | `Store` dùng hàm đồng bộ | `node:sqlite` đồng bộ nên mỗi thao tác không bị request khác chen ngang, code và test đơn giản hơn. Đổi sang DB qua mạng sau này sẽ phải chuyển interface sang async |
| 2026-12-12 | DB hỏng thì tắt tài khoản chứ không dừng server | Khách vẫn chơi được như v1; lỗi ghi ra log để sửa |
| 2026-12-12 | Khoá đăng nhập theo cặp email + IP, không theo email | Khoá theo email thì người lạ cố tình gõ sai là khoá được chủ tài khoản. Giới hạn theo IP để rộng (100) vì cả lớp có thể chung một mạng |
| 2026-12-12 | Quên mật khẩu không báo khi gửi email lỗi | Báo lỗi sẽ làm lộ email nào có tài khoản. Đăng ký thì báo được vì email nào cũng được gửi |
| 2026-12-12 | Giới hạn gọi AI: 10 lần/phút mỗi tài khoản, 30 lần/phút mỗi IP khách | Một người chơi nhanh cũng chỉ khoảng 6 lượt/phút. IP để rộng hơn vì cả lớp có thể chung một mạng. Groq miễn phí chỉ chịu được ~4 lượt/phút mỗi model, nên đây là chống phá, không phải chống hết quota. Đổi bằng `AI_LIMIT_USER`, `AI_LIMIT_GUEST_IP` |
| 2026-12-12 | Bỏ ván giữa chừng không tính thua | Theo PRD US15. Đánh đổi: sắp thua thì bỏ ván để giữ chuỗi thắng được. Chấp nhận vì không có bảng xếp hạng |
| 2026-12-13 | Đăng nhập Google bằng ID token, kiểm tra ở server với `google-auth-library` | Chỉ cần Client ID công khai, không phải giữ Client Secret. Thư viện đã có sẵn trong `node_modules` (đi kèm `@google/genai`) nên không tải thêm gì |
| 2026-12-13 | Nhận người theo mã Google `sub`; chỉ nhận email Google bảo đảm chủ sở hữu (Gmail, Workspace) | Google khuyến cáo: email khác có thể đã đổi chủ. Nếu cứ nối theo email thì người lạ chiếm được tài khoản có sẵn |
| 2026-12-13 | Mỗi màn một địa chỉ bằng History API, không thêm thư viện router (F34) | Phong chơi thử thấy địa chỉ không đổi và nút Back thoát khỏi game. Chỉ có 8 địa chỉ, khoảng 40 dòng code là đủ. Khi đưa lên mạng, server phải trả `index.html` cho mọi địa chỉ không phải `/api` |
| 2026-12-13 | Đổi mật khẩu, xoá tài khoản: xác nhận bằng mật khẩu hoặc bằng Google đã nối | Người vào bằng Google không biết mật khẩu nào, mà "Quên mật khẩu" lại cần server gửi được email |
| 2026-12-18 | v3.0 theo `V3-REHEARSAL-BLUEPRINT.md` của Tron, backend giữ Express 5 chia module (mặc định của blueprint, không bật NestJS) | Kế thừa nguyên 400 test v2, dồn sức cho lõi chấm điểm và trải nghiệm. Đặt tên đợt W0–W5 để không lẫn với task V1–V7 của v2 |
| 2026-12-18 | Lý do trả dạng mã `ReasonCode` (chỉ thêm vào cuối), vẫn giữ `reasons` chuỗi tiếng Việt | FE v2 đang hiện chuỗi; FE v3 đổi mã ra chữ theo ngôn ngữ. Test so mã nên đổi câu chữ không gãy test |
| 2026-12-18 | Bảng v3 có `CHECK` cho mọi giá trị liệt kê và `score BETWEEN 0 AND 100` | Lớp chặn cuối: code lỗi hay client gửi giả điểm cũng không ghi được dữ liệu sai vào DB |
| 2026-12-18 | Xoá hồ sơ người quen thì xoá ghi chú về người đó, phiên tập chỉ bỏ liên kết (`SET NULL`) | Ghi chú về một người là dữ liệu riêng tư của người đó nên đi theo; lịch sử tập vẫn còn để xem lại tiến bộ |
| 2026-12-18 | Hạn mức ngày trừ bằng một câu `UPDATE ... WHERE used < limit RETURNING` | Hai request cùng lúc không vượt hạn mức, không cần khoá. AI lỗi thì `refundQuota` trả lại lượt |
| 2026-12-18 | Hạn mức khởi đầu: khách 60 lượt + 3 ảnh/ngày theo IP, free 200 + 10, pro không giới hạn lượt + 100 ảnh. Làm mới 0h giờ VN | Chưa có số đo thật; đủ rộng để người chơi bình thường không chạm, đủ chặn một người dùng hết quota Groq/Gemini miễn phí. Đổi bằng `QUOTA_*` không cần sửa code. Giới hạn theo phút của v2 vẫn giữ nguyên |
| 2026-12-18 | Công tắc `BILLING_ENFORCED` mặc định tắt | Chưa thu phí thì không khoá tính năng cốt lõi của ai; chỉ Judge 2 model và BYOK gắn với gói pro vì tốn tiền thật. Khoá tính năng nào cho gói nào là quyết định sản phẩm của Tron khi mở bán |
| 2026-12-18 | Nhiệt độ theo vai: gộp 0.55, Judge 0.1, Actor 0.85 (v2 dùng 0.9 cho mọi lượt) | Theo blueprint §4.1 và Rehearsal (Shaikh và cộng sự, CHI 2024, arXiv 2309.12309): bộ chấm chạy lạnh để cùng câu cho cùng điểm, nhân vật chạy nóng để không rập khuôn. Luồng free hạ từ 0.9 xuống 0.55 **chưa đo bằng AI thật** (chỉ test mock); nếu lời thoại khô đi thì đo lại ở W1 |
| 2026-12-18 | BYOK chỉ nhận key dạng `gsk_…` (Groq) và `AIza…` (Gemini), key hỏng thì rơi về chuỗi của server | Regex chặt để không gửi chuỗi lạ ra ngoài và không chèn được header; rơi về chuỗi server để người dùng không mất lượt chỉ vì key của họ hết hạn. Key chỉ sống trong request, không ghi DB, không log |
