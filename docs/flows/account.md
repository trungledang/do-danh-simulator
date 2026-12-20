# Flow: vào game, khách và tài khoản

```mermaid
flowchart TD
  O[Mở game] -->|GET /api/me| M{Có phiên hợp lệ?}
  M -->|có| P[Chọn kịch bản, có avatar]
  M -->|không hoặc server lỗi| G{localStorage: đã chọn khách?}
  G -->|rồi| K[Chọn kịch bản, có nút Đăng nhập]
  G -->|chưa| W[Màn chào]
  W -->|Chơi ngay, không cần tài khoản| K
  W -->|Tạo tài khoản| R[Đăng ký]
  W -->|Đăng nhập| L[Đăng nhập]
  R -->|POST /auth/register, gửi mã| V[Nhập mã 6 số]
  V -->|đúng: tạo tài khoản + cookie| P
  V -->|sai, hết hạn| V
  L -->|đúng| P
  L -->|email chưa xác nhận| V
  L -->|Quên mật khẩu?| F[Nhập email] --> F2[Nhập mã + mật khẩu mới] --> P
  K -->|Đăng nhập| L
  P -->|avatar| H[Hồ sơ] -->|đăng xuất, xoá tài khoản| W
```

## Ai giữ ván đang chơi
```mermaid
flowchart LR
  subgraph Khách
    A1[Trang web giữ điểm + hội thoại] -->|gửi cả điểm + hội thoại| A2[/api/turn/] --> A3[Hết ván: không lưu]
  end
  subgraph Đã đăng nhập
    B1[Trang web chỉ giữ gameId] -->|gameId + tin nhắn + cookie| B2[/api/turn/] --> B3[(DB giữ điểm)] --> B4[Hết ván: lưu kết quả, xoá nội dung chat]
  end
```
