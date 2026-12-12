---
name: do-danh-account
description: Luật bảo mật và cách test cho phần tài khoản của Dỗ Dành Simulator (đăng ký, đăng nhập, mã xác nhận email, phiên, hồ sơ, cài đặt, ván do server giữ điểm). Dùng khi tạo hoặc sửa server/auth, server/store, server/mailer, các route /api/auth, /api/me, /api/games, hoặc màn hình liên quan.
---

# Làm phần tài khoản

Yêu cầu: `PRD.md` §8. Tác vụ và tình trạng: `TASKS.md`. Làm UI thì đọc thêm skill `do-danh-ui`.

## 1. Ranh giới
- Route chỉ gọi DB qua `Store` và gửi email qua `Mailer`, cả hai được tiêm vào `createApp(...)` giống `Llm`.
- Khách phải luôn chơi được: lỗi DB, lỗi email hay `ACCOUNTS_ENABLED=false` không được làm hỏng `/api/scenarios`, `/api/turn`, `/api/hint` khi không có `gameId`.
- Điểm, thống kê, huy hiệu là hàm thuần trong `shared/`.

## 2. Bảo mật
- Mật khẩu: `crypto.scrypt` bản bất đồng bộ, salt ngẫu nhiên ≥ 16 byte, so sánh bằng `timingSafeEqual`. Email không tồn tại vẫn chạy một lần băm giả, để thời gian phản hồi không làm lộ.
- Mã 6 số: tạo bằng `crypto.randomInt`, lưu bản băm, hết hạn 10 phút, tối đa 5 lần sai, dùng một lần, gắn với đúng lần đăng ký đã tạo ra nó.
- Phiên: token 32 byte ngẫu nhiên, cookie `HttpOnly; SameSite=Lax` và `Secure` ở production, DB chỉ lưu bản băm. Đổi hoặc đặt lại mật khẩu thì xoá các phiên khác.
- Không để lộ email nào có tài khoản: đăng ký, quên mật khẩu và đăng nhập sai trả cùng status và nội dung.
- Không log mật khẩu, token, mã hay email. Chỉ mailer ở chế độ dev được in mã, và phải từ chối chạy ở production.
- Mọi truy vấn dùng tham số `?`, luôn lọc theo `user_id` của phiên, không tin id do FE gửi.
- Có `gameId` thì bỏ qua `score` và `history` trong request.

## 3. Dữ liệu
- Nâng cấp DB chỉ thêm bảng hoặc cột, có số phiên bản, sao lưu file trước khi nâng.
- Xoá tài khoản phải xoá hết dữ liệu liên quan. Nội dung chat bị xoá khi ván kết thúc.

## 4. Test
- DB `:memory:`, mailer giả, đồng hồ tiêm được để test hết hạn. Không gửi email thật, không dùng email thật trong test (dùng `@example.com`).
- Mỗi route có test cho: thành công, dữ liệu sai, chưa đăng nhập, dùng dữ liệu của người khác, quá giới hạn.
- Test luồng khách của v1 phải xanh mà không sửa.

## 5. Trước khi commit
Theo mục "Quy trình commit và revert" trong `TASKS.md`, và cập nhật Bảng chức năng trong cùng PR.
