# Quy tắc thiết kế (đầu vào cho Stitch)

> A1: bổ sung các tiêu chí rút ra từ slide môn học vào cuối file trước khi đưa cho Stitch.

**Tinh thần:** game chat vui, hơi "drama", giống app nhắn tin nhưng có cảm giác game (thanh máu, combo). Tránh giao diện kiểu dashboard SaaS.

1. **Phân cấp thị giác:** thứ quan trọng nhất trên màn chat là *thanh điểm tha thứ*, tiếp theo là bong bóng chat, cuối cùng là ô nhập. Màn chỉ có một CTA chính.
2. **Màu theo cảm xúc:** đỏ (furious) → cam (angry) → tím xám (sulky) → hồng (softening) → xanh lá (happy). Thanh điểm đổi màu theo điểm. Màu không phải là kênh duy nhất: luôn kèm emoji hoặc chữ.
3. **Tương phản:** chữ thường đạt ≥ 4.5:1, chữ lớn ≥ 3:1 (WCAG AA).
4. **Khoảng cách:** theo lưới 4/8px; vùng chạm ≥ 44×44px.
5. **Chữ:** dùng Be Vietnam Pro (dấu tiếng Việt chuẩn). Thang cỡ chữ 14/16/20/28/40.
6. **Phản hồi trạng thái:** mọi hành động đều có trạng thái loading, lỗi và rỗng. Delta bay lên như "+15" hoặc "−10" (≤ 600ms, có tôn trọng `prefers-reduced-motion`).
7. **Nhất quán:** một bộ token duy nhất (màu, bo góc, đổ bóng) trong `.stitch/DESIGN.md`, áp vào `src/index.css` qua `@theme`.
8. **Mobile-first:** thiết kế cho chiều rộng 390px trước, desktop chỉ căn giữa với tối đa 480px.
