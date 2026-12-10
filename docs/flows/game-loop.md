# Flow: vòng chơi chính

```mermaid
flowchart TD
  A[Màn chọn kịch bản] -->|GET /api/scenarios| B[Chọn 1 kịch bản]
  B --> C[Màn chat: score=20, turns=0, nhân vật nói opening]
  C --> D{Người chơi}
  D -->|💡 Hỏi Quân sư| H[POST /api/hint] --> I[Hiện gợi ý + lý do] --> D
  D -->|Gửi tin 1..500 ký tự| E[POST /api/turn, khoá nút, 'đang gõ…']
  E -->|lỗi 4xx/5xx| F[Toast lỗi, KHÔNG trừ lượt] --> D
  E -->|200| G[Thêm reply, animate điểm theo delta, turns+1]
  G --> S{status}
  S -->|playing| D
  S -->|won| W[Màn THẮNG + confetti]
  S -->|lost| L[Màn THUA 'bị block']
  W & L --> R[Chơi lại / Chọn kịch bản khác / Copy kết quả]
  R --> A
```
