# Ảnh chụp giao diện (W5, ca 25)

Ảnh trong thư mục này do `e2e/screenshots.spec.ts` chụp trên CI (Playwright, Chromium, `LLM_MODE=mock`), không chụp tay.

## Lấy ảnh mới

1. Mỗi lần CI chạy `npm run e2e`, Playwright lưu ảnh vào `test-results/screenshots/` và CI tải cả thư mục đó lên thành artifact **`screenshots`** (trang Actions của lần chạy → Artifacts).
2. Muốn cập nhật bản trong repo: tải artifact `screenshots` của lần chạy xanh mới nhất trên `main`, chép đè các file PNG vào `docs/screenshots/`, commit riêng (`docs(screenshots): …`). Không sửa ảnh bằng tay.

Tên file: `<màn>-<rộng>x<cao>-<light|dark>-<vi|en>.png`, ví dụ `rehearsal-390x844-dark-en.png`. Ảnh chỉ chụp khung nhìn (không cuộn cả trang).

## Ma trận

| Trục | Giá trị |
|---|---|
| Khung nhìn | 390×844 (điện thoại), 1280×800 (máy tính) |
| Giao diện | `light`, `dark` |
| Ngôn ngữ giao diện | `vi`, `en` |

7 màn × 2 khung × 2 giao diện × 2 ngôn ngữ = **56 ảnh**:

| Màn (`<màn>`) | Nội dung |
|---|---|
| `picker` | Màn chọn kịch bản |
| `practice-entry` | Khối "Tập với người thật" ở màn chọn, cuộn tới |
| `rehearsal` | Phòng tập kênh chat (mở bằng "Thử áp dụng" thẻ chiêu đầu) sau một lượt, có chip lý do |
| `autopsy` | Phân tích sau trận mở từ 🧰 sau lượt đó |
| `email` | Phòng tập viết thư với Mẹ sau một bức thư và thư trả lời |
| `settings` | Bảng Cài đặt ngay sau khi chọn giao diện và ngôn ngữ |
| `blocked` | Ván chat cũ bị block ("đồ điên"): khung nhập thành thanh khoá |

Kịch bản và lời nhân vật đi theo ngôn ngữ cuộc nhắn, không theo ngôn ngữ giao diện: ở `en`, phòng tập mở từ thẻ chiêu là kịch bản tiếng Anh, còn thư với Mẹ và ván chat bị block chọn rõ "Tiếng Việt" ở nút "Ngôn ngữ cuộc nhắn" của màn chọn (W5, F40; nút này mặc định theo giao diện) nên vẫn là kịch bản tiếng Việt. Lời nhân vật là chữ của mock (`[mock] …`).

## Mỗi ảnh còn kiểm gì

- `<html data-theme>` và `<html lang>` đúng tổ hợp.
- Không tràn ngang: `document.documentElement.scrollWidth <= window.innerWidth`.
- Ở 1280 px: cột chính của phòng tập chat ≤ 600 px, của phòng tập viết thư ≤ 720 px (ván chat cũ 480 px).

Ca 24 (cùng file) kiểm riêng khung 360×740 tiếng Anh: không tràn ngang ở màn chọn, lối vào phòng tập, cài đặt, phòng tập sau một lượt (mở bằng nút "Conversation language" đang chọn English ở màn chọn) và phân tích sau trận; chip lý do không có chữ chỉ tiếng Việt mới có, không có "dạ/ạ". Ca 24 không lưu ảnh.

## Ảnh đã soát bằng mắt (R1)

Máy làm việc của agent không tải được artifact, nên CI in thêm một bản JPEG nhỏ (chất lượng 55) của mỗi ảnh ra log khi chạy trên pull request (`scripts/printPreviews.mjs`). Các ảnh dưới đây lấy từ log CI của PR #52 (commit `2c87e96`, main sau PR #51 cộng bản sửa chip cảm xúc):

| Ảnh | Màn |
|---|---|
| `picker-390x844-light-vi.jpg` | Chọn kịch bản, sáng, tiếng Việt |
| `picker-390x844-dark-en.jpg` | Chọn kịch bản, tối, tiếng Anh (cuộc nhắn tiếng Anh) |
| `rehearsal-390x844-dark-vi.jpg` | Phòng tập sau một lượt, có mẹo thẻ chiêu |
| `rehearsal-1280x800-light-en.jpg` | Phòng tập trên máy tính, cột chat 600 px |
| `email-1280x800-dark-vi.jpg` | Viết thư, soi từng câu đỏ/vàng/xanh |
| `autopsy-390x844-dark-en.jpg` | Phân tích sau trận |
| `blocked-390x844-dark-vi.jpg` | Bị block: khung nhập khoá xám |
| `settings-390x844-light-en.jpg` | Cài đặt, ô đang chọn đọc rõ |
| `email-390x844-light-vi.jpg` | Viết thư trên điện thoại, chip cảm xúc một dòng |

Đã xem đủ 56/56 ảnh của main (sau PR #51): 7 màn ở cả sáng/tối, VI/EN, 390/1280. Hai lỗi bắt được qua soát ảnh đều đã sửa: ô đang chọn bị rê chuột mất chữ, chip cảm xúc gãy hai dòng ở 390px.
