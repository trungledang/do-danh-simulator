# Đưa bản dùng thử lên mạng (Render, gói Free)

Bản dùng thử công khai (F79) chạy bằng **một** web service Node trên Render: Express phát cả giao diện (`dist/`) lẫn `/api`. Cấu hình nằm ở `render.yaml`. Chỉ chơi khách: `PUBLIC_DEMO=true` tắt tài khoản và SQLite.

## Gói Free của Render: cần biết trước
Đọc ở [render.com/docs/free](https://render.com/docs/free) ngày 22/12/2026:
- **Ngủ sau 15 phút** không có ai vào. Người đầu tiên sau đó chờ khoảng 1 phút để trang thức dậy.
- **750 giờ chạy mỗi tháng** cho cả workspace. Lúc ngủ không tính giờ. Hết giờ thì service tạm dừng tới đầu tháng sau.
- **Ổ đĩa không bền:** mất khi deploy lại, khởi động lại hay khi ngủ. Vì vậy bản này không có tài khoản, và bộ đếm lượt (theo IP, ngân sách chung) đếm lại từ đầu mỗi lần service thức dậy.
- Băng thông và phút build có hạn mức tháng. Không gắn thẻ thì vượt hạn mức là service bị dừng (không bị trừ tiền).

## Giới hạn để giữ khoá Gemini miễn phí
Mọi người dùng chung khoá của chủ trang. Các con số đặt trong `render.yaml`, sửa trên trang Render (Environment) không cần deploy lại code:

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `AI_DAILY_BUDGET` | 300 | Số lần gọi AI tối đa của **cả trang** trong 24 giờ gần nhất. Hết thì mọi người thấy "Bản dùng thử đã dùng hết lượt AI chung của hôm nay". |
| `AI_LIMIT_GUEST_IP` | 10 | Số lần gọi AI mỗi phút cho một IP. |
| `QUOTA_GUEST_TURNS` | 30 | Số lượt tập mỗi ngày cho một IP. |
| `QUOTA_GUEST_VISION` | 3 | Số lần đọc ảnh chụp mỗi ngày cho một IP. |

Khi Gemini tự trả "hết quota" (429), cả trang nghỉ 1 phút và người dùng thấy "AI miễn phí của bản dùng thử đang tạm hết lượt". Hạn mức thật của từng model xem ở Google AI Studio, rồi chỉnh `AI_DAILY_BUDGET` cho thấp hơn.

Khoá AI chỉ nằm ở server (biến môi trường trên Render). Giao diện không bao giờ thấy khoá.

## Riêng tư
Trước lần dùng đầu, mỗi trình duyệt thấy hộp "Trước khi dùng thử": chữ và ảnh được gửi tới Gemini hoặc Groq gói miễn phí, Google có thể dùng nội dung để cải thiện sản phẩm và người duyệt của Google có thể đọc, chỉ dành cho người từ 18 tuổi, không dùng khi đang ở EU, Anh, Thuỵ Sĩ (điều khoản gói miễn phí của Gemini, bản 10/2025). App không chặn theo quốc gia, chỉ báo.

## Các bước (chủ repo làm)
1. Tạo tài khoản ở render.com (đăng nhập bằng GitHub là nhanh nhất), cho Render đọc repo `do-danh-simulator`.
2. **New → Blueprint**, chọn repo này, nhánh `main`. Render đọc `render.yaml` và hỏi hai biến bí mật:
   - `GEMINI_API_KEY`: khoá lấy ở aistudio.google.com/apikey.
   - `GROQ_API_KEY`: không bắt buộc (bỏ trống được). Có thì Gemini hết lượt sẽ chuyển sang Groq.
3. Bấm **Apply**. Lần build đầu mất vài phút. Xong thì trang có địa chỉ dạng `https://do-danh-simulator-xxxx.onrender.com`.
4. **Kiểm `TRUST_PROXY`** (để giới hạn theo đúng IP người dùng):
   - Trong service → Environment, đổi `DEBUG_CLIENT_IP` thành `true`, lưu (Render tự khởi động lại).
   - Mở `https://<địa chỉ trang>/api/debug/ip`. So `ip` với IP thật của máy mình (tra "what is my ip").
   - Khớp: để nguyên. `ip` là một địa chỉ lạ giống nhau cho mọi máy: tăng `TRUST_PROXY` lên 3 rồi kiểm lại. `ip` đổi được khi tự gửi header `X-Forwarded-For`: giảm xuống.
   - Kiểm xong đổi `DEBUG_CLIENT_IP` về `false`.
5. Mở trang trên điện thoại, đọc hộp "Trước khi dùng thử", chơi một ván và thử nhập một ảnh chụp (đã che tên).

## Chạy giống production ở máy
```bash
npm run build
NODE_ENV=production PUBLIC_DEMO=true LLM_MODE=mock AI_DAILY_BUDGET=3 npm start   # http://localhost:3001
```
Bỏ `LLM_MODE=mock` và điền `GEMINI_API_KEY` vào `.env` để chạy với AI thật.

## Tắt nhanh khi có sự cố
- Ngừng mọi lời gọi AI mà vẫn giữ trang: đặt `AI_DAILY_BUDGET=1`.
- Tắt hẳn: service → Settings → **Suspend Service**.
- Khoá bị lộ: tạo khoá mới ở AI Studio, xoá khoá cũ, dán khoá mới vào `GEMINI_API_KEY`.
