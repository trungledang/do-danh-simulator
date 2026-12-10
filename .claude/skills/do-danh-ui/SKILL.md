---
name: do-danh-ui
description: Quy ước UI của Dỗ Dành Simulator: lấy design từ Stitch (MCP) → DESIGN.md → token Tailwind → component React có test. Dùng khi tạo hoặc sửa bất kỳ màn hình hay component nào trong src/.
---

# Làm UI cho Dỗ Dành Simulator

## 1. Nguồn thiết kế
1. Đọc `.stitch/DESIGN.md` và spec màn hình trong `docs/screens/<màn>.md`.
2. Nếu đã kết nối Stitch MCP: lấy HTML/ảnh của màn tương ứng trong project Stitch "Do Danh Simulator" để làm tham chiếu bố cục. **Không** chép nguyên HTML Stitch: dựng lại bằng component React và token.
3. Chưa có `.stitch/DESIGN.md` thì dừng lại và báo người dùng (theo cổng Stage 2 trong CLAUDE.md).

## 2. Token
- Mọi màu, bo góc, đổ bóng, font đều khai báo trong `@theme` ở `src/index.css`, ví dụ `--color-emotion-furious`, `--color-surface`, `--radius-bubble`.
- Trong component chỉ dùng class sinh ra từ token (`bg-emotion-happy`, `rounded-bubble`). Thấy mã hex trong `.tsx` là lỗi.
- Màu cảm xúc map theo `Emotion` trong `shared/contract.ts`, đặt trong một map duy nhất `src/lib/emotion.ts` (emoji, nhãn, class màu).

## 3. Component
- Mỗi component một file `src/components/Name.tsx` và một `Name.test.tsx` (`// @vitest-environment jsdom`, Testing Library, query theo role hoặc nhãn).
- Props có kiểu từ `shared/contract.ts`; component không tự gọi `fetch` (việc gọi API nằm trong `src/lib/api.ts`).
- Mọi thao tác bất đồng bộ đều có 3 trạng thái: loading, lỗi, rỗng.
- Truy cập được: nút có tên đọc được, ô nhập có `<label>`, thanh điểm dùng `role="progressbar"` kèm `aria-valuenow`. Animation tôn trọng `motion-safe:`.

## 4. Kiểm tra trước khi commit
1. `npm run check` xanh.
2. Mở `npm run dev`, dùng Playwright MCP chụp màn hình ở 390×844 và 1280×800, rồi so với Stitch.
3. Đối chiếu các mục trong `docs/design-rules.md`: phân cấp, tương phản, vùng chạm ≥ 44px, trạng thái.
