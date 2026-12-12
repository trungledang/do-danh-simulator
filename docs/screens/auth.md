# Screen: Đăng nhập, đăng ký, quên mật khẩu
Một component, 3 chế độ. Nút ← về màn trước.
- **Đăng nhập:** email, mật khẩu (nút hiện/ẩn), "Quên mật khẩu?", nút "Đăng nhập", dòng chuyển sang "Tạo tài khoản".
- **Đăng ký:** chọn avatar (12 emoji, chọn sẵn một cái), tên hiển thị, email, mật khẩu kèm gợi ý "Ít nhất 8 ký tự". Câu: "Email chỉ dùng để xác nhận và lấy lại mật khẩu."
- **Quên mật khẩu:** nhập email, rồi sang màn nhập mã có thêm ô mật khẩu mới.
- Lỗi hiện dưới đúng ô, có biểu tượng kèm chữ, focus về ô lỗi đầu tiên, giữ nguyên nội dung đã gõ. Lỗi chung ("Sai email hoặc mật khẩu") nằm trên nút gửi.
- Đang gửi: khoá nút, chữ đổi thành "Đang đăng nhập…".
- **Google:** dưới nút chính, sau chữ "hoặc", ở cả đăng nhập và đăng ký. Nút do Google vẽ. Chưa cấu hình thì ẩn, không tải được thì nói vẫn dùng email được.
- `autocomplete`: `email`, `current-password`, `new-password`. `type="email"` để điện thoại hiện đúng bàn phím.
