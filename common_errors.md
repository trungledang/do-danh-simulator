# Common errors

Ghi lỗi đã gặp + cách sửa. Đọc file này đầu mỗi phiên.

## Gemini `gemini-flash-latest` trả 404 / `gemini-3.5-flash` chậm ~55s
- Nguyên nhân: alias không có với key AI Studio này; 3.5-flash bật thinking mặc định.
- Cách sửa: dùng `gemini-3.5-flash-lite` (mặc định trong `server/llm.ts`), fallback `gemini-2.5-flash-lite` khi 503/429.
