# Screen: Nhập mã xác nhận
- Tiêu đề "Kiểm tra email", câu "Mã 6 số đã gửi tới {email}", nút "Đổi email".
- **Một** ô nhập thật, vẽ thành 6 ô: dán cả mã được, `inputmode="numeric"`, `autocomplete="one-time-code"`. Đủ 6 số thì tự gửi.
- "Gửi lại mã" khoá và đếm ngược 60 giây. Nhắc xem mục Spam.
- Lỗi: sai mã (kèm số lần còn lại), hết hạn, quá số lần (mời gửi mã mới). Gửi email lỗi thì cho thử lại hoặc chơi khách.
- Chế độ quên mật khẩu: thêm ô mật khẩu mới và nút "Đặt lại mật khẩu", không tự gửi.
