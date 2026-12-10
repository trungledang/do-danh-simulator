# Common errors

Ghi lỗi đã gặp + cách sửa. Đọc file này đầu mỗi phiên.

## Gemini `gemini-flash-latest` trả 404 / `gemini-3.5-flash` chậm ~55s
- Nguyên nhân: alias không có với key AI Studio này; 3.5-flash bật thinking mặc định.
- Cách sửa: dùng `gemini-3.5-flash-lite` (mặc định trong `server/llm.ts`), fallback `gemini-2.5-flash-lite` khi 503/429.

## Model dự phòng `gemini-2.5-flash-lite` trả 400 "Developer instruction is not enabled for api version v1"
- Nguyên nhân: `@google/genai` 3.9 mặc định gọi API `v1`, nơi `systemInstruction` không dùng được với model này.
- Cách sửa: `new GoogleGenAI({ apiKey, apiVersion: 'v1beta' })` trong `server/llm.ts`.

## 429 "You exceeded your current quota" sau vài lượt test
- Nguyên nhân: key miễn phí bị giới hạn theo phút/ngày; dùng chung 1 key cho dev + test là hết nhanh.
- Cách sửa: mỗi người 1 key; dev UI dùng `LLM_MODE=mock`; giữ 1 key riêng cho demo. API trả 502 thân thiện, FE không trừ lượt.
